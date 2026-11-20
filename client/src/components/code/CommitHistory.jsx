import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  GitBranch,
  GitBranchPlus,
  GitCommit,
  Plus,
  Check,
  X,
} from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import ControlTreeNodePanel, { resolveCommitNodeFiles } from './ControlTreeNodePanel';
import ControlTreeCommitModal from './ControlTreeCommitModal';

const MAIN_ROW_Y = 128;
const ROW_HEIGHT = 118;
const LEFT_GUTTER = 196;
const START_X = 248;
const X_STEP = 148;

export default function CommitHistory() {
  const {
    commits,
    tasks,
    setSelectedTask,
    controlTreeBranches,
    createControlBranch,
    commitFileMetaMap,
  } = useProject();

  const [selectedCommit, setSelectedCommit] = useState(null);
  const [isBranchCreatorOpen, setIsBranchCreatorOpen] = useState(false);
  const [newBranchName, setNewBranchName] = useState('');
  const [forkFromHash, setForkFromHash] = useState('');
  const [commitModalState, setCommitModalState] = useState({
    isOpen: false,
    branch: 'main',
  });

  // Sort chronological (oldest -> newest left-to-right along branch timelines)
  const chronologicalCommits = useMemo(
    () =>
      [...commits].sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      ),
    [commits]
  );

  const mainCommits = useMemo(
    () => chronologicalCommits.filter((c) => !c.branch || c.branch === 'main'),
    [chronologicalCommits]
  );

  // Merge user-created branches with any non-main branches already stored in commit history
  const childBranches = useMemo(() => {
    const map = new Map();

    controlTreeBranches.forEach((b) => {
      map.set(b.name, {
        name: b.name,
        fromCommitHash: b.fromCommitHash || null,
        commits: [],
      });
    });

    chronologicalCommits.forEach((c) => {
      if (c.branch && c.branch !== 'main') {
        if (!map.has(c.branch)) {
          map.set(c.branch, {
            name: c.branch,
            fromCommitHash: null,
            commits: [],
          });
        }
        map.get(c.branch).commits.push(c);
      }
    });

    return Array.from(map.values());
  }, [controlTreeBranches, chronologicalCommits]);

  const allBranchNames = useMemo(
    () => ['main', ...childBranches.map((b) => b.name)],
    [childBranches]
  );

  const handleOpenBranchCreator = () => {
    const suggested = `feature/branch-${childBranches.length + 1}`;
    setNewBranchName(suggested);
    setForkFromHash(mainCommits[mainCommits.length - 1]?.hash || '');
    setIsBranchCreatorOpen(true);
  };

  const handleCreateBranchSubmit = (e) => {
    e.preventDefault();
    if (!newBranchName.trim()) return;
    const forkCommit = mainCommits.find((c) => c.hash === forkFromHash) || mainCommits[mainCommits.length - 1];
    createControlBranch({
      name: newBranchName.trim(),
      fromCommitHash: forkCommit?.hash || null,
      fromCommitId: forkCommit?.id || null,
    });
    setIsBranchCreatorOpen(false);
    setNewBranchName('');
  };

  const handleOpenTaskByTaskRef = (taskRef) => {
    if (!taskRef) return;
    const found = tasks.find((t) => t.id === taskRef.id || t.key === taskRef.key);
    if (found) setSelectedTask(found);
  };

  // Compute coordinates for Main Branch nodes and Forked Child Branches positioned underneath
  const graphLayout = useMemo(() => {
    const mainNodes = mainCommits.map((commit, idx) => ({
      commit,
      x: START_X + idx * X_STEP,
      y: MAIN_ROW_Y,
    }));

    let maxX = START_X + Math.max(2, mainCommits.length) * X_STEP + 60;

    const branchRows = childBranches.map((branch, rowIndex) => {
      const y = MAIN_ROW_Y + (rowIndex + 1) * ROW_HEIGHT;
      const forkNode =
        mainNodes.find((n) => n.commit.hash === branch.fromCommitHash) ||
        mainNodes[Math.min(rowIndex, Math.max(0, mainNodes.length - 1))] ||
        null;

      const forkX = forkNode ? forkNode.x : START_X;
      const forkEndX = forkX + 74;

      const nodes = branch.commits.map((commit, idx) => ({
        commit,
        x: forkEndX + 28 + idx * X_STEP,
        y,
      }));

      const endX =
        nodes.length > 0
          ? nodes[nodes.length - 1].x + 110
          : forkEndX + 160;
      if (endX + 40 > maxX) maxX = endX + 40;

      // SVG smooth downward bezier curve from Main Branch horizontal trunk into child branch
      const curveDelta = 36;
      const forkPath = `M ${forkX} ${MAIN_ROW_Y} C ${forkX + curveDelta} ${MAIN_ROW_Y}, ${forkEndX - curveDelta} ${y}, ${forkEndX} ${y}`;

      return {
        branch,
        y,
        forkX,
        forkEndX,
        endX,
        forkPath,
        nodes,
      };
    });

    const mainEndX = Math.max(
      maxX,
      mainNodes.length > 0 ? mainNodes[mainNodes.length - 1].x + 120 : START_X + 360
    );
    const totalHeight = Math.max(240, MAIN_ROW_Y + (branchRows.length + 1) * ROW_HEIGHT - 16);

    return {
      mainNodes,
      mainEndX,
      branchRows,
      totalWidth: Math.max(820, mainEndX + 40),
      totalHeight,
    };
  }, [mainCommits, childBranches]);

  const activeSelectedCommit = useMemo(() => {
    if (!selectedCommit) return null;
    return commits.find((c) => c.id === selectedCommit.id || c.hash === selectedCommit.hash) || selectedCommit;
  }, [selectedCommit, commits]);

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
            {allBranchNames.length} {allBranchNames.length === 1 ? 'branch' : 'branches'} • {commits.length} nodes
          </span>

          <button
            type="button"
            onClick={() => setCommitModalState({ isOpen: true, branch: 'main' })}
            className="glass-control flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold hover:shadow-[0_0_16px_rgba(34,211,238,0.22)] transition-all"
          >
            <GitCommit className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" />
            <span>Add Update / Commit</span>
          </button>

          <button
            type="button"
            onClick={handleOpenBranchCreator}
            className="app-btn-primary rounded-xl px-4 py-2 text-xs font-semibold shadow-[0_0_20px_rgba(34,211,238,0.25)]"
          >
            <GitBranchPlus className="h-3.5 w-3.5" />
            <span>Create New Branch</span>
          </button>
        </div>
      </div>

      {/* Inline Frosted Glass Branch Creator Popover */}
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
                className="app-input py-1.5 px-3 text-xs font-mono max-w-[220px]"
              />

              {mainCommits.length > 0 && (
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-[11px] text-slate-700 dark:text-zinc-300 font-medium">
                    Origin node:
                  </span>
                  <select
                    value={forkFromHash}
                    onChange={(e) => setForkFromHash(e.target.value)}
                    className="glass-control rounded-xl px-2.5 py-1.5 text-[11px] font-mono focus:outline-none"
                  >
                    {mainCommits.map((c) => (
                      <option key={c.id} value={c.hash}>
                        {c.hash} — {c.message.slice(0, 28)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="ml-auto flex items-center gap-2">
                <button
                  type="submit"
                  className="app-btn-primary rounded-xl px-3.5 py-1.5 text-xs"
                >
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

      {/* Main Canvas + Frosted Node Inspector Side Panel */}
      <div className="flex flex-1 gap-4 overflow-hidden min-h-[340px]">
        <div className="glass-column relative flex-1 rounded-3xl overflow-auto">
          <div
            className="relative min-w-full"
            style={{
              width: graphLayout.totalWidth,
              height: graphLayout.totalHeight,
            }}
          >
            {/* SVG Trunk Line, Fork Curves & Branch Tracks */}
            <svg
              width={graphLayout.totalWidth}
              height={graphLayout.totalHeight}
              className="pointer-events-none absolute inset-0"
            >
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

              {/* Ambient glow under Thick Main Branch horizontal line */}
              <line
                x1={LEFT_GUTTER - 6}
                y1={MAIN_ROW_Y}
                x2={graphLayout.mainEndX}
                y2={MAIN_ROW_Y}
                stroke="rgba(34, 211, 238, 0.32)"
                strokeWidth={12}
                strokeLinecap="round"
                filter="url(#controlTreeGlow)"
              />

              {/* Thick Central Horizontal Line — Main Branch */}
              <line
                x1={LEFT_GUTTER - 6}
                y1={MAIN_ROW_Y}
                x2={graphLayout.mainEndX}
                y2={MAIN_ROW_Y}
                stroke="url(#mainTrunkGradient)"
                strokeWidth={6}
                strokeLinecap="round"
              />

              {/* Dynamically Forked Branch Paths Positioned Underneath Main Branch */}
              {graphLayout.branchRows.map((row) => (
                <g key={row.branch.name}>
                  <motion.path
                    d={row.forkPath}
                    fill="none"
                    stroke="rgba(34, 211, 238, 0.25)"
                    strokeWidth={8}
                    strokeLinecap="round"
                    filter="url(#controlTreeGlow)"
                    initial={{ pathLength: 0, opacity: 0 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  />
                  <motion.path
                    d={row.forkPath}
                    fill="none"
                    stroke="url(#subBranchGradient)"
                    strokeWidth={3.5}
                    strokeLinecap="round"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  />
                  <motion.line
                    x1={row.forkEndX}
                    y1={row.y}
                    x2={row.endX}
                    y2={row.y}
                    stroke="url(#subBranchGradient)"
                    strokeWidth={3.5}
                    strokeLinecap="round"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.4, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
                  />
                </g>
              ))}
            </svg>

            {/* Left Lane Badge: Main Branch */}
            <div
              style={{ top: MAIN_ROW_Y - 22, left: 16 }}
              className="absolute z-10 flex w-[166px] items-center justify-between gap-1.5 rounded-xl border border-cyan-400/50 bg-white/80 dark:bg-zinc-900/80 px-2.5 py-2 backdrop-blur-md shadow-[0_0_16px_rgba(34,211,238,0.16)]"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.9)]" />
                  <span className="text-xs font-bold text-slate-900 dark:text-zinc-100 truncate">
                    Main Branch
                  </span>
                </div>
                <p className="text-[10px] font-mono text-slate-600 dark:text-zinc-400 pl-3.5">
                  main • {mainCommits.length}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCommitModalState({ isOpen: true, branch: 'main' })}
                className="rounded-lg p-1 text-kyra-700 dark:text-cyan-300 glass-hover"
                title="Add commit to Main Branch"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Left Lane Badges: Created Child Branches */}
            {graphLayout.branchRows.map((row) => (
              <div
                key={`label-${row.branch.name}`}
                style={{ top: row.y - 22, left: 16 }}
                className="glass-subpanel absolute z-10 flex w-[166px] items-center justify-between gap-1.5 rounded-xl px-2.5 py-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <GitBranch className="h-3 w-3 text-cyan-600 dark:text-cyan-300 shrink-0" />
                    <span
                      className="text-[11px] font-mono font-bold text-slate-900 dark:text-zinc-100 truncate"
                      title={row.branch.name}
                    >
                      {row.branch.name}
                    </span>
                  </div>
                  <p className="text-[10px] font-mono text-slate-600 dark:text-zinc-400 pl-4">
                    {row.branch.commits.length} updates
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setCommitModalState({ isOpen: true, branch: row.branch.name })
                  }
                  className="rounded-lg p-1 text-kyra-700 dark:text-cyan-300 glass-hover"
                  title={`Add commit to ${row.branch.name}`}
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}

            {/* Main Branch Circular Commit Nodes */}
            {graphLayout.mainNodes.map(({ commit, x, y }) => {
              const isSelected =
                activeSelectedCommit?.id === commit.id ||
                activeSelectedCommit?.hash === commit.hash;
              const filesCount =
                resolveCommitNodeFiles(commit, commitFileMetaMap).length || commit.filesChanged || 1;

              return (
                <div
                  key={commit.id}
                  style={{ left: x, top: y }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 z-20 flex items-center justify-center"
                >
                  <span className="pointer-events-none absolute bottom-full mb-2 rounded-md glass-badge px-1.5 py-0.5 text-[10px] font-mono font-bold whitespace-nowrap">
                    {commit.hash}
                  </span>

                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.22 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => setSelectedCommit(commit)}
                    className={`h-7 w-7 rounded-full border-2 flex items-center justify-center transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-cyan-400 border-white dark:border-zinc-900 shadow-[0_0_22px_rgba(34,211,238,0.95)] ring-4 ring-cyan-300/40'
                        : 'bg-sky-200 dark:bg-zinc-900 border-cyan-500/80 dark:border-cyan-400/80 shadow-[0_0_12px_rgba(34,211,238,0.45)] hover:bg-cyan-300 dark:hover:bg-cyan-500/30'
                    }`}
                    title={`Inspect commit ${commit.hash}: ${commit.message}`}
                  >
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        isSelected ? 'bg-white' : 'bg-kyra-700 dark:bg-cyan-300'
                      }`}
                    />
                  </motion.button>

                  <div className="pointer-events-none absolute top-full mt-2 flex flex-col items-center text-center">
                    <span className="max-w-[126px] truncate text-[10px] font-semibold text-slate-800 dark:text-zinc-200">
                      {commit.message}
                    </span>
                    <span className="text-[9px] font-mono text-slate-600 dark:text-zinc-400">
                      {filesCount} {filesCount === 1 ? 'file' : 'files'}
                    </span>
                  </div>
                </div>
              );
            })}

            {/* Add Commit quick circle on Main Branch tip */}
            <button
              type="button"
              onClick={() => setCommitModalState({ isOpen: true, branch: 'main' })}
              style={{ left: graphLayout.mainEndX - 18, top: MAIN_ROW_Y }}
              className="glass-control absolute -translate-x-1/2 -translate-y-1/2 z-20 flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-cyan-500/70 hover:scale-115 hover:shadow-[0_0_12px_rgba(34,211,238,0.5)] transition-all"
              title="Add update to Main Branch"
            >
              <Plus className="h-3 w-3 text-cyan-700 dark:text-cyan-300" />
            </button>

            {/* Child Branches Circular Commit Nodes */}
            {graphLayout.branchRows.map((row) => (
              <React.Fragment key={`nodes-${row.branch.name}`}>
                {row.nodes.map(({ commit, x, y }) => {
                  const isSelected =
                    activeSelectedCommit?.id === commit.id ||
                    activeSelectedCommit?.hash === commit.hash;
                  const filesCount =
                    resolveCommitNodeFiles(commit, commitFileMetaMap).length || commit.filesChanged || 1;

                  return (
                    <div
                      key={commit.id}
                      style={{ left: x, top: y }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 z-20 flex items-center justify-center"
                    >
                      <span className="pointer-events-none absolute bottom-full mb-1.5 rounded glass-badge px-1.5 py-0.2 text-[9px] font-mono font-bold whitespace-nowrap">
                        {commit.hash}
                      </span>

                      <motion.button
                        type="button"
                        whileHover={{ scale: 1.22 }}
                        whileTap={{ scale: 0.94 }}
                        onClick={() => setSelectedCommit(commit)}
                        className={`h-7 w-7 rounded-full border-2 flex items-center justify-center transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-cyan-400 border-white dark:border-zinc-900 shadow-[0_0_22px_rgba(34,211,238,0.95)] ring-4 ring-cyan-300/40'
                            : 'bg-white/90 dark:bg-zinc-900 border-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.4)] hover:bg-cyan-200 dark:hover:bg-cyan-500/25'
                        }`}
                        title={`Inspect ${row.branch.name} commit ${commit.hash}`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            isSelected ? 'bg-white' : 'bg-cyan-600 dark:bg-cyan-300'
                          }`}
                        />
                      </motion.button>

                      <div className="pointer-events-none absolute top-full mt-1.5 flex flex-col items-center text-center">
                        <span className="max-w-[126px] truncate text-[10px] font-semibold text-slate-800 dark:text-zinc-200">
                          {commit.message}
                        </span>
                        <span className="text-[9px] font-mono text-slate-600 dark:text-zinc-400">
                          {filesCount} {filesCount === 1 ? 'file' : 'files'}
                        </span>
                      </div>
                    </div>
                  );
                })}

                {/* Quick Add Update button directly on Child Branch line */}
                <button
                  type="button"
                  onClick={() =>
                    setCommitModalState({ isOpen: true, branch: row.branch.name })
                  }
                  style={{ left: row.endX - 18, top: row.y }}
                  className="glass-control absolute -translate-x-1/2 -translate-y-1/2 z-20 flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-cyan-500/70 hover:scale-115 hover:shadow-[0_0_12px_rgba(34,211,238,0.5)] transition-all"
                  title={`Add update / commit to ${row.branch.name}`}
                >
                  <Plus className="h-3 w-3 text-cyan-700 dark:text-cyan-300" />
                </button>
              </React.Fragment>
            ))}

            {mainCommits.length === 0 && childBranches.length === 0 && (
              <div className="glass-subpanel absolute left-60 top-36 rounded-2xl border-dashed px-6 py-4 text-xs text-slate-600 dark:text-zinc-400">
                No commits yet. Click <strong>Add Update / Commit</strong> or <strong>Create New Branch</strong> to begin building The Control Tree.
              </div>
            )}
          </div>
        </div>

        {/* Frosted-Glass Side Panel showing exact Created / Updated / Modified work files */}
        <ControlTreeNodePanel
          commit={activeSelectedCommit}
          commitFileMetaMap={commitFileMetaMap}
          onClose={() => setSelectedCommit(null)}
          onOpenTask={handleOpenTaskByTaskRef}
        />
      </div>

      {/* Commit Composer Modal for Main & Child Branches */}
      <ControlTreeCommitModal
        isOpen={commitModalState.isOpen}
        initialBranch={commitModalState.branch}
        branches={allBranchNames}
        onClose={() => setCommitModalState({ isOpen: false, branch: 'main' })}
      />
    </div>
  );
}
