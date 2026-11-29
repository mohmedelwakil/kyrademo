import React, { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { api } from '../api';
import { socket, joinProjectRoom } from '../socket';
import { useAuth } from './AuthContext';

const EMPTY_PERMISSIONS = Object.freeze({ projectId: null, role: null, permissions: [], loading: true });

/*
 * Project state is split by how often it changes, so a component re-renders only
 * when the slice it reads changes:
 *
 *   WorkspaceContext  projects, active project, people, permissions — rarely
 *   BoardContext      tasks, commits, files, links, board filters — often (every drag)
 *   UIContext         active tab, open modals, selected task
 *   ActionsContext    setters and callbacks — stable for the life of a project
 *
 * Before the split, a single context object was rebuilt on every render, so
 * opening the Copilot drawer re-rendered ~390 components, every task card
 * included. useProject() still returns everything for code that has not moved
 * to the narrow hooks; it re-renders as often as before, never more.
 */
const WorkspaceContext = createContext(null);
const BoardContext = createContext(null);

/** Replace the item with the same id, or append it. */
export const upsertById = (list, item) =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];
const UIContext = createContext(null);
const ActionsContext = createContext(null);

export function ProjectProvider({ children }) {
  const [projects, setProjects] = useState([]);
  const [activeProject, setActiveProject] = useState(null);
  const [loadingProjects, setLoadingProjects] = useState(true);

  const [users, setUsers] = useState([]);
  // The acting user is ALWAYS the authenticated user (previously defaulted to users[0]).
  const { user: activeUser } = useAuth();
  const [projectPermissions, setProjectPermissions] = useState(EMPTY_PERMISSIONS);

  const [tasks, setTasks] = useState([]);
  const [loadingTasks, setLoadingTasks] = useState(false);

  const [commits, setCommits] = useState([]);
  const [repoFiles, setRepoFiles] = useState([]);

  const [activeTab, setActiveTab] = useState('kanban');
  const [filters, setFilters] = useState({
    search: '',
    priority: 'ALL',
    assigneeId: 'ALL',
    type: 'ALL'
  });

  const [selectedTask, setSelectedTask] = useState(null);
  const [isCreateTaskModalOpen, setIsCreateTaskModalOpen] = useState(false);
  const [isAiGeneratorOpen, setIsAiGeneratorOpen] = useState(false);
  const [isAiCopilotOpen, setIsAiCopilotOpen] = useState(false);
  const [isCommitModalOpen, setIsCommitModalOpen] = useState(false);
  const [commitInitialTask, setCommitInitialTask] = useState(null);
  const [projectMembers, setProjectMembers] = useState([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [isMembersModalOpen, setIsMembersModalOpen] = useState(false);
  const [isNewProjectModalOpen, setIsNewProjectModalOpen] = useState(false);

  const [connectedWorkspace, setConnectedWorkspace] = useState(null);
  // Branches of the Control Tree, from the server (fork point, base, status).
  const [branches, setBranches] = useState([]);
  const [sprints, setSprints] = useState([]);
  const [blockers, setBlockers] = useState([]);
  // VS Code extension state pushed live (projectId -> { connectionCode,
  // extensionStatus, lastSyncedAt, connectedUser }). Kept apart from
  // activeProject so a status change does not reset forms that watch it.
  const [extensionByProject, setExtensionByProject] = useState({});
  const [repositories, setRepositories] = useState([]);
  const [loadingRepositories, setLoadingRepositories] = useState(false);
  const [selectedRepositoryId, setSelectedRepositoryId] = useState(null);

  const projectId = activeProject?.id ?? null;

  const refreshRepositories = useCallback(async () => {
    try {
      setLoadingRepositories(true);
      const reposData = await api.getRepositories();
      setRepositories(reposData);
      return reposData;
    } catch (err) {
      console.error('Failed to load repositories:', err);
      return [];
    } finally {
      setLoadingRepositories(false);
    }
  }, []);

  // Fetch initial users, projects and accessible repositories
  const loadInitialData = useCallback(async () => {
    try {
      setLoadingProjects(true);
      const [usersData, projectsData, reposData] = await Promise.all([
        api.getUsers(),
        api.getProjects(),
        api.getRepositories().catch(() => [])
      ]);
      setUsers(usersData);
      setProjects(projectsData);
      setRepositories(reposData);
      if (projectsData.length > 0) {
        setActiveProject((prev) => prev && projectsData.some((p) => p.id === prev.id) ? prev : projectsData[0]);
      }
    } catch (err) {
      console.error('Failed to load initial data:', err);
    } finally {
      setLoadingProjects(false);
    }
  }, []);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  // Depends on the project id, not the project object: editing the project's
  // title used to hand us a new object and trigger a full refetch of the board.
  const refreshProjectData = useCallback(async () => {
    if (!projectId) return;
    try {
      setLoadingTasks(true);
      const [tasksData, commitsData, filesData, membersData, branchesData, sprintsData, blockersData] = await Promise.all([
        api.getTasks({ projectId }),
        api.getCommits({ projectId }),
        api.getRepoFiles(projectId),
        api.getProjectMembers(projectId),
        api.getBranches(projectId),
        api.getSprints(projectId),
        api.getBlockers(projectId)
      ]);

      setTasks(tasksData);
      setCommits(commitsData);
      setBranches(branchesData);
      setSprints(sprintsData);
      setBlockers(blockersData);

      // Merge server repo files with any local workspace overlay if present
      let mergedFiles = filesData || [];
      try {
        const savedLocal = localStorage.getItem(`kyra_local_files_${projectId}`);
        if (savedLocal) {
          const parsedLocal = JSON.parse(savedLocal);
          if (Array.isArray(parsedLocal) && parsedLocal.length > 0) {
            const byPath = new Map(mergedFiles.map((f) => [f.path, f]));
            parsedLocal.forEach((lf) => {
              if (!byPath.has(lf.path)) byPath.set(lf.path, lf);
            });
            mergedFiles = Array.from(byPath.values()).sort((a, b) => a.path.localeCompare(b.path));
          }
        }
      } catch { /* empty */ }

      setRepoFiles(mergedFiles);
      setProjectMembers(membersData);
    } catch (err) {
      console.error('Failed to load project tasks and files:', err);
    } finally {
      setLoadingTasks(false);
    }
  }, [projectId]);

  const refreshMembers = useCallback(async () => {
    if (!projectId) return;
    try {
      setLoadingMembers(true);
      setProjectMembers(await api.getProjectMembers(projectId));
    } catch (err) {
      console.error('Failed to refresh project members:', err);
    } finally {
      setLoadingMembers(false);
    }
  }, [projectId]);

  // Latest refresh fn without re-subscribing socket handlers on every change.
  const refreshRef = useRef(refreshProjectData);
  refreshRef.current = refreshProjectData;

  // Position in the project's realtime stream. The server stamps every event
  // with a per-project sequence number and an id for its own process; a gap in
  // the sequence, or a new process id, means we missed updates and must refetch
  // rather than carry on with stale state.
  const streamRef = useRef({ projectId: null, seq: 0, epoch: null });

  const noteEvent = useCallback((meta) => {
    if (!meta || typeof meta.seq !== 'number') return;
    const stream = streamRef.current;
    if (meta.projectId && meta.projectId !== stream.projectId) return;
    const missed = stream.epoch !== meta.epoch || meta.seq > stream.seq + 1;
    stream.seq = Math.max(stream.seq, meta.seq);
    stream.epoch = meta.epoch;
    if (missed && stream.seq > 0) refreshRef.current();
  }, []);

  // Role & permission list for the active project (server is the source of truth).
  const refreshPermissions = useCallback(async () => {
    if (!projectId) return;
    try {
      const data = await api.getProjectPermissions(projectId);
      setProjectPermissions({ ...data, loading: false });
    } catch {
      setProjectPermissions({ projectId, role: null, permissions: [], loading: false });
    }
  }, [projectId]);

  useEffect(() => {
    if (!projectId) return undefined;
    const pid = projectId;
    setProjectPermissions({ ...EMPTY_PERMISSIONS, projectId: pid });
    refreshProjectData();
    refreshPermissions();

    // Membership-verified room join; re-join + resync after every reconnect so
    // updates missed while offline are never silently lost.
    streamRef.current = { projectId: pid, seq: 0, epoch: null };

    const join = async (isReconnect) => {
      const ack = await joinProjectRoom(pid);
      if (!ack?.ok) return;
      const stream = streamRef.current;
      if (stream.projectId !== pid) return;
      // Anything published while we were away is a gap we cannot replay, so on
      // reconnect we resync unless socket.io recovered the missed events itself.
      const missed = stream.epoch !== null && (ack.epoch !== stream.epoch || ack.seq > stream.seq);
      stream.seq = ack.seq ?? 0;
      stream.epoch = ack.epoch ?? null;
      if (isReconnect && missed && !ack.recovered) refreshRef.current();
    };

    if (socket.connected) join(false);
    const onReconnect = () => join(true);
    socket.on('connect', onReconnect);

    return () => {
      socket.off('connect', onReconnect);
      socket.emit('leave:project', pid);
    };
  }, [projectId, refreshProjectData, refreshPermissions]);

  // Membership / role changes pushed by the server
  useEffect(() => {
    const onRoleChanged = (member) => {
      setProjectMembers((prev) => prev.map((m) => (m.id === member.id ? { ...m, ...member } : m)));
      if (member.userId && member.userId === activeUser?.id) refreshPermissions();
    };
    const onMemberAdded = (member) => {
      setProjectMembers((prev) => (prev.some((m) => m.id === member.id) ? prev : [...prev, member]));
    };
    const onMemberRemoved = ({ memberId, userId }) => {
      setProjectMembers((prev) => prev.filter((m) => m.id !== memberId));
      if (userId && userId === activeUser?.id) {
        // We were removed: drop the project locally.
        setProjects((prev) => prev.filter((p) => p.id !== projectId));
        setActiveProject(null);
      }
    };
    socket.on('member:role_changed', onRoleChanged);
    socket.on('member:added', onMemberAdded);
    socket.on('member:removed', onMemberRemoved);
    return () => {
      socket.off('member:role_changed', onRoleChanged);
      socket.off('member:added', onMemberAdded);
      socket.off('member:removed', onMemberRemoved);
    };
  }, [activeUser?.id, projectId, refreshPermissions]);

  // Real-time socket event listeners
  useEffect(() => {
    const handleTaskCreated = (newTask, meta) => {
      noteEvent(meta);
      if (newTask.projectId === projectId) {
        setTasks((prev) => (prev.some((t) => t.id === newTask.id) ? prev : [newTask, ...prev]));
      }
    };

    // Deltas: the payload carries only what changed, with the full task as a
    // fallback for a client that has never seen this one.
    const handleTaskUpdated = ({ taskId, changes, task }, meta) => {
      noteEvent(meta);
      setTasks((prev) =>
        prev.some((t) => t.id === taskId)
          ? prev.map((t) => (t.id === taskId ? { ...t, ...changes } : t))
          : task
            ? [task, ...prev]
            : prev
      );
      setSelectedTask((prev) => (prev?.id === taskId ? { ...prev, ...changes } : prev));
    };

    const handleTaskStatusChanged = ({ taskId, status, order, task }, meta) => {
      noteEvent(meta);
      setTasks((prev) =>
        prev.some((t) => t.id === taskId)
          ? prev.map((t) => (t.id === taskId ? { ...t, status, ...(order !== undefined ? { order } : {}) } : t))
          : task
            ? [task, ...prev]
            : prev
      );
      setSelectedTask((prev) => (prev?.id === taskId ? { ...prev, status } : prev));
    };

    const handleTaskDeleted = ({ taskId }, meta) => {
      noteEvent(meta);
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      setSelectedTask((prev) => (prev?.id === taskId ? null : prev));
    };

    const handleBulkCreated = (newTasks, meta) => {
      noteEvent(meta);
      setTasks((prev) => {
        const known = new Set(prev.map((t) => t.id));
        return [...newTasks.filter((t) => !known.has(t.id)), ...prev];
      });
    };

    const handleSubtaskChanged = ({ taskId, subtask }, meta) => {
      noteEvent(meta);
      const merge = (t) => {
        const subtasks = t.subtasks || [];
        const exists = subtasks.some((s) => s.id === subtask.id);
        return {
          ...t,
          subtasks: exists ? subtasks.map((s) => (s.id === subtask.id ? subtask : s)) : [...subtasks, subtask]
        };
      };
      setTasks((prev) => prev.map((t) => (t.id === taskId ? merge(t) : t)));
      setSelectedTask((prev) => (prev?.id === taskId ? merge(prev) : prev));
    };

    const handleSubtaskDeleted = ({ taskId, subtaskId }, meta) => {
      noteEvent(meta);
      const drop = (t) => ({ ...t, subtasks: (t.subtasks || []).filter((s) => s.id !== subtaskId) });
      setTasks((prev) => prev.map((t) => (t.id === taskId ? drop(t) : t)));
      setSelectedTask((prev) => (prev?.id === taskId ? drop(prev) : prev));
    };

    const handleCommitCreated = (newCommit, meta) => {
      noteEvent(meta);
      if (newCommit.projectId === projectId) {
        setCommits((prev) => (prev.some((c) => c.id === newCommit.id) ? prev : [newCommit, ...prev]));
      }
    };

    const handleBranch = (branch, meta) => {
      noteEvent(meta);
      if (branch.projectId !== projectId) return;
      setBranches((prev) =>
        prev.some((b) => b.id === branch.id) ? prev.map((b) => (b.id === branch.id ? branch : b)) : [...prev, branch]
      );
    };

    const handleSprint = (sprint, meta) => {
      noteEvent(meta);
      if (sprint.projectId === projectId) setSprints((prev) => upsertById(prev, sprint));
    };
    const handleSprintDeleted = ({ id }, meta) => {
      noteEvent(meta);
      setSprints((prev) => prev.filter((s) => s.id !== id));
    };
    const handleSprintMoved = ({ taskIds, sprintId }, meta) => {
      noteEvent(meta);
      const moved = new Set(taskIds);
      setTasks((prev) => prev.map((t) => (moved.has(t.id) ? { ...t, sprintId } : t)));
    };
    const handleBlocker = (blocker, meta) => {
      noteEvent(meta);
      if (blocker.projectId === projectId) setBlockers((prev) => upsertById(prev, blocker));
    };
    const handleExtensionStatus = (state, meta) => {
      noteEvent(meta);
      if (state?.projectId) setExtensionByProject((prev) => ({ ...prev, [state.projectId]: state }));
    };
    const handleRepoFileSaved = (file, meta) => {
      noteEvent(meta);
      if (!file?.path) return;
      setRepoFiles((prev) => {
        const exists = prev.some((f) => f.path === file.path);
        const next = exists ? prev.map((f) => (f.path === file.path ? { ...f, ...file } : f)) : [...prev, file];
        return next.sort((a, b) => a.path.localeCompare(b.path));
      });
    };
    const handleRepoFileDeleted = ({ path }, meta) => {
      noteEvent(meta);
      if (!path) return;
      setRepoFiles((prev) => prev.filter((f) => f.path !== path));
    };
    const handleRepoImported = (_payload, meta) => {
      noteEvent(meta);
      if (projectId) {
        api.getRepoFiles(projectId).then(setRepoFiles).catch(() => {});
      }
    };
    const handleStreamMetaOnly = (_payload, meta) => {
      noteEvent(meta);
    };
    const realtimeExtras = {
      'project:extension_status': handleExtensionStatus,
      'sprint:upserted': handleSprint,
      'sprint:deleted': handleSprintDeleted,
      'tasks:sprint_moved': handleSprintMoved,
      'blocker:upserted': handleBlocker,
      'repo:file_saved': handleRepoFileSaved,
      'repo:file_deleted': handleRepoFileDeleted,
      'repo:imported': handleRepoImported,
      'repo:sync_activity': handleStreamMetaOnly,
      'pr:created': handleStreamMetaOnly,
      'pr:updated': handleStreamMetaOnly
    };
    for (const [event, fn] of Object.entries(realtimeExtras)) socket.on(event, fn);

    socket.on('task:created', handleTaskCreated);
    socket.on('task:updated', handleTaskUpdated);
    socket.on('task:status_changed', handleTaskStatusChanged);
    socket.on('task:deleted', handleTaskDeleted);
    socket.on('tasks:bulk_created', handleBulkCreated);
    socket.on('subtask:changed', handleSubtaskChanged);
    socket.on('subtask:deleted', handleSubtaskDeleted);
    socket.on('commit:created', handleCommitCreated);
    socket.on('branch:created', handleBranch);
    socket.on('branch:updated', handleBranch);

    return () => {
      for (const [event, fn] of Object.entries(realtimeExtras)) socket.off(event, fn);
      socket.off('branch:created', handleBranch);
      socket.off('branch:updated', handleBranch);
      socket.off('task:created', handleTaskCreated);
      socket.off('task:updated', handleTaskUpdated);
      socket.off('task:status_changed', handleTaskStatusChanged);
      socket.off('task:deleted', handleTaskDeleted);
      socket.off('tasks:bulk_created', handleBulkCreated);
      socket.off('subtask:changed', handleSubtaskChanged);
      socket.off('subtask:deleted', handleSubtaskDeleted);
      socket.off('commit:created', handleCommitCreated);
    };
    // Handlers update state functionally, so they do not close over the
    // selected task or the refresh callback; listeners stay attached while the
    // user opens cards instead of being torn down and re-added.
  }, [projectId, noteEvent]);

  const openCommitModalWithTask = useCallback((task) => {
    setCommitInitialTask(task);
    setIsCommitModalOpen(true);
  }, []);

  // Load persisted workspace metadata when the project switches
  useEffect(() => {
    if (!projectId) return;
    try {
      const ws = localStorage.getItem(`kyra_connected_workspace_${projectId}`);
      setConnectedWorkspace(ws ? JSON.parse(ws) : null);
    } catch {
      setConnectedWorkspace(null);
    }
  }, [projectId]);

  // One-time upload of branches this browser created before branches lived on
  // the server (until then only this browser could see them). Same rule as the
  // file links below: refusals are dropped, network failures retried next load.
  // The per-browser commit-details cache is simply deleted — the server has
  // always stored those file lists with each commit.
  useEffect(() => {
    if (!projectId) return;
    try {
      localStorage.removeItem(`kyra_commit_details_${projectId}`);
    } catch { /* empty */ }

    const key = `kyra_branches_${projectId}`;
    let legacy = null;
    try {
      legacy = JSON.parse(localStorage.getItem(key) || 'null');
    } catch { /* corrupt entry: treat as absent */ }
    if (!Array.isArray(legacy) || legacy.length === 0) return;
    localStorage.removeItem(key);

    Promise.allSettled(legacy.map((b) => api.createBranch(projectId, b.name, b.fromCommitHash))).then((results) => {
      const retry = legacy.filter((_, i) => {
        const r = results[i];
        return r.status === 'rejected' && !(r.reason?.status >= 400 && r.reason?.status < 500);
      });
      if (retry.length) {
        try {
          localStorage.setItem(key, JSON.stringify(retry));
        } catch { /* empty */ }
      }
    });
  }, [projectId]);

  // One-time upload of task-file links this browser stored before they were
  // shared through the server. Links the server refuses (not your task, bad
  // path) are dropped — only this browser ever saw them. Network failures are
  // kept so the next load retries rather than losing them.
  useEffect(() => {
    if (!projectId) return;
    const key = `kyra_task_file_links_${projectId}`;
    let legacy = null;
    try {
      legacy = JSON.parse(localStorage.getItem(key) || 'null');
    } catch { /* corrupt entry: treat as absent */ }
    if (!legacy || typeof legacy !== 'object') return;
    localStorage.removeItem(key);

    const pairs = Object.entries(legacy).flatMap(([taskId, paths]) =>
      (Array.isArray(paths) ? paths : []).map((path) => [taskId, path])
    );
    Promise.allSettled(pairs.map(([taskId, path]) => api.linkTaskFile(taskId, path))).then((results) => {
      const retry = {};
      results.forEach((r, i) => {
        if (r.status === 'rejected' && !(r.reason?.status >= 400 && r.reason?.status < 500)) {
          const [taskId, path] = pairs[i];
          (retry[taskId] ||= []).push(path);
        }
      });
      if (Object.keys(retry).length) {
        try {
          localStorage.setItem(key, JSON.stringify(retry));
        } catch { /* empty */ }
      }
    });
  }, [projectId]);

  // Connect local directory or selected local files via Top Navbar File Menu
  const connectLocalWorkspaceFiles = useCallback(async ({ workspaceName, source = 'local-folder', files = [], replace = false }) => {
    if (!projectId || files.length === 0) return;
    const pid = projectId;

    const normalized = files.map((f, idx) => ({
      id: `local-${pid}-${Date.now()}-${idx}-${f.path}`,
      path: f.path,
      name: f.name || f.path.split('/').pop(),
      isDirectory: Boolean(f.isDirectory),
      content: typeof f.content === 'string' ? f.content : '',
      size: Number.isFinite(f.size) ? f.size : 0,
      updatedAt: new Date().toISOString(),
      source,
    }));

    setRepoFiles((prev) => {
      const base = replace ? [] : prev;
      const map = new Map(base.map((item) => [item.path, item]));
      normalized.forEach((item) => map.set(item.path, item));
      const merged = Array.from(map.values()).sort((a, b) => a.path.localeCompare(b.path));
      try {
        // Store compact metadata + small text snapshots
        const compact = merged.slice(0, 220).map((f) => ({
          ...f,
          content: typeof f.content === 'string' ? f.content.slice(0, 12000) : '',
        }));
        localStorage.setItem(`kyra_local_files_${pid}`, JSON.stringify(compact));
      } catch { /* quota exceeded: the server copy below still lands */ }
      return merged;
    });

    const wsInfo = {
      name: workspaceName,
      source,
      fileCount: normalized.length,
      connectedAt: new Date().toISOString(),
    };
    setConnectedWorkspace(wsInfo);
    try {
      localStorage.setItem(`kyra_connected_workspace_${pid}`, JSON.stringify(wsInfo));
    } catch { /* empty */ }

    // Sync to backend, falling back to per-file saves if /import is unavailable
    try {
      await api.importRepoWorkspace(pid, {
        replace,
        files: normalized.slice(0, 200).map((f) => ({
          path: f.path,
          name: f.name,
          isDirectory: f.isDirectory,
          content: f.content,
          size: f.size,
        })),
      });
    } catch {
      for (const f of normalized.slice(0, 35)) {
        try {
          await api.saveRepoFile(pid, { path: f.path, content: f.content, isDirectory: f.isDirectory });
        } catch { /* continue with the next file */ }
      }
    }
  }, [projectId]);

  // ── Task ↔ file coupling ──────────────────────────────────────────────────
  // Links live on each task (task.fileLinks) and travel with the board payload
  // and its realtime deltas. This map is the shape the board components expect.
  const taskFileLinks = useMemo(() => {
    const map = {};
    for (const t of tasks) {
      if (t.fileLinks?.length) map[t.id] = t.fileLinks.map((l) => l.path);
    }
    return map;
  }, [tasks]);

  // Optimistic: the wire appears immediately; the server's task:updated echo
  // then sets the authoritative list, and a refusal reloads the board.
  const setTaskLinks = useCallback((taskId, update) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, fileLinks: update(t.fileLinks || []) } : t))
    );
  }, []);

  const connectTaskToFile = useCallback((taskId, filePath) => {
    if (!projectId || !taskId || !filePath) return;
    setTaskLinks(taskId, (links) => (links.some((l) => l.path === filePath) ? links : [...links, { id: `pending-${filePath}`, path: filePath }]));
    api.linkTaskFile(taskId, filePath).catch(() => refreshRef.current());
  }, [projectId, setTaskLinks]);

  const disconnectTaskFromFile = useCallback((taskId, filePath) => {
    if (!projectId || !taskId || !filePath) return;
    setTaskLinks(taskId, (links) => links.filter((l) => l.path !== filePath));
    api.unlinkTaskFile(taskId, filePath).catch(() => refreshRef.current());
  }, [projectId, setTaskLinks]);

  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;

  const toggleTaskFileLink = useCallback((taskId, filePath) => {
    const task = tasksRef.current.find((t) => t.id === taskId);
    const linked = task?.fileLinks?.some((l) => l.path === filePath);
    if (linked) disconnectTaskFromFile(taskId, filePath);
    else connectTaskToFile(taskId, filePath);
  }, [connectTaskToFile, disconnectTaskFromFile]);

  // The server broadcasts branch changes to the room; applying the response too
  // keeps the caller's view right even if its socket is briefly disconnected.
  const upsertBranch = useCallback((branch) => {
    setBranches((prev) =>
      prev.some((b) => b.id === branch.id) ? prev.map((b) => (b.id === branch.id ? branch : b)) : [...prev, branch]
    );
  }, []);

  /** Apply an extension state returned by the API (the socket echo carries the same). */
  const applyExtensionState = useCallback((state) => {
    if (state?.projectId) setExtensionByProject((prev) => ({ ...prev, [state.projectId]: state }));
  }, []);

  // User-scoped repository invitation & access events (arrive even outside a project room)
  useEffect(() => {
    const onRepoInvited = () => {
      refreshRepositories();
    };
    const onRepoRoleChanged = ({ repositoryId }) => {
      refreshRepositories();
      if (repositoryId === projectId) refreshPermissions();
    };
    const onRepoRemoved = ({ repositoryId }) => {
      setRepositories((prev) => prev.filter((r) => r.id !== repositoryId));
      setSelectedRepositoryId((prev) => (prev === repositoryId ? null : prev));
    };
    socket.on('repository:invited', onRepoInvited);
    socket.on('repository:role_changed', onRepoRoleChanged);
    socket.on('repository:removed', onRepoRemoved);
    return () => {
      socket.off('repository:invited', onRepoInvited);
      socket.off('repository:role_changed', onRepoRoleChanged);
      socket.off('repository:removed', onRepoRemoved);
    };
  }, [projectId, refreshPermissions, refreshRepositories]);

  // ── Context values (memoised so unchanged slices keep their identity) ─────
  const workspace = useMemo(
    () => ({
      projects,
      activeProject,
      loadingProjects,
      users,
      activeUser,
      projectPermissions,
      projectMembers,
      loadingMembers,
      connectedWorkspace,
      extensionByProject,
      repositories,
      loadingRepositories
    }),
    [projects, activeProject, loadingProjects, users, activeUser, projectPermissions, projectMembers, loadingMembers, connectedWorkspace, extensionByProject, repositories, loadingRepositories]
  );

  // Board filters live here rather than in the UI slice: the board is their only
  // reader, and keeping them in UI made every modal toggle re-render the board.
  const board = useMemo(
    () => ({ tasks, loadingTasks, commits, repoFiles, taskFileLinks, branches, sprints, blockers, filters }),
    [tasks, loadingTasks, commits, repoFiles, taskFileLinks, branches, sprints, blockers, filters]
  );

  const ui = useMemo(
    () => ({
      activeTab,
      selectedTask,
      isCreateTaskModalOpen,
      isAiGeneratorOpen,
      isAiCopilotOpen,
      isCommitModalOpen,
      commitInitialTask,
      isMembersModalOpen,
      isNewProjectModalOpen,
      selectedRepositoryId
    }),
    [activeTab, selectedTask, isCreateTaskModalOpen, isAiGeneratorOpen, isAiCopilotOpen, isCommitModalOpen, commitInitialTask, isMembersModalOpen, isNewProjectModalOpen, selectedRepositoryId]
  );

  const actions = useMemo(
    () => ({
      setProjects,
      setActiveProject,
      setUsers,
      setTasks,
      setRepoFiles,
      setProjectMembers,
      setSprints,
      setBlockers,
      setRepositories,
      setSelectedRepositoryId,
      setActiveTab,
      setFilters,
      setSelectedTask,
      setIsCreateTaskModalOpen,
      setIsAiGeneratorOpen,
      setIsAiCopilotOpen,
      setIsCommitModalOpen,
      setIsMembersModalOpen,
      setIsNewProjectModalOpen,
      openCommitModalWithTask,
      refreshPermissions,
      refreshMembers,
      refreshProjectData,
      refreshRepositories,
      loadInitialData,
      connectLocalWorkspaceFiles,
      connectTaskToFile,
      disconnectTaskFromFile,
      toggleTaskFileLink,
      upsertBranch,
      applyExtensionState
    }),
    [
      applyExtensionState,
      openCommitModalWithTask,
      refreshPermissions,
      refreshMembers,
      refreshProjectData,
      refreshRepositories,
      loadInitialData,
      connectLocalWorkspaceFiles,
      connectTaskToFile,
      disconnectTaskFromFile,
      toggleTaskFileLink,
      upsertBranch
    ]
  );

  return (
    <ActionsContext.Provider value={actions}>
      <WorkspaceContext.Provider value={workspace}>
        <BoardContext.Provider value={board}>
          <UIContext.Provider value={ui}>{children}</UIContext.Provider>
        </BoardContext.Provider>
      </WorkspaceContext.Provider>
    </ActionsContext.Provider>
  );
}

function useRequired(context, name) {
  const value = useContext(context);
  if (!value) throw new Error(`${name} must be used within a ProjectProvider`);
  return value;
}

/** Projects, active project, people and permissions. Changes rarely. */
export const useWorkspace = () => useRequired(WorkspaceContext, 'useWorkspace');
/** Tasks, commits, files, task-file links and board filters. Changes on every board edit. */
export const useBoard = () => useRequired(BoardContext, 'useBoard');
/** Active tab, filters, selected task and modal flags. */
export const useProjectUI = () => useRequired(UIContext, 'useProjectUI');
/** Setters and callbacks. Stable while the active project stays the same. */
export const useProjectActions = () => useRequired(ActionsContext, 'useProjectActions');

/**
 * Everything at once. Subscribes to all four contexts, so it re-renders on any
 * change — prefer the narrow hooks in anything rendered often or many times.
 */
export function useProject() {
  return { ...useWorkspace(), ...useBoard(), ...useProjectUI(), ...useProjectActions() };
}
