import React, { useState, useEffect, useMemo } from 'react';
import {
  FolderGit2,
  Plus,
  Search,
  GitBranch,
  GitCommit,
  GitPullRequest,
  Users,
  Clock,
  Check,
  X,
  Mail
} from 'lucide-react';
import { api } from '../../api';
import { useWorkspace, useProjectUI, useProjectActions } from '../../context/ProjectContext';
import RoleBadge, { VisibilityBadge, SyncStatusBadge, formatRelativeTime } from './shared/RoleBadge';
import CreateRepositoryModal from './CreateRepositoryModal';
import RepositoryDetailView from './RepositoryDetailView';

export default function RepositoriesView() {
  const { repositories, loadingRepositories } = useWorkspace();
  const { selectedRepositoryId } = useProjectUI();
  const {
    setSelectedRepositoryId,
    refreshRepositories,
    loadInitialData
  } = useProjectActions();

  const [scopeFilter, setScopeFilter] = useState('all'); // 'all' | 'owned' | 'shared'
  const [visibilityFilter, setVisibilityFilter] = useState('ALL'); // 'ALL' | 'PUBLIC' | 'PRIVATE'
  const [sortBy, setSortBy] = useState('updated'); // 'updated' | 'name' | 'commits'
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [inviteBusyId, setInviteBusyId] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    refreshRepositories();
  }, [refreshRepositories]);

  const counts = useMemo(() => {
    const list = repositories || [];
    return {
      all: list.length,
      owned: list.filter((r) => r.isOwned).length,
      shared: list.filter((r) => !r.isOwned).length,
      invited: list.filter((r) => r.membershipStatus === 'INVITED').length
    };
  }, [repositories]);

  const pendingInvites = useMemo(
    () => (repositories || []).filter((r) => r.membershipStatus === 'INVITED'),
    [repositories]
  );

  const filteredRepositories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (repositories || [])
      .filter((repo) => {
        if (scopeFilter === 'owned' && !repo.isOwned) return false;
        if (scopeFilter === 'shared' && repo.isOwned) return false;
        if (visibilityFilter !== 'ALL' && repo.visibility !== visibilityFilter) return false;
        if (q) {
          const hay = `${repo.name} ${repo.title} ${repo.description} ${repo.owner?.name || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        // Keep pending invitations surfaced first when viewing Shared or All
        if (a.membershipStatus !== b.membershipStatus) {
          return a.membershipStatus === 'INVITED' ? -1 : 1;
        }
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        if (sortBy === 'commits') return (b.counts?.commits || 0) - (a.counts?.commits || 0);
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  }, [repositories, scopeFilter, visibilityFilter, searchQuery, sortBy]);

  const handleAcceptInvite = async (repoId, openAfter = true) => {
    try {
      setInviteBusyId(repoId);
      setErrorMsg('');
      await api.acceptRepositoryInvite(repoId);
      await Promise.all([refreshRepositories(), loadInitialData()]);
      if (openAfter) setSelectedRepositoryId(repoId);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to accept repository invitation');
    } finally {
      setInviteBusyId(null);
    }
  };

  const handleDeclineInvite = async (repoId) => {
    try {
      setInviteBusyId(repoId);
      setErrorMsg('');
      await api.declineRepositoryInvite(repoId);
      await refreshRepositories();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to decline invitation');
    } finally {
      setInviteBusyId(null);
    }
  };

  // If a repository is selected, show the GitHub-style Repository Details View
  if (selectedRepositoryId) {
    return (
      <RepositoryDetailView
        repositoryId={selectedRepositoryId}
        onBack={() => setSelectedRepositoryId(null)}
        onRepositoriesChanged={refreshRepositories}
      />
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
        {/* Top Header */}
        <div className="glass-column rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="glass-badge rounded-2xl p-2.5">
              <FolderGit2 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-lg sm:text-xl font-extrabold text-slate-900 dark:text-zinc-100">
                My Repositories
              </h1>
              <p className="text-xs text-slate-600 dark:text-zinc-400">
                Manage owned and shared Git repositories, Pull Requests, RBAC access, and live VS Code sync.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="app-btn-primary py-2.5 px-4 text-xs shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Create New Repository</span>
          </button>
        </div>

        {errorMsg && (
          <div className="glass-subpanel rounded-2xl px-4 py-3 text-xs flex items-center justify-between gap-2">
            <span className="app-alert">{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg('')}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Pending Repository Invitations Banner */}
        {pendingInvites.length > 0 && (
          <div className="glass-active rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold">
              <Mail className="h-4 w-4 text-kyra-700 dark:text-cyan-300" />
              <span>Pending Repository Invitations ({pendingInvites.length})</span>
            </div>
            <div className="grid grid-cols-1 gap-2.5">
              {pendingInvites.map((inv) => (
                <div
                  key={inv.id}
                  className="glass-card-surface rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs sm:text-sm font-bold text-slate-900 dark:text-zinc-100">
                        {inv.owner?.name ? `${inv.owner.name} / ` : ''}
                        {inv.name}
                      </span>
                      <RoleBadge role={inv.myRole} size="sm" />
                      <VisibilityBadge visibility={inv.visibility} />
                    </div>
                    {inv.description && (
                      <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5 truncate">
                        {inv.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={inviteBusyId === inv.id}
                      onClick={() => handleDeclineInvite(inv.id)}
                      className="app-btn-secondary py-1.5 px-3 text-xs"
                    >
                      Decline
                    </button>
                    <button
                      type="button"
                      disabled={inviteBusyId === inv.id}
                      onClick={() => handleAcceptInvite(inv.id, true)}
                      className="app-btn-primary py-1.5 px-3.5 text-xs"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>{inviteBusyId === inv.id ? 'Joining...' : 'Accept & Open'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Filter Bar: Owned vs Shared/Invited + Search + Visibility + Sort */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="glass-subpanel inline-flex flex-wrap gap-1 p-1 rounded-2xl text-xs font-semibold">
            {[
              { id: 'all', label: 'All Repositories', count: counts.all },
              { id: 'owned', label: 'Owned Repositories', count: counts.owned },
              { id: 'shared', label: 'Shared / Invited', count: counts.shared }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setScopeFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 transition-all ${
                  scopeFilter === tab.id
                    ? 'glass-active font-bold'
                    : 'text-slate-700 dark:text-zinc-300 glass-hover'
                }`}
              >
                <span>{tab.label}</span>
                <span className="glass-badge rounded-full px-2 py-0.5 text-[10px] font-mono font-bold">
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Find a repository..."
                className="app-input py-2 pl-8 pr-3 text-xs"
              />
            </div>

            <select
              aria-label="Filter by visibility"
              value={visibilityFilter}
              onChange={(e) => setVisibilityFilter(e.target.value)}
              className="app-input w-auto py-2 px-3 text-xs font-semibold"
            >
              <option value="ALL">All Types</option>
              <option value="PUBLIC">Public</option>
              <option value="PRIVATE">Private</option>
            </select>

            <select
              aria-label="Sort repositories"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="app-input w-auto py-2 px-3 text-xs font-semibold"
            >
              <option value="updated">Last Updated</option>
              <option value="name">Name (A–Z)</option>
              <option value="commits">Most Commits</option>
            </select>
          </div>
        </div>

        {/* Repository List / Cards */}
        {loadingRepositories && (!repositories || repositories.length === 0) ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="glass-skeleton h-36 rounded-2xl" />
            <div className="glass-skeleton h-36 rounded-2xl" />
          </div>
        ) : filteredRepositories.length === 0 ? (
          <div className="glass-column rounded-3xl p-12 text-center space-y-3">
            <div className="glass-badge h-12 w-12 rounded-2xl flex items-center justify-center mx-auto">
              <FolderGit2 className="h-6 w-6" />
            </div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-zinc-100">
              {scopeFilter === 'owned'
                ? 'You have not created any repositories yet'
                : scopeFilter === 'shared'
                  ? 'No shared or invited repositories match your filter'
                  : 'No repositories found'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-zinc-400 max-w-md mx-auto">
              Create a new repository to start managing files, README docs, Pull Requests, and VS Code sync, or ask a teammate to invite you.
            </p>
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="app-btn-primary text-xs mt-2"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create New Repository</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {filteredRepositories.map((repo) => {
              const isInvited = repo.membershipStatus === 'INVITED';

              return (
                <div
                  key={repo.id}
                  onClick={() => {
                    if (!isInvited) setSelectedRepositoryId(repo.id);
                  }}
                  role={!isInvited ? 'button' : undefined}
                  tabIndex={!isInvited ? 0 : undefined}
                  onKeyDown={(e) => {
                    if (!isInvited && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      setSelectedRepositoryId(repo.id);
                    }
                  }}
                  className={`glass-card-surface rounded-2xl p-5 flex flex-col justify-between gap-4 text-left ${
                    !isInvited ? 'cursor-pointer' : ''
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <FolderGit2 className="h-4 w-4 text-kyra-700 dark:text-cyan-300 shrink-0" />
                        <span className="font-mono text-sm font-bold text-kyra-800 dark:text-cyan-200 truncate hover:underline">
                          {repo.owner?.name && !repo.isOwned ? `${repo.owner.name} / ` : ''}
                          {repo.name}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <RoleBadge role={repo.myRole} size="sm" />
                        <VisibilityBadge visibility={repo.visibility} />
                        {isInvited ? (
                          <span className="glass-badge rounded-full px-2 py-0.5 text-[10px] font-bold">
                            Invited
                          </span>
                        ) : (
                          <SyncStatusBadge
                            status={repo.extensionStatus}
                            lastSyncedAt={repo.lastSyncedAt}
                          />
                        )}
                      </div>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-zinc-400 line-clamp-2 leading-relaxed min-h-[2.25rem]">
                      {repo.description || 'No description provided.'}
                    </p>
                  </div>

                  <div className="pt-3 border-t glass-divider flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-600 dark:text-zinc-400">
                    <div className="flex flex-wrap items-center gap-3.5 font-mono">
                      <span className="inline-flex items-center gap-1" title="Branches">
                        <GitBranch className="h-3 w-3 text-kyra-700 dark:text-cyan-300" />
                        {repo.counts?.branches || 1}
                      </span>
                      <span className="inline-flex items-center gap-1" title="Commits">
                        <GitCommit className="h-3 w-3 text-kyra-700 dark:text-cyan-300" />
                        {repo.counts?.commits || 0}
                      </span>
                      <span className="inline-flex items-center gap-1" title="Open Pull Requests">
                        <GitPullRequest className="h-3 w-3 text-kyra-700 dark:text-cyan-300" />
                        {repo.counts?.openPullRequests || 0} PRs
                      </span>
                      <span className="inline-flex items-center gap-1" title="Active Collaborators">
                        <Users className="h-3 w-3 text-kyra-700 dark:text-cyan-300" />
                        {repo.counts?.collaborators || 1}
                      </span>
                    </div>

                    {isInvited ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={inviteBusyId === repo.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeclineInvite(repo.id);
                          }}
                          className="app-btn-secondary py-1 px-2.5 text-[11px]"
                        >
                          Decline
                        </button>
                        <button
                          type="button"
                          disabled={inviteBusyId === repo.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAcceptInvite(repo.id, true);
                          }}
                          className="app-btn-primary py-1 px-3 text-[11px]"
                        >
                          Accept Invite
                        </button>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-sans">
                        <Clock className="h-3 w-3" />
                        Updated {formatRelativeTime(repo.updatedAt)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create New Repository Modal */}
      <CreateRepositoryModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreated={async (created) => {
          await Promise.all([refreshRepositories(), loadInitialData()]);
          if (created?.id) {
            setSelectedRepositoryId(created.id);
          }
        }}
      />
    </div>
  );
}
