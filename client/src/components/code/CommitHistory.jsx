import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { GitBranch, GitBranchPlus, GitCommit, GitMerge, GitPullRequest, Plus, Check, X, ZoomIn, ZoomOut, Maximize2 } from 'lucide-react';
import { useBoard, useProjectActions, useWorkspace } from '../../context/ProjectContext';
import { useProjectPermissions } from '../../features/auth/permissions';
import { api } from '../../api';
import ControlTreeNodePanel, { resolveCommitNodeFiles } from './ControlTreeNodePanel';
import ControlTreeCommitModal from './ControlTreeCommitModal';
import MergeReviewModal from './MergeReviewModal';

const TRUNK_Y = 128;
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 1.6;
const clampZoom = (z) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(z * 100) / 100));

/**
 * Pan (drag the empty canvas, or scroll) and zoom (ctrl/cmd + wheel, or the
 * buttons) for a scroll container. Zoom keeps the point under the cursor fixed.
 */
function usePanZoom() {
  const ref = useRef(null);
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;

  const zoomAt = (next, clientX, clientY) => {
    const el = ref.current;
    const z = clampZoom(next);
    if (!el || z === zoomRef.current) return;
    const rect = el.getBoundingClientRect();
    const px = (clientX ?? rect.left + rect.width / 2) - rect.left;
    const py = (clientY ?? rect.top + rect.height / 2) - rect.top;
    const k = z / zoomRef.current;
    const left = (el.scrollLeft + px) * k - px;
    const top = (el.scrollTop + py) * k - py;
    setZoom(z);
    requestAnimationFrame(() => el.scrollTo(left, top));
  };

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    // Non-passive so ctrl+wheel zooms the tree instead of the page.
    const onWheel = (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoomAt(zoomRef.current * Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const onPointerDown = (e) => {
    if (e.button !== 0 || e.target.closest('button, a, input, select')) return;
    const el = ref.current;
    const start = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop };
    el.setPointerCapture(e.pointerId);
    el.style.cursor = 'grabbing';
    const move = (ev) => el.scrollTo(start.left - (ev.clientX - start.x), start.top - (ev.clientY - start.y));
    const up = () => {
      el.style.cursor = '';
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };

  return { ref, zoom, zoomAt, onPointerDown };
}
const ROW_HEIGHT = 118;
const LEFT_GUTTER = 196;
const START_X = 248;
const X_STEP = 148;
const CURVE = 36;

const STATUS_LABEL = {
  MERGE_REQUESTED: 'awaiting review',
  MERGED: 'merged',
  ARCHIVED: 'archived'
};

/**
 * Lay the history out as a grid:
 *  - one row per branch, the trunk first, then branches in creation order;
 *  - one column per commit in time order across ALL branches.
 *
 * Every commit gets its own column, so nodes can never overlap, and a branch's
 * work lines up under the trunk commits it happened alongside. Fork curves start
 * at the branch's recorded fork point (on any branch), and a merged branch gets
 * a second curve from its tip into the merge commit.
 */
function layoutGraph(commits, branches) {
  const rowOf = new Map(branches.map((b, i) => [b.name, i]));
  const yOf = (name) => TRUNK_Y + (rowOf.get(name) ?? 0) * ROW_HEIGHT;

  const ordered = [...commits].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  const nodes = ordered.map((commit, i) => ({ commit, x: START_X + i * X_STEP, y: yOf(commit.branch || 'main') }));
  const nodeByHash = new Map(nodes.map((n) => [n.commit.hash, n]));
  const lastX = nodes.length ? nodes[nodes.length - 1].x : START_X;

  const lanes = branches.map((branch) => {
    const y = yOf(branch.name);
    const own = nodes.filter((n) => (n.commit.branch || 'main') === branch.name);
    const open = branch.status === 'ACTIVE' || branch.status === 'MERGE_REQUESTED';

    if (branch.isProtected) {
      return { branch, y, startX: LEFT_GUTTER - 6, endX: lastX + 90, forkPath: null, mergePath: null, open: true };
    }

    const fork = branch.fromCommitHash ? nodeByHash.get(branch.fromCommitHash) : null;
    const firstX = own.length ? own[0].x : (fork ? fork.x : lastX) + X_STEP * 0.6;
    const startX = fork ? Math.min(fork.x + X_STEP * 0.45, firstX - 20) : firstX - X_STEP * 0.45;
    const tip = own[own.length - 1];
    const endX = (tip ? tip.x : startX) + (open ? 70 : 0);

    const forkPath = fork
      ? `M ${fork.x} ${fork.y} C ${fork.x + CURVE} ${fork.y}, ${startX - CURVE} ${y}, ${startX} ${y}`
      : null;

    let mergePath = null;
    if (branch.status === 'MERGED' && tip) {
      const merge = nodes.find((n) => n.commit.mergeParentHash === tip.commit.hash);
      if (merge) mergePath = `M ${tip.x} ${y} C ${tip.x + CURVE * 2} ${y}, ${merge.x - CURVE} ${merge.y}, ${merge.x} ${merge.y}`;
    }
    return { branch, y, startX, endX, forkPath, mergePath, open };
  });

  return {
    nodes,
    lanes,
    width: Math.max(820, lastX + 160),
    height: Math.max(240, TRUNK_Y + branches.length * ROW_HEIGHT - 16)
  };
}

export default function CommitHistory() {
  const { commits, tasks, branches } = useBoard();
  const { activeProject } = useWorkspace();
  const { setSelectedTask, upsertBranch, refreshProjectData } = useProjectActions();
  const { can } = useProjectPermissions();
  const canCommit = can('commit:create');
  const canCommitToMain = can('branch:merge-main');
  const canBranch = can('branch:create');
  const canMerge = can('branch:merge-main');

  const [selectedCommit, setSelectedCommit] = useState(null);
  const [isBranchCreatorOpen, setIsBranchCreatorOpen] = useState(false);
  const [newBranchName, setNewBranchName] = useState('');
  const [forkFromHash, setForkFromHash] = useState('');
  const [commitModal, setCommitModal] = useState({ isOpen: false, branch: 'main' });
  const [actionError, setActionError] = useState('');
  const [busyBranchId, setBusyBranchId] = useState(null);
  const [mergeReview, setMergeReview] = useState(null); // { branch, conflicts, error }

  // The server lists the trunk first; keep a trunk row even before it exists.
  const lanesSource = useMemo(
    () => (branches.some((b) => b.isProtected) ? branches : [{ id: 'main', name: 'main', isProtected: true, status: 'ACTIVE' }, ...branches]),
    [branches]
  );
  const graph = useMemo(() => layoutGraph(commits, lanesSource), [commits, lanesSource]);
  const newestFirst = useMemo(() => [...graph.nodes].reverse().map((n) => n.commit), [graph.nodes]);
  const branchNames = useMemo(() => lanesSource.map((b) => b.name), [lanesSource]);
  const canvas = usePanZoom();

  const activeSelectedCommit = useMemo(() => {
    if (!selectedCommit) return null;
    return commits.find((c) => c.id === selectedCommit.id) || selectedCommit;
  }, [selectedCommit, commits]);

  const openCommit = (branch) => setCommitModal({ isOpen: true, branch });

  const handleOpenBranchCreator = () => {
    setNewBranchName(`feature/branch-${lanesSource.length}`);
    setForkFromHash(newestFirst.find((c) => (c.branch || 'main') === 'main')?.hash || newestFirst[0]?.hash || '');
    setActionError('');
    setIsBranchCreatorOpen(true);
  };

  const handleCreateBranchSubmit = async (e) => {
    e.preventDefault();
    if (!newBranchName.trim() || !activeProject) return;
    try {
      setActionError('');
      upsertBranch(await api.createBranch(activeProject.id, newBranchName.trim(), forkFromHash || undefined));
      setIsBranchCreatorOpen(false);
      setNewBranchName('');
    } catch (err) {
      setActionError(err.message);
    }
  };

  const handleRequestMerge = async (branch) => {
    try {
      setBusyBranchId(branch.id);
      setActionError('');
      upsertBranch(await api.requestMerge(branch.id));
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyBranchId(null);
    }
  };

  // A clean merge goes straight through. If both sides changed a file the
  // server answers 409 with both versions, and a reviewer decides each one.
  const handleMerge = async (branch, resolutions) => {
    try {
      setBusyBranchId(branch.id);
      setActionError('');
      const res = await api.mergeBranch(branch.id, resolutions);
      upsertBranch(res.branch);
      setMergeReview(null);
      refreshProjectData(); // main's files changed
    } catch (err) {
      if (err.status === 409 && err.details?.conflicts) {
        setMergeReview({ branch, conflicts: err.details.conflicts, error: resolutions ? err.message : '' });
      } else if (mergeReview) {
        setMergeReview((prev) => ({ ...prev, error: err.message }));
      } else {
        setActionError(err.message);
      }
    } finally {
      setBusyBranchId(null);
    }
  };

  const handleOpenTaskByTaskRef = (taskRef) => {
    if (!taskRef) return;
    const found = tasks.find((t) => t.id === taskRef.id || t.key === taskRef.key);
    if (found) setSelectedTask(found);
  };

  return (
    <div className="flex h-full flex-col p-4 sm:p-6 space-y-4 overflow-hidden">
      {/* Header & Controls */}
      <div className="glass-column flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 rounded-2xl">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
            <GitBranch className="h-5 w-5 text-cyan-600 dark:text-cyan-300" />
            <span>The Control Tree</span>
          </h2>
          <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
            Branch topology & version nodes • Click any commit circle to inspect modified files
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="glass-control rounded-xl px-3 py-1.5 text-[11px] font-mono font-semibold">
            {branchNames.length} {branchNames.length === 1 ? 'branch' : 'branches'} • {commits.length} nodes
          </span>

          {canCommit && (
            <button
              type="button"
              onClick={() => openCommit(canCommitToMain ? 'main' : '')}
              className="glass-control flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold hover:shadow-[0_0_16px_rgba(34,211,238,0.22)] transition-all"
            >
              <GitCommit className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" />
              <span>Add Update / Commit</span>
            </button>
          )}

          {canBranch && (
            <button
              type="button"
              onClick={handleOpenBranchCreator}
              className="app-btn-primary rounded-xl px-4 py-2 text-xs font-semibold shadow-[0_0_20px_rgba(34,211,238,0.25)]"
            >
              <GitBranchPlus className="h-3.5 w-3.5" />
              <span>Create New Branch</span>
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <p role="alert" className="glass-subpanel rounded-xl px-3.5 py-2 text-[11px] app-alert">
          {actionError}
        </p>
      )}

      {/* Inline branch creator: fork from any commit on any branch */}
      <AnimatePresence>
        {isBranchCreatorOpen && (
          <motion.form
            initial={{ opacity: 0, y: -8, height: 0 }}
            animate={{ opacity: 1, y: 0, height: 'auto' }}
            exit={{ opacity: 0, y: -8, height: 0 }}
            onSubmit={handleCreateBranchSubmit}
            className="overflow-hidden"
          >
            <div className="glass-active flex flex-wrap items-center gap-3 rounded-2xl p-3.5 shadow-[0_0_24px_rgba(34,211,238,0.18)]">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-cyan-100">
                <GitBranchPlus className="h-4 w-4 text-cyan-600 dark:text-cyan-300" />
                <span>Fork Branch</span>
              </div>

              <input
                type="text"
                required
                value={newBranchName}
                onChange={(e) => setNewBranchName(e.target.value)}
                placeholder="e.g. feature/auth-refresh"
                aria-label="New branch name"
                className="app-input py-1.5 px-3 text-xs font-mono max-w-[220px]"
              />

              {newestFirst.length > 0 && (
                <label className="flex items-center gap-1.5 text-xs">
                  <span className="text-[11px] text-slate-700 dark:text-zinc-300 font-medium">Origin node:</span>
                  <select
                    value={forkFromHash}
                    onChange={(e) => setForkFromHash(e.target.value)}
                    className="glass-control rounded-xl px-2.5 py-1.5 text-[11px] font-mono focus:outline-none max-w-[320px]"
                  >
                    {newestFirst.map((c) => (
                      <option key={c.id} value={c.hash}>
                        {c.hash} [{c.branch || 'main'}] — {c.message.slice(0, 28)}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="ml-auto flex items-center gap-2">
                <button type="submit" className="app-btn-primary rounded-xl px-3.5 py-1.5 text-xs">
                  <Check className="h-3.5 w-3.5" />
                  <span>Create Branch Path</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsBranchCreatorOpen(false)}
                  className="glass-control rounded-xl p-1.5"
                  aria-label="Cancel branch creation"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Canvas + node inspector */}
      <div className="flex flex-1 gap-4 overflow-hidden min-h-[340px]">
        <div className="relative flex-1 min-w-0">
        <div
          ref={canvas.ref}
          onPointerDown={canvas.onPointerDown}
          className="glass-column h-full rounded-3xl overflow-auto cursor-grab"
          aria-label="Control Tree canvas: drag to pan, Ctrl + scroll to zoom"
        >
          {/* Outer box takes the scaled size so scrollbars match what is drawn. */}
          <div style={{ width: graph.width * canvas.zoom, height: graph.height * canvas.zoom }}>
          <div className="relative min-w-full origin-top-left" style={{ width: graph.width, height: graph.height, transform: `scale(${canvas.zoom})` }}>
            <svg width={graph.width} height={graph.height} className="pointer-events-none absolute inset-0">
              <defs>
                <filter id="controlTreeGlow" x="-30%" y="-30%" width="160%" height="160%">
                  <feGaussianBlur stdDeviation="3.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                <linearGradient id="mainTrunkGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#1e3a5f" />
                  <stop offset="50%" stopColor="#2e78d2" />
                  <stop offset="100%" stopColor="#22d3ee" />
                </linearGradient>
                <linearGradient id="subBranchGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#38bdf8" />
                  <stop offset="100%" stopColor="#67e8f9" />
                </linearGradient>
              </defs>

              {graph.lanes.map((lane) =>
                lane.branch.isProtected ? (
                  <g key={lane.branch.name}>
                    <line x1={lane.startX} y1={lane.y} x2={lane.endX} y2={lane.y} stroke="rgba(34, 211, 238, 0.32)" strokeWidth={12} strokeLinecap="round" filter="url(#controlTreeGlow)" />
                    <line x1={lane.startX} y1={lane.y} x2={lane.endX} y2={lane.y} stroke="url(#mainTrunkGradient)" strokeWidth={6} strokeLinecap="round" />
                  </g>
                ) : (
                  <g key={lane.branch.name} opacity={lane.open ? 1 : 0.55}>
                    {lane.forkPath && (
                      <>
                        <motion.path d={lane.forkPath} fill="none" stroke="rgba(34, 211, 238, 0.25)" strokeWidth={8} strokeLinecap="round" filter="url(#controlTreeGlow)" initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }} />
                        <motion.path d={lane.forkPath} fill="none" stroke="url(#subBranchGradient)" strokeWidth={3.5} strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }} />
                      </>
                    )}
                    <motion.line x1={lane.startX} y1={lane.y} x2={lane.endX} y2={lane.y} stroke="url(#subBranchGradient)" strokeWidth={3.5} strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.4, delay: 0.15, ease: [0.22, 1, 0.36, 1] }} />
                    {lane.mergePath && (
                      <motion.path d={lane.mergePath} fill="none" stroke="url(#subBranchGradient)" strokeWidth={3} strokeDasharray="6 4" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.45, delay: 0.2, ease: [0.22, 1, 0.36, 1] }} />
                    )}
                  </g>
                )
              )}
            </svg>

            {/* Lane badges: name, status and actions */}
            {graph.lanes.map((lane) => {
              const { branch } = lane;
              const count = graph.nodes.filter((n) => (n.commit.branch || 'main') === branch.name).length;
              const mayCommitHere = canCommit && lane.open && (!branch.isProtected || canCommitToMain);
              const mergeable = !branch.isProtected && lane.open && count > 0;
              const busy = busyBranchId === branch.id;
              return (
                <div
                  key={`label-${branch.name}`}
                  style={{ top: lane.y - 22, left: 16 }}
                  className={`absolute z-10 flex w-[166px] items-center justify-between gap-1 rounded-xl px-2.5 py-2 ${
                    branch.isProtected
                      ? 'border border-cyan-400/50 bg-white/80 dark:bg-zinc-900/80 backdrop-blur-md shadow-[0_0_16px_rgba(34,211,238,0.16)]'
                      : 'glass-subpanel'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {branch.isProtected ? (
                        <span className="h-2 w-2 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.9)]" />
                      ) : (
                        <GitBranch className="h-3 w-3 text-cyan-600 dark:text-cyan-300 shrink-0" />
                      )}
                      <span className="text-[11px] font-mono font-bold text-slate-900 dark:text-zinc-100 truncate" title={branch.name}>
                        {branch.isProtected ? 'Main Branch' : branch.name}
                      </span>
                    </div>
                    <p className="text-[10px] font-mono text-slate-600 dark:text-zinc-400 pl-3.5 truncate">
                      {branch.isProtected ? `main • ${count}` : `${count} updates`}
                      {STATUS_LABEL[branch.status] ? ` • ${STATUS_LABEL[branch.status]}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center shrink-0">
                    {mergeable && canMerge && (
                      <button type="button" disabled={busy} onClick={() => handleMerge(branch)} className="rounded-lg p-1 text-kyra-700 dark:text-cyan-300 glass-hover disabled:opacity-50" title={`Merge ${branch.name} into main`} aria-label={`Merge ${branch.name} into main`}>
                        <GitMerge className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {mergeable && !canMerge && canBranch && branch.status === 'ACTIVE' && (
                      <button type="button" disabled={busy} onClick={() => handleRequestMerge(branch)} className="rounded-lg p-1 text-kyra-700 dark:text-cyan-300 glass-hover disabled:opacity-50" title={`Ask an admin to merge ${branch.name}`} aria-label={`Request merge of ${branch.name}`}>
                        <GitPullRequest className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {mayCommitHere && (
                      <button type="button" onClick={() => openCommit(branch.name)} className="rounded-lg p-1 text-kyra-700 dark:text-cyan-300 glass-hover" title={`Add commit to ${branch.name}`} aria-label={`Add commit to ${branch.name}`}>
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Commit nodes */}
            {graph.nodes.map(({ commit, x, y }) => {
              const onTrunk = (commit.branch || 'main') === 'main';
              const isSelected = activeSelectedCommit?.id === commit.id;
              const filesCount = resolveCommitNodeFiles(commit).length || commit.filesChanged || 1;
              return (
                <div key={commit.id} style={{ left: x, top: y }} className="absolute -translate-x-1/2 -translate-y-1/2 z-20 flex items-center justify-center">
                  <span className="pointer-events-none absolute bottom-full mb-2 rounded-md glass-badge px-1.5 py-0.5 text-[10px] font-mono font-bold whitespace-nowrap">
                    {commit.hash}
                  </span>
                  {isSelected && <span className="node-breathe pointer-events-none absolute inset-0 m-auto h-7 w-7 rounded-full" aria-hidden="true" />}
                  <motion.button
                    type="button"
                    aria-pressed={isSelected}
                    whileHover={{ scale: 1.22 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => setSelectedCommit(commit)}
                    className={`h-7 w-7 rounded-full border-2 flex items-center justify-center transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-cyan-400 border-white dark:border-zinc-900 shadow-[0_0_22px_rgba(34,211,238,0.95)] ring-4 ring-cyan-300/40'
                        : onTrunk
                          ? 'bg-sky-200 dark:bg-zinc-900 border-cyan-500/80 dark:border-cyan-400/80 shadow-[0_0_12px_rgba(34,211,238,0.45)] hover:bg-cyan-300 dark:hover:bg-cyan-500/30'
                          : 'bg-white/90 dark:bg-zinc-900 border-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.4)] hover:bg-cyan-200 dark:hover:bg-cyan-500/25'
                    }`}
                    title={`Inspect ${commit.branch || 'main'} commit ${commit.hash}: ${commit.message}`}
                  >
                    {commit.mergeParentHash ? (
                      <GitMerge className={`h-3 w-3 ${isSelected ? 'text-white' : 'text-kyra-700 dark:text-cyan-300'}`} />
                    ) : (
                      <span className={`${onTrunk ? 'h-2.5 w-2.5' : 'h-2 w-2'} rounded-full ${isSelected ? 'bg-white' : onTrunk ? 'bg-kyra-700 dark:bg-cyan-300' : 'bg-cyan-600 dark:bg-cyan-300'}`} />
                    )}
                  </motion.button>
                  <div className="pointer-events-none absolute top-full mt-2 flex flex-col items-center text-center">
                    <span className="max-w-[126px] truncate text-[10px] font-semibold text-slate-800 dark:text-zinc-200">{commit.message}</span>
                    <span className="text-[9px] font-mono text-slate-600 dark:text-zinc-400">
                      {filesCount} {filesCount === 1 ? 'file' : 'files'}
                    </span>
                  </div>
                </div>
              );
            })}

            {/* Quick "add commit" at the end of each open lane the user may commit to */}
            {graph.lanes
              .filter((lane) => lane.open && canCommit && (!lane.branch.isProtected || canCommitToMain))
              .map((lane) => (
                <button
                  key={`add-${lane.branch.name}`}
                  type="button"
                  onClick={() => openCommit(lane.branch.name)}
                  style={{ left: lane.endX - 18, top: lane.y }}
                  className="glass-control absolute -translate-x-1/2 -translate-y-1/2 z-20 flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-cyan-500/70 hover:shadow-[0_0_12px_rgba(34,211,238,0.5)] transition-shadow"
                  title={`Add update / commit to ${lane.branch.name}`}
                  aria-label={`Add commit to ${lane.branch.name}`}
                >
                  <Plus className="h-3 w-3 text-cyan-700 dark:text-cyan-300" />
                </button>
              ))}

            {commits.length === 0 && (
              <div className="glass-subpanel absolute left-60 top-36 rounded-2xl border-dashed px-6 py-4 text-xs text-slate-600 dark:text-zinc-400">
                No commits yet. Click <strong>Add Update / Commit</strong> or <strong>Create New Branch</strong> to begin building The Control Tree.
              </div>
            )}
          </div>
          </div>
        </div>
          <div className="glass-dropdown absolute bottom-3 right-3 z-30 flex items-center gap-0.5 !rounded-xl p-1">
            <button type="button" onClick={() => canvas.zoomAt(canvas.zoom / 1.2)} disabled={canvas.zoom <= ZOOM_MIN} className="rounded-lg p-1.5 text-slate-700 dark:text-zinc-300 glass-hover disabled:opacity-40" aria-label="Zoom out">
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => canvas.zoomAt(1)} className="min-w-[3rem] rounded-lg px-1.5 py-1 text-[10px] font-mono font-bold text-slate-800 dark:text-zinc-200 glass-hover" aria-label="Reset zoom">
              {Math.round(canvas.zoom * 100)}%
            </button>
            <button type="button" onClick={() => canvas.zoomAt(canvas.zoom * 1.2)} disabled={canvas.zoom >= ZOOM_MAX} className="rounded-lg p-1.5 text-slate-700 dark:text-zinc-300 glass-hover disabled:opacity-40" aria-label="Zoom in">
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                const el = canvas.ref.current;
                if (el) canvas.zoomAt(Math.min(el.clientWidth / graph.width, el.clientHeight / graph.height, 1));
              }}
              className="rounded-lg p-1.5 text-slate-700 dark:text-zinc-300 glass-hover"
              aria-label="Fit tree to view"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <ControlTreeNodePanel commit={activeSelectedCommit} onClose={() => setSelectedCommit(null)} onOpenTask={handleOpenTaskByTaskRef} />
      </div>

      <ControlTreeCommitModal
        isOpen={commitModal.isOpen}
        initialBranch={commitModal.branch}
        branches={branchNames.filter((name) => {
          const b = lanesSource.find((x) => x.name === name);
          return b && (b.status === 'ACTIVE' || b.status === 'MERGE_REQUESTED');
        })}
        onClose={() => setCommitModal({ isOpen: false, branch: 'main' })}
      />

      {mergeReview && (
        <MergeReviewModal
          branchId={mergeReview.branch.id}
          branchName={mergeReview.branch.name}
          conflicts={mergeReview.conflicts}
          busy={busyBranchId === mergeReview.branch.id}
          error={mergeReview.error}
          onCancel={() => setMergeReview(null)}
          onConfirm={(resolutions) => handleMerge(mergeReview.branch, resolutions)}
        />
      )}
    </div>
  );
}
