import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  GitPullRequest,
  GitMerge,
  GitBranch,
  Plus,
  CheckCircle2,
  XCircle,
  ArrowDownToLine,
  ArrowUpFromLine,
  RefreshCw,
  PlugZap,
  Globe,
  ChevronDown,
  ChevronUp,
  Lock,
  FileCode,
  X
} from 'lucide-react';
import { api } from '../../../api';
import { useAuth } from '../../../context/AuthContext';
import { formatRelativeTime, formatBytes } from '../shared/RoleBadge';

export default function RepoPullRequestsTab({ repository, refreshSignal = 0, onRepositoryChanged }) {
  const { user: currentUser } = useAuth();
  const perms = useMemo(() => new Set(repository?.permissions || []), [repository?.permissions]);
  const canCreatePr = perms.has('pr:create');
  const canMergePr = perms.has('pr:merge');

  const [section, setSection] = useState('prs'); // 'prs' | 'activity'
  const [statusFilter, setStatusFilter] = useState('OPEN'); // 'OPEN' | 'MERGED' | 'CLOSED' | 'ALL'
  const [activityFilter, setActivityFilter] = useState('ALL'); // 'ALL' | 'PUSH' | 'PULL' | 'SYNC'

  const [pullRequests, setPullRequests] = useState([]);
  const [prCounts, setPrCounts] = useState({ open: 0, merged: 0, closed: 0, total: 0 });
  const [activityLogs, setActivityLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Create PR state
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [sourceBranch, setSourceBranch] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [submittingPr, setSubmittingPr] = useState(false);

  // Expanded PR detail inspector
  const [expandedPrId, setExpandedPrId] = useState(null);
  const [expandedPrDetail, setExpandedPrDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [conflictChoices, setConflictChoices] = useState({});
  const [actingPr, setActingPr] = useState(false);

  const featureBranches = useMemo(
    () => (repository?.branches || []).filter((b) => !b.isProtected && b.status !== 'MERGED'),
    [repository?.branches]
  );

  const loadData = useCallback(async () => {
    if (!repository?.id) return;
    try {
      setLoading(true);
      const [prRes, actRes] = await Promise.all([
        api.getPullRequests(repository.id, statusFilter !== 'ALL' ? { status: statusFilter } : {}),
        api.getRepositoryActivity(repository.id, activityFilter !== 'ALL' ? { action: activityFilter } : {})
      ]);
      setPullRequests(prRes.pullRequests || []);
      setPrCounts(prRes.counts || { open: 0, merged: 0, closed: 0, total: 0 });
      setActivityLogs(actRes || []);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load pull requests and activity');
    } finally {
      setLoading(false);
    }
  }, [repository?.id, statusFilter, activityFilter]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshSignal]);

  useEffect(() => {
    if (featureBranches.length > 0 && !sourceBranch) {
      setSourceBranch(featureBranches[0].name);
    }
  }, [featureBranches, sourceBranch]);

  const toggleExpandPr = async (prId) => {
    if (expandedPrId === prId) {
      setExpandedPrId(null);
      setExpandedPrDetail(null);
      return;
    }
    try {
      setExpandedPrId(prId);
      setLoadingDetail(true);
      setConflictChoices({});
      const detail = await api.getPullRequest(repository.id, prId);
      setExpandedPrDetail(detail);
      if (detail.conflicts?.length) {
        const defaults = {};
        detail.conflicts.forEach((c) => {
          defaults[c.path] = 'branch';
        });
        setConflictChoices(defaults);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Failed to inspect pull request');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleCreatePr = async (e) => {
    e.preventDefault();
    if (!canCreatePr || !sourceBranch || !title.trim()) return;
    try {
      setSubmittingPr(true);
      setErrorMsg('');
      await api.createPullRequest(repository.id, {
        sourceBranch,
        targetBranch: 'main',
        title: title.trim(),
        description: description.trim()
      });
      setTitle('');
      setDescription('');
      setIsComposerOpen(false);
      setStatusFilter('OPEN');
      await loadData();
      onRepositoryChanged?.();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to open pull request');
    } finally {
      setSubmittingPr(false);
    }
  };

  const handleMergePr = async (prId) => {
    if (!canMergePr) return;
    try {
      setActingPr(true);
      setErrorMsg('');
      await api.mergePullRequest(repository.id, prId, { resolutions: conflictChoices });
      setExpandedPrId(null);
      setExpandedPrDetail(null);
      await loadData();
      onRepositoryChanged?.();
    } catch (err) {
      if (err.status === 409 && err.details?.conflicts) {
        setExpandedPrDetail((prev) => (prev ? { ...prev, conflicts: err.details.conflicts } : prev));
      }
      setErrorMsg(err.message || 'Merge failed');
    } finally {
      setActingPr(false);
    }
  };

  const handleClosePr = async (prId) => {
    try {
      setActingPr(true);
      setErrorMsg('');
      await api.closePullRequest(repository.id, prId);
      setExpandedPrId(null);
      setExpandedPrDetail(null);
      await loadData();
      onRepositoryChanged?.();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to close pull request');
    } finally {
      setActingPr(false);
    }
  };

  return (
    <div className="space-y-4">
      {errorMsg && (
        <div className="glass-subpanel rounded-2xl px-4 py-3 text-xs flex items-center justify-between gap-2">
          <span className="app-alert">{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg('')}
            className="text-slate-500 hover:text-slate-800 dark:hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Top Sub-View Switcher + New PR Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="glass-subpanel inline-flex p-1 rounded-2xl gap-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setSection('prs')}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 transition-all ${
              section === 'prs' ? 'glass-active font-bold' : 'glass-hover text-slate-700 dark:text-zinc-300'
            }`}
          >
            <GitPullRequest className="h-3.5 w-3.5" />
            <span>Pull Requests</span>
            <span className="glass-badge rounded-full px-2 py-0.5 text-[10px] font-mono font-bold">
              {prCounts.open}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSection('activity')}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 transition-all ${
              section === 'activity' ? 'glass-active font-bold' : 'glass-hover text-slate-700 dark:text-zinc-300'
            }`}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Pull / Sync Activity Log</span>
            <span className="glass-badge rounded-full px-2 py-0.5 text-[10px] font-mono font-bold">
              {activityLogs.length}
            </span>
          </button>
        </div>

        {section === 'prs' && (
          <div>
            {canCreatePr ? (
              <button
                type="button"
                onClick={() => setIsComposerOpen((v) => !v)}
                className="app-btn-primary text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Pull Request</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-zinc-400">
                <Lock className="h-3 w-3" />
                Viewers have read-only Pull Request access
              </span>
            )}
          </div>
        )}
      </div>

      {/* ── PULL REQUESTS SUB-SECTION ──────────────────────────────────────── */}
      {section === 'prs' && (
        <div className="space-y-4">
          {isComposerOpen && canCreatePr && (
            <form onSubmit={handleCreatePr} className="glass-card-surface rounded-2xl p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-zinc-100">
                  Open a New Pull Request
                </h3>
                <button
                  type="button"
                  onClick={() => setIsComposerOpen(false)}
                  className="text-slate-500 hover:text-slate-800 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {featureBranches.length === 0 ? (
                <p className="text-xs text-slate-600 dark:text-zinc-400">
                  No unmerged feature branches exist yet. Create a branch and push a commit in the{' '}
                  <strong>Code</strong> tab first, then open a Pull Request here.
                </p>
              ) : (
                <>
                  <div className="glass-subpanel rounded-xl p-3 flex flex-wrap items-center gap-2.5 text-xs font-mono">
                    <span className="text-slate-600 dark:text-zinc-400">base:</span>
                    <span className="glass-badge rounded-lg px-2 py-1 font-bold">main</span>
                    <span className="text-slate-400">←</span>
                    <span className="text-slate-600 dark:text-zinc-400">compare:</span>
                    <select
                      value={sourceBranch}
                      onChange={(e) => setSourceBranch(e.target.value)}
                      className="app-input w-auto py-1 px-2.5 text-xs font-mono"
                    >
                      {featureBranches.map((b) => (
                        <option key={b.name} value={b.name}>
                          {b.name} ({b.commitCount || 0} commits)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Pull Request title (e.g. feat: add OAuth session middleware)"
                      className="app-input text-xs sm:text-sm"
                    />
                  </div>

                  <div>
                    <textarea
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Describe what changed and why..."
                      className="app-input text-xs sm:text-sm resize-y"
                    />
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setIsComposerOpen(false)}
                      className="app-btn-secondary text-xs"
                    >
                      Cancel
                    </button>
                    <button type="submit" disabled={submittingPr} className="app-btn-primary text-xs">
                      <GitPullRequest className="h-3.5 w-3.5" />
                      <span>{submittingPr ? 'Creating PR...' : 'Create Pull Request'}</span>
                    </button>
                  </div>
                </>
              )}
            </form>
          )}

          {/* PR Filter Header */}
          <div className="glass-column rounded-2xl overflow-hidden">
            <div className="glass-column-header px-4 py-3 flex flex-wrap items-center gap-2 text-xs">
              {[
                { id: 'OPEN', label: `${prCounts.open} Open` },
                { id: 'MERGED', label: `${prCounts.merged} Merged` },
                { id: 'CLOSED', label: `${prCounts.closed} Closed` },
                { id: 'ALL', label: `All (${prCounts.total})` }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`rounded-xl px-3 py-1 font-semibold transition-all ${
                    statusFilter === tab.id
                      ? 'glass-active font-bold'
                      : 'text-slate-600 dark:text-zinc-400 glass-hover'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {loading ? (
              <div className="p-6 space-y-2.5">
                <div className="glass-skeleton h-14 rounded-xl" />
                <div className="glass-skeleton h-14 rounded-xl" />
              </div>
            ) : pullRequests.length === 0 ? (
              <div className="p-10 text-center space-y-1.5">
                <GitPullRequest className="h-7 w-7 mx-auto text-slate-400 dark:text-zinc-500" />
                <p className="text-sm font-bold text-slate-800 dark:text-zinc-200">
                  No {statusFilter !== 'ALL' ? statusFilter.toLowerCase() : ''} pull requests
                </p>
                <p className="text-xs text-slate-600 dark:text-zinc-400">
                  Push commits to a feature branch and open a Pull Request to review and merge changes into main.
                </p>
              </div>
            ) : (
              <div className="divide-y glass-divider">
                {pullRequests.map((pr) => {
                  const isExpanded = expandedPrId === pr.id;
                  const canClose = canMergePr || pr.authorId === currentUser?.id;
                  const StatusIcon =
                    pr.status === 'MERGED'
                      ? GitMerge
                      : pr.status === 'CLOSED'
                        ? XCircle
                        : GitPullRequest;

                  return (
                    <div key={pr.id} className="transition-colors">
                      <button
                        type="button"
                        onClick={() => toggleExpandPr(pr.id)}
                        className="w-full px-4 py-3.5 flex items-start justify-between gap-3 text-left glass-hover"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <StatusIcon
                            className={`h-4 w-4 mt-0.5 shrink-0 ${
                              pr.status === 'MERGED'
                                ? 'text-indigo-600 dark:text-indigo-300'
                                : pr.status === 'OPEN'
                                  ? 'text-cyan-600 dark:text-cyan-300'
                                  : 'text-slate-500 dark:text-zinc-400'
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-zinc-100">
                                {pr.title}
                              </span>
                              <span className="font-mono text-xs text-slate-500 dark:text-zinc-400">
                                #{pr.number}
                              </span>
                              <span className="glass-badge rounded-full px-2 py-0.5 text-[10px] font-mono font-bold">
                                {pr.sourceBranch} → {pr.targetBranch}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-1">
                              Opened {formatRelativeTime(pr.createdAt)} by{' '}
                              <strong>{pr.author?.name || 'Collaborator'}</strong>
                              {pr.status === 'MERGED' && pr.mergedBy
                                ? ` • Merged by ${pr.mergedBy.name} ${formatRelativeTime(pr.mergedAt)}`
                                : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="glass-control rounded-full px-2.5 py-0.5 text-[10px] font-bold">
                            {pr.status}
                          </span>
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4 text-slate-500" />
                          ) : (
                            <ChevronDown className="h-4 w-4 text-slate-500" />
                          )}
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="px-4 pb-4 pt-2 bg-white/25 dark:bg-black/20 space-y-3 border-t glass-divider">
                          {pr.description && (
                            <p className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed glass-subpanel rounded-xl p-3">
                              {pr.description}
                            </p>
                          )}

                          {loadingDetail ? (
                            <div className="glass-skeleton h-20 rounded-xl" />
                          ) : (
                            expandedPrDetail && (
                              <>
                                {/* Changed files preview */}
                                <div className="space-y-2">
                                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-zinc-400">
                                    Files Changed ({expandedPrDetail.changedFiles?.length || 0}) • Commits (
                                    {expandedPrDetail.commits?.length || 0})
                                  </p>
                                  <div className="grid grid-cols-1 gap-2">
                                    {(expandedPrDetail.changedFiles || []).map((f) => (
                                      <div
                                        key={f.path}
                                        className="glass-subpanel rounded-xl px-3 py-2 flex items-center justify-between text-xs font-mono"
                                      >
                                        <span className="inline-flex items-center gap-2 truncate">
                                          <FileCode className="h-3.5 w-3.5 text-kyra-700 dark:text-cyan-300 shrink-0" />
                                          <span className="truncate">{f.path}</span>
                                        </span>
                                        <div className="flex items-center gap-2 shrink-0 text-[10px]">
                                          <span className="glass-badge rounded px-1.5 py-0.5 font-bold">
                                            {f.action}
                                          </span>
                                          <span className="text-slate-500">{formatBytes(f.size)}</span>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>

                                {/* Conflict resolution selector if needed */}
                                {pr.status === 'OPEN' && expandedPrDetail.conflicts?.length > 0 && (
                                  <div className="glass-subpanel rounded-xl p-3.5 space-y-2.5">
                                    <p className="text-xs app-alert">
                                      {expandedPrDetail.conflicts.length} file(s) changed on both{' '}
                                      {pr.sourceBranch} and {pr.targetBranch}. Select which version to keep before merging:
                                    </p>
                                    {expandedPrDetail.conflicts.map((c) => (
                                      <div
                                        key={c.path}
                                        className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono pt-1"
                                      >
                                        <span>{c.path}</span>
                                        <select
                                          disabled={!canMergePr}
                                          value={conflictChoices[c.path] || 'branch'}
                                          onChange={(e) =>
                                            setConflictChoices((prev) => ({
                                              ...prev,
                                              [c.path]: e.target.value
                                            }))
                                          }
                                          className="app-input w-auto py-1 px-2.5 text-xs"
                                        >
                                          <option value="branch">Keep {pr.sourceBranch} changes</option>
                                          <option value="main">Keep main version</option>
                                        </select>
                                      </div>
                                    ))}
                                  </div>
                                )}

                                {/* Merge & Close Controls */}
                                {pr.status === 'OPEN' && (
                                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                                    <div className="text-xs text-slate-600 dark:text-zinc-400 flex items-center gap-1.5">
                                      <CheckCircle2 className="h-4 w-4 text-cyan-600 dark:text-cyan-300" />
                                      {canMergePr
                                        ? expandedPrDetail.canCleanlyMerge
                                          ? 'This branch has no conflicts with main and is ready to merge.'
                                          : 'Resolve the file choice above to merge into main.'
                                        : 'Only Repository Owners and Maintainers can merge Pull Requests.'}
                                    </div>

                                    <div className="flex items-center gap-2">
                                      {canClose && (
                                        <button
                                          type="button"
                                          disabled={actingPr}
                                          onClick={() => handleClosePr(pr.id)}
                                          className="app-btn-secondary py-1.5 px-3 text-xs"
                                        >
                                          Close PR
                                        </button>
                                      )}
                                      {canMergePr && (
                                        <button
                                          type="button"
                                          disabled={actingPr}
                                          onClick={() => handleMergePr(pr.id)}
                                          className="app-btn-primary py-1.5 px-4 text-xs"
                                        >
                                          <GitMerge className="h-3.5 w-3.5" />
                                          <span>{actingPr ? 'Merging...' : 'Merge Pull Request'}</span>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                )}
                              </>
                            )
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── PULL / SYNC ACTIVITY LOG SUB-SECTION ───────────────────────────── */}
      {section === 'activity' && (
        <div className="glass-column rounded-2xl overflow-hidden">
          <div className="glass-column-header px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'ALL', label: 'All Events' },
                { id: 'PUSH', label: 'Pushes & Commits' },
                { id: 'PULL', label: 'Pulls' },
                { id: 'SYNC', label: 'VS Code Syncs' }
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setActivityFilter(f.id)}
                  className={`rounded-xl px-3 py-1 font-semibold transition-all ${
                    activityFilter === f.id
                      ? 'glass-active font-bold'
                      : 'text-slate-600 dark:text-zinc-400 glass-hover'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={loadData}
              className="glass-control inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Refresh</span>
            </button>
          </div>

          {loading ? (
            <div className="p-6 space-y-2.5">
              <div className="glass-skeleton h-12 rounded-xl" />
              <div className="glass-skeleton h-12 rounded-xl" />
            </div>
          ) : activityLogs.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-600 dark:text-zinc-400">
              No pull or push sync events recorded yet.
            </div>
          ) : (
            <div className="divide-y glass-divider">
              {activityLogs.map((entry) => {
                const isPull = entry.action === 'PULL';
                const isVsCode = entry.source === 'VS_CODE';
                const ActionIcon = isPull ? ArrowDownToLine : ArrowUpFromLine;

                return (
                  <div
                    key={entry.id}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="glass-badge rounded-xl p-2 mt-0.5 shrink-0">
                        <ActionIcon className="h-3.5 w-3.5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900 dark:text-zinc-100">
                            {entry.user?.name || 'Collaborator'}
                          </span>
                          <span className="glass-badge rounded-full px-2 py-0.5 text-[10px] font-mono font-bold">
                            {entry.action}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full border border-slate-300/50 bg-white/40 dark:border-white/10 dark:bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:text-zinc-300">
                            {isVsCode ? (
                              <>
                                <PlugZap className="h-2.5 w-2.5 text-cyan-600 dark:text-cyan-300" />
                                VS Code Extension
                              </>
                            ) : (
                              <>
                                <Globe className="h-2.5 w-2.5 text-kyra-600 dark:text-sky-300" />
                                Web Workspace
                              </>
                            )}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-kyra-700 dark:text-cyan-300">
                            <GitBranch className="h-3 w-3" />
                            {entry.branch || 'main'}
                          </span>
                        </div>
                        <p className="text-slate-600 dark:text-zinc-400 mt-1 truncate">
                          {entry.commitMessage || entry.details || `${entry.action} on ${entry.branch}`}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 font-mono text-[11px] text-slate-500 dark:text-zinc-400 pl-9 sm:pl-0">
                      {entry.commitHash && (
                        <span className="glass-control rounded px-1.5 py-0.5 font-bold">
                          {entry.commitHash.slice(0, 7)}
                        </span>
                      )}
                      {entry.filesChanged > 0 && <span>{entry.filesChanged} file(s)</span>}
                      <span>{formatRelativeTime(entry.createdAt)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
