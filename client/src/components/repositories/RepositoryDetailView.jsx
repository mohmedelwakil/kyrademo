import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ArrowLeft,
  FolderGit2,
  Code2,
  GitPullRequest,
  Users,
  GitBranch,
  GitCommit,
  Kanban
} from 'lucide-react';
import { api } from '../../api';
import { socket, joinProjectRoom } from '../../socket';
import { useWorkspace, useProjectActions } from '../../context/ProjectContext';
import RoleBadge, { VisibilityBadge, SyncStatusBadge, formatRelativeTime } from './shared/RoleBadge';
import SyncActionModal from './shared/SyncActionModal';
import RepoCodeTab from './tabs/RepoCodeTab';
import RepoPullRequestsTab from './tabs/RepoPullRequestsTab';
import RepoCollaboratorsTab from './tabs/RepoCollaboratorsTab';

export default function RepositoryDetailView({ repositoryId, onBack, onRepositoriesChanged }) {
  const { activeProject, projects } = useWorkspace();
  const { setActiveProject, setActiveTab, loadInitialData } = useProjectActions();

  const [repository, setRepository] = useState(null);
  const [files, setFiles] = useState([]);
  const [readme, setReadme] = useState(null);
  const [activeBranch, setActiveBranch] = useState('main');
  const [activeSubTab, setActiveSubTab] = useState('code'); // 'code' | 'prs' | 'collaborators'
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [refreshSignal, setRefreshSignal] = useState(0);

  const [syncModal, setSyncModal] = useState({ open: false, mode: 'sync' });

  const branchRef = useRef(activeBranch);
  branchRef.current = activeBranch;

  const loadRepository = useCallback(
    async (targetBranch = branchRef.current, showSkeleton = false) => {
      if (!repositoryId) return;
      try {
        if (showSkeleton) setLoading(true);
        setErrorMsg('');
        const [detailData, filesData] = await Promise.all([
          api.getRepository(repositoryId, { branch: targetBranch }),
          api.getRepositoryFiles(repositoryId, { branch: targetBranch })
        ]);
        setRepository(detailData);
        setFiles(filesData.files || []);
        setReadme(filesData.readme ?? detailData.readme ?? null);
        if (detailData.activeBranch && detailData.activeBranch !== targetBranch) {
          setActiveBranch(detailData.activeBranch);
        }
      } catch (err) {
        setErrorMsg(err.message || 'Unable to load repository');
      } finally {
        setLoading(false);
      }
    },
    [repositoryId]
  );

  useEffect(() => {
    setActiveBranch('main');
    setActiveSubTab('code');
    loadRepository('main', true);
  }, [repositoryId, loadRepository]);

  // Subscribe to live VS Code & collaborator events for this repository's room
  useEffect(() => {
    if (!repositoryId) return undefined;
    const isForeignRoom = activeProject?.id !== repositoryId;
    if (isForeignRoom && socket.connected) {
      joinProjectRoom(repositoryId);
    }

    const reloadQuietly = () => {
      loadRepository(branchRef.current, false);
      setRefreshSignal((n) => n + 1);
      onRepositoriesChanged?.();
    };

    const onProjectEvent = (payload, meta) => {
      const targetProject = meta?.projectId || payload?.projectId;
      if (targetProject && targetProject !== repositoryId) return;
      reloadQuietly();
    };

    const onDeleted = ({ projectId }) => {
      if (projectId === repositoryId) {
        onRepositoriesChanged?.();
        onBack?.();
      }
    };

    const events = [
      'repo:file_saved',
      'repo:file_deleted',
      'repo:imported',
      'repo:sync_activity',
      'commit:created',
      'branch:created',
      'branch:updated',
      'pr:created',
      'pr:updated',
      'project:extension_status',
      'project:updated',
      'member:added',
      'member:role_changed',
      'member:removed'
    ];
    events.forEach((ev) => socket.on(ev, onProjectEvent));
    socket.on('project:deleted', onDeleted);

    return () => {
      events.forEach((ev) => socket.off(ev, onProjectEvent));
      socket.off('project:deleted', onDeleted);
      if (isForeignRoom) {
        socket.emit('leave:project', repositoryId);
      }
    };
  }, [repositoryId, activeProject?.id, loadRepository, onBack, onRepositoriesChanged]);

  const handleBranchSwitch = async (nextBranch) => {
    setActiveBranch(nextBranch);
    await loadRepository(nextBranch, false);
  };

  const handleOpenInKanban = async () => {
    const match = (projects || []).find((p) => p.id === repositoryId);
    if (match) {
      setActiveProject(match);
      setActiveTab('kanban');
    } else {
      await loadInitialData?.();
      setActiveTab('kanban');
    }
  };

  if (loading && !repository) {
    return (
      <div className="h-full p-6 space-y-4 overflow-y-auto">
        <div className="glass-skeleton h-20 rounded-2xl" />
        <div className="glass-skeleton h-12 rounded-2xl" />
        <div className="glass-skeleton h-72 rounded-2xl" />
      </div>
    );
  }

  if (errorMsg && !repository) {
    return (
      <div className="h-full p-6 flex flex-col items-center justify-center text-center space-y-3">
        <p className="text-sm app-alert">{errorMsg}</p>
        <button type="button" onClick={onBack} className="app-btn-secondary text-xs">
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Repositories</span>
        </button>
      </div>
    );
  }

  if (!repository) return null;

  const perms = new Set(repository.permissions || []);
  const canPush = perms.has('repo:push');
  const canRegenerateCode = perms.has('extension:manage');

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
        {/* Top GitHub-Style Repository Header */}
        <div className="glass-column rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onBack}
                  className="glass-control inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold mr-1"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Repositories</span>
                </button>

                <div className="glass-badge rounded-xl p-1.5">
                  <FolderGit2 className="h-4 w-4" />
                </div>

                <h1 className="font-display text-base sm:text-xl font-extrabold text-slate-900 dark:text-zinc-100 tracking-tight break-all">
                  <span className="font-normal text-slate-600 dark:text-zinc-400">
                    {repository.owner?.name || 'workspace'} /{' '}
                  </span>
                  <span className="font-mono">{repository.name}</span>
                </h1>

                <VisibilityBadge visibility={repository.visibility} />
                <RoleBadge role={repository.myRole} size="sm" />
                <SyncStatusBadge
                  status={repository.sync?.extensionStatus}
                  lastSyncedAt={repository.sync?.lastSyncedAt}
                />
              </div>

              {repository.description && (
                <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 max-w-3xl">
                  {repository.description}
                </p>
              )}
            </div>

            {/* Stats & Workspace Link */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <span className="glass-control inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-mono">
                <GitBranch className="h-3.5 w-3.5 text-kyra-700 dark:text-cyan-300" />
                <strong>{repository.counts?.branches || 1}</strong> branches
              </span>
              <span className="glass-control inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-mono">
                <GitCommit className="h-3.5 w-3.5 text-kyra-700 dark:text-cyan-300" />
                <strong>{repository.counts?.commits || 0}</strong> commits
              </span>
              <button
                type="button"
                onClick={handleOpenInKanban}
                className="app-btn-secondary py-1.5 px-3 text-xs"
                title="Open linked Sprint Board"
              >
                <Kanban className="h-3.5 w-3.5 text-kyra-700 dark:text-cyan-300" />
                <span>Sprint Board</span>
              </button>
            </div>
          </div>

          {/* GitHub-Style Sub-Navigation Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t glass-divider">
            {[
              {
                id: 'code',
                label: 'Code & Files',
                icon: Code2,
                badge: repository.counts?.files ?? 0
              },
              {
                id: 'prs',
                label: 'Pull Requests & Activity',
                icon: GitPullRequest,
                badge: repository.counts?.pullRequests?.open ?? 0
              },
              {
                id: 'collaborators',
                label: 'Collaborators & Access',
                icon: Users,
                badge: repository.counts?.collaborators ?? 1
              }
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeSubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveSubTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all ${
                    active
                      ? 'glass-active font-bold'
                      : 'text-slate-700 dark:text-zinc-300 glass-hover'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                  <span className="glass-badge rounded-full px-2 py-0.5 text-[10px] font-mono font-bold">
                    {tab.badge}
                  </span>
                </button>
              );
            })}

            <span className="ml-auto hidden sm:inline text-[11px] text-slate-500 dark:text-zinc-400">
              Updated {formatRelativeTime(repository.updatedAt)}
            </span>
          </div>
        </div>

        {/* Active Tab Content */}
        {activeSubTab === 'code' && (
          <RepoCodeTab
            repository={repository}
            files={files}
            readme={readme}
            activeBranch={activeBranch}
            onBranchChange={handleBranchSwitch}
            onRefresh={() => {
              loadRepository(activeBranch, false);
              onRepositoriesChanged?.();
            }}
            onOpenSyncModal={(mode) => setSyncModal({ open: true, mode })}
          />
        )}

        {activeSubTab === 'prs' && (
          <RepoPullRequestsTab
            repository={repository}
            refreshSignal={refreshSignal}
            onRepositoryChanged={() => {
              loadRepository(activeBranch, false);
              onRepositoriesChanged?.();
            }}
          />
        )}

        {activeSubTab === 'collaborators' && (
          <RepoCollaboratorsTab
            repository={repository}
            refreshSignal={refreshSignal}
            onRepositoryUpdated={() => {
              loadRepository(activeBranch, false);
              onRepositoriesChanged?.();
            }}
            onRepositoryDeleted={() => {
              onRepositoriesChanged?.();
              loadInitialData?.();
              onBack?.();
            }}
          />
        )}
      </div>

      {/* Push / Pull / VS Code Sync Modal */}
      <SyncActionModal
        isOpen={syncModal.open}
        initialMode={syncModal.mode}
        repository={repository}
        activeBranch={activeBranch}
        canPush={canPush}
        canRegenerateCode={canRegenerateCode}
        onClose={() => setSyncModal((prev) => ({ ...prev, open: false }))}
        onCompleted={({ type, branch }) => {
          const targetBranch = type === 'PUSH' && branch ? branch : activeBranch;
          setActiveBranch(targetBranch);
          loadRepository(targetBranch, false);
          setRefreshSignal((n) => n + 1);
          onRepositoriesChanged?.();
        }}
      />
    </div>
  );
}
