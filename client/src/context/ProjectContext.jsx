import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../api';
import { socket, joinProjectRoom } from '../socket';
import { useAuth } from './AuthContext';

const EMPTY_PERMISSIONS = Object.freeze({ projectId: null, role: null, permissions: [], loading: true });

const ProjectContext = createContext(null);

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

  const [activeTab, setActiveTab] = useState('kanban'); // 'kanban', 'backlog', 'repo', 'commits', 'chat', 'analytics'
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

  // Connected local directory/file workspace, multi-file task couplings, and Git Control Tree branches
  const [connectedWorkspace, setConnectedWorkspace] = useState(null);
  const [taskFileLinks, setTaskFileLinks] = useState({});
  const [controlTreeBranches, setControlTreeBranches] = useState([]);
  const [commitFileMetaMap, setCommitFileMetaMap] = useState({});

  // Fetch initial users and projects
  const loadInitialData = async () => {
    try {
      setLoadingProjects(true);
      const [usersData, projectsData] = await Promise.all([
        api.getUsers(),
        api.getProjects()
      ]);

      setUsers(usersData);

      setProjects(projectsData);
      if (projectsData.length > 0) {
        setActiveProject(projectsData[0]);
      }
    } catch (err) {
      console.error('Failed to load initial data:', err);
    } finally {
      setLoadingProjects(false);
    }
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  // Fetch project tasks, commits, and files whenever activeProject changes
  const refreshProjectData = useCallback(async () => {
    if (!activeProject) return;
    try {
      setLoadingTasks(true);
      const [tasksData, commitsData, filesData, membersData] = await Promise.all([
        api.getTasks({ projectId: activeProject.id }),
        api.getCommits({ projectId: activeProject.id }),
        api.getRepoFiles(activeProject.id),
        api.getProjectMembers(activeProject.id)
      ]);

      setTasks(tasksData);
      setCommits(commitsData);

      // Merge server repo files with any local workspace overlay if present
      let mergedFiles = filesData || [];
      try {
        const savedLocal = localStorage.getItem(`kyra_local_files_${activeProject.id}`);
        if (savedLocal) {
          const parsedLocal = JSON.parse(savedLocal);
          if (Array.isArray(parsedLocal) && parsedLocal.length > 0) {
            const byPath = new Map(mergedFiles.map((f) => [f.path, f]));
            parsedLocal.forEach((lf) => {
              if (!byPath.has(lf.path)) {
                byPath.set(lf.path, lf);
              }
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
  }, [activeProject]);

  const refreshMembers = async () => {
    if (!activeProject) return;
    try {
      setLoadingMembers(true);
      const data = await api.getProjectMembers(activeProject.id);
      setProjectMembers(data);
    } catch (err) {
      console.error('Failed to refresh project members:', err);
    } finally {
      setLoadingMembers(false);
    }
  };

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
    if (!activeProject?.id) return;
    const pid = activeProject.id;
    try {
      const data = await api.getProjectPermissions(pid);
      setProjectPermissions({ ...data, loading: false });
    } catch {
      setProjectPermissions({ projectId: pid, role: null, permissions: [], loading: false });
    }
  }, [activeProject?.id]);

  useEffect(() => {
    if (!activeProject?.id) return undefined;
    const pid = activeProject.id;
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
  }, [activeProject?.id, refreshProjectData, refreshPermissions]);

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
        setProjects((prev) => prev.filter((p) => p.id !== activeProject?.id));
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
  }, [activeUser?.id, activeProject?.id, refreshPermissions]);

  // Real-time socket event listeners
  useEffect(() => {
    const handleTaskCreated = (newTask, meta) => {
      noteEvent(meta);
      if (newTask.projectId === activeProject?.id) {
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
      if (newCommit.projectId === activeProject?.id) {
        setCommits((prev) => (prev.some((c) => c.id === newCommit.id) ? prev : [newCommit, ...prev]));
      }
    };

    socket.on('task:created', handleTaskCreated);
    socket.on('task:updated', handleTaskUpdated);
    socket.on('task:status_changed', handleTaskStatusChanged);
    socket.on('task:deleted', handleTaskDeleted);
    socket.on('tasks:bulk_created', handleBulkCreated);
    socket.on('subtask:changed', handleSubtaskChanged);
    socket.on('subtask:deleted', handleSubtaskDeleted);
    socket.on('commit:created', handleCommitCreated);

    return () => {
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
    // selected task or the refresh callback. Keeping those out of the
    // dependency list stops every listener being torn down and re-attached each
    // time the user opens a card — which previously dropped events mid-swap.
  }, [activeProject?.id, noteEvent]);

  const openCommitModalWithTask = (task) => {
    setCommitInitialTask(task);
    setIsCommitModalOpen(true);
  };

  // Load persisted workspace metadata, task-to-file connections & branches when project switches
  useEffect(() => {
    if (!activeProject?.id) return;
    const pid = activeProject.id;
    try {
      const ws = localStorage.getItem(`kyra_connected_workspace_${pid}`);
      setConnectedWorkspace(ws ? JSON.parse(ws) : null);

      const links = localStorage.getItem(`kyra_task_file_links_${pid}`);
      setTaskFileLinks(links ? JSON.parse(links) : {});

      const branches = localStorage.getItem(`kyra_branches_${pid}`);
      setControlTreeBranches(branches ? JSON.parse(branches) : []);

      const commitMeta = localStorage.getItem(`kyra_commit_details_${pid}`);
      setCommitFileMetaMap(commitMeta ? JSON.parse(commitMeta) : {});
    } catch {
      setConnectedWorkspace(null);
      setTaskFileLinks({});
      setControlTreeBranches([]);
      setCommitFileMetaMap({});
    }
  }, [activeProject?.id]);

  // Connect local directory or selected local files via Top Navbar File Menu
  const connectLocalWorkspaceFiles = useCallback(async ({ workspaceName, source = 'local-folder', files = [], replace = false }) => {
    if (!activeProject?.id || files.length === 0) return;
    const pid = activeProject.id;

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
        // Store compact metadata + small text snapshots cleanly
        const compact = merged.slice(0, 220).map((f) => ({
          ...f,
          content: typeof f.content === 'string' ? f.content.slice(0, 12000) : '',
        }));
        localStorage.setItem(`kyra_local_files_${pid}`, JSON.stringify(compact));
      } catch { /* quota fallback cleanly ignored */ }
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

    // Sync to backend seamlessly with fallback to /file if older backend instance lacks /import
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
        } catch { /* continue cleanly */ }
      }
    }
  }, [activeProject?.id]);

  // Multi-file Task Coupling helpers
  const persistTaskLinks = useCallback((pid, nextLinks) => {
    try {
      localStorage.setItem(`kyra_task_file_links_${pid}`, JSON.stringify(nextLinks));
    } catch { /* empty */ }
  }, []);

  const connectTaskToFile = useCallback((taskId, filePath) => {
    if (!activeProject?.id || !taskId || !filePath) return;
    setTaskFileLinks((prev) => {
      const existing = prev[taskId] || [];
      if (existing.includes(filePath)) return prev;
      const next = { ...prev, [taskId]: [...existing, filePath] };
      persistTaskLinks(activeProject.id, next);
      return next;
    });
  }, [activeProject?.id, persistTaskLinks]);

  const disconnectTaskFromFile = useCallback((taskId, filePath) => {
    if (!activeProject?.id || !taskId || !filePath) return;
    setTaskFileLinks((prev) => {
      const existing = prev[taskId] || [];
      const filtered = existing.filter((p) => p !== filePath);
      const next = { ...prev };
      if (filtered.length > 0) {
        next[taskId] = filtered;
      } else {
        delete next[taskId];
      }
      persistTaskLinks(activeProject.id, next);
      return next;
    });
  }, [activeProject?.id, persistTaskLinks]);

  const toggleTaskFileLink = useCallback((taskId, filePath) => {
    if (!activeProject?.id || !taskId || !filePath) return;
    setTaskFileLinks((prev) => {
      const existing = prev[taskId] || [];
      const has = existing.includes(filePath);
      const updatedList = has ? existing.filter((p) => p !== filePath) : [...existing, filePath];
      const next = { ...prev };
      if (updatedList.length > 0) {
        next[taskId] = updatedList;
      } else {
        delete next[taskId];
      }
      persistTaskLinks(activeProject.id, next);
      return next;
    });
  }, [activeProject?.id, persistTaskLinks]);

  // Control Tree Branches & Commit File Metadata helpers
  const createControlBranch = useCallback(({ name, fromCommitHash, fromCommitId }) => {
    if (!activeProject?.id || !name?.trim()) return null;
    const cleanName = name.trim().replace(/\s+/g, '-');
    const created = {
      id: `branch-${Date.now()}`,
      name: cleanName,
      fromCommitHash: fromCommitHash || null,
      fromCommitId: fromCommitId || null,
      createdAt: new Date().toISOString(),
    };
    setControlTreeBranches((prev) => {
      if (prev.some((b) => b.name.toLowerCase() === cleanName.toLowerCase())) return prev;
      const next = [...prev, created];
      try {
        localStorage.setItem(`kyra_branches_${activeProject.id}`, JSON.stringify(next));
      } catch { /* empty */ }
      return next;
    });
    return created;
  }, [activeProject?.id]);

  const recordCommitFileDetails = useCallback((commitHash, detailedFiles) => {
    if (!activeProject?.id || !commitHash || !Array.isArray(detailedFiles)) return;
    setCommitFileMetaMap((prev) => {
      const next = { ...prev, [commitHash]: detailedFiles };
      try {
        localStorage.setItem(`kyra_commit_details_${activeProject.id}`, JSON.stringify(next));
      } catch { /* empty */ }
      return next;
    });
  }, [activeProject?.id]);

  const value = {
    projects,
    setProjects,
    activeProject,
    setActiveProject,
    loadingProjects,
    users,
    setUsers,
    activeUser,
    projectPermissions,
    refreshPermissions,
    tasks,
    setTasks,
    loadingTasks,
    commits,
    repoFiles,
    setRepoFiles,
    connectedWorkspace,
    connectLocalWorkspaceFiles,
    taskFileLinks,
    connectTaskToFile,
    disconnectTaskFromFile,
    toggleTaskFileLink,
    controlTreeBranches,
    createControlBranch,
    commitFileMetaMap,
    recordCommitFileDetails,
    activeTab,
    setActiveTab,
    filters,
    setFilters,
    selectedTask,
    setSelectedTask,
    isCreateTaskModalOpen,
    setIsCreateTaskModalOpen,
    isAiGeneratorOpen,
    setIsAiGeneratorOpen,
    isAiCopilotOpen,
    setIsAiCopilotOpen,
    isCommitModalOpen,
    setIsCommitModalOpen,
    commitInitialTask,
    openCommitModalWithTask,
    projectMembers,
    setProjectMembers,
    loadingMembers,
    isMembersModalOpen,
    setIsMembersModalOpen,
    isNewProjectModalOpen,
    setIsNewProjectModalOpen,
    refreshMembers,
    refreshProjectData,
    loadInitialData
  };

  return (
    <ProjectContext.Provider value={value}>
      {children}
    </ProjectContext.Provider>
  );
}

export function useProject() {
  const context = useContext(ProjectContext);
  if (!context) {
    throw new Error('useProject must be used within a ProjectProvider');
  }
  return context;
}
