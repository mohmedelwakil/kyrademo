import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  GitBranch,
  GitCommit,
  FileCode2,
  FilePlus2,
  FileEdit,
  ExternalLink,
  Clock,
  User,
} from 'lucide-react';

export function resolveCommitNodeFiles(commit, commitFileMetaMap = {}) {
  if (!commit) return [];

  const cached = commitFileMetaMap?.[commit.hash];
  if (Array.isArray(cached) && cached.length > 0) {
    return cached;
  }

  if (commit.diffSummary) {
    try {
      const parsed = JSON.parse(commit.diffSummary);
      if (Array.isArray(parsed.detailedFiles) && parsed.detailedFiles.length > 0) {
        return parsed.detailedFiles;
      }
      if (Array.isArray(parsed.fileList) && parsed.fileList.length > 0) {
        const inferred = commit.message?.toLowerCase().startsWith('feat') ? 'CREATED' : 'UPDATED';
        return parsed.fileList.map((fp) => ({
          path: fp,
          name: String(fp).split('/').pop(),
          action: inferred,
        }));
      }
    } catch { /* fallback cleanly below */ }
  }

  return [];
}

const ACTION_BADGE = {
  CREATED: {
    label: 'Created',
    Icon: FilePlus2,
    classes:
      'border-cyan-400/55 bg-cyan-400/20 text-kyra-950 dark:text-cyan-200 shadow-[0_0_10px_rgba(34,211,238,0.22)]',
  },
  UPDATED: {
    label: 'Updated',
    Icon: FileEdit,
    classes:
      'border-sky-400/45 bg-sky-300/25 text-slate-900 dark:bg-sky-500/20 dark:text-sky-200',
  },
  MODIFIED: {
    label: 'Modified',
    Icon: FileCode2,
    classes:
      'glass-badge',
  },
};

export default function ControlTreeNodePanel({
  commit,
  commitFileMetaMap = {},
  onClose,
  onOpenTask,
}) {
  const workFiles = resolveCommitNodeFiles(commit, commitFileMetaMap);

  return (
    <AnimatePresence>
      {commit && (
        <motion.aside
          key={commit.id || commit.hash}
          initial={{ opacity: 0, x: 28, scale: 0.98 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          exit={{ opacity: 0, x: 28, scale: 0.98 }}
          transition={{ type: 'spring', stiffness: 360, damping: 28 }}
          className="glass-modal relative z-30 flex w-full lg:w-96 shrink-0 flex-col rounded-2xl overflow-hidden border border-cyan-300/60 dark:border-cyan-400/35 shadow-[0_18px_46px_rgba(34,211,238,0.16)]"
        >
          {/* Header */}
          <div className="glass-column-header flex items-start justify-between gap-2 px-4 py-3.5">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/60 bg-cyan-400/20 px-2 py-0.5 font-mono text-[11px] font-bold text-kyra-950 dark:text-cyan-200 shadow-[0_0_10px_rgba(34,211,238,0.25)]">
                  <GitCommit className="h-3 w-3" />
                  {commit.hash}
                </span>
                <span className="glass-subpanel inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:text-zinc-300">
                  <GitBranch className="h-2.5 w-2.5 text-cyan-600 dark:text-cyan-300" />
                  {commit.branch || 'main'}
                </span>
              </div>
              <p className="mt-2 text-xs font-bold text-slate-900 dark:text-zinc-100 leading-snug">
                {commit.message}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-slate-600 dark:text-zinc-400 glass-hover hover:text-slate-900 dark:hover:text-white transition-colors shrink-0"
              title="Close version inspector"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Author & Metadata */}
          <div className="px-4 py-3 border-b glass-divider space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <div className="flex items-center gap-2 text-slate-700 dark:text-zinc-300">
                {commit.author?.avatar ? (
                  <img
                    src={commit.author.avatar}
                    alt={commit.author.name}
                    className="h-5 w-5 rounded-full object-cover ring-1 ring-white/80 dark:ring-white/20"
                  />
                ) : (
                  <User className="h-4 w-4 text-slate-500" />
                )}
                <span className="font-semibold text-slate-900 dark:text-zinc-100">
                  {commit.author?.name || 'Developer'}
                </span>
              </div>

              <span className="flex items-center gap-1 text-[10px] font-mono text-slate-600 dark:text-zinc-400">
                <Clock className="h-3 w-3" />
                {new Date(commit.createdAt).toLocaleString()}
              </span>
            </div>

            {commit.task && (
              <button
                type="button"
                onClick={() => onOpenTask?.(commit.task)}
                className="glass-active inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[10px] font-mono font-bold hover:opacity-90 transition-opacity"
              >
                <span>Linked Task: {commit.task.key}</span>
                <ExternalLink className="h-2.5 w-2.5" />
              </button>
            )}
          </div>

          {/* Work Files Created / Updated / Modified List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-zinc-400">
                Work Files in Version ({workFiles.length || commit.filesChanged || 0})
              </h4>
            </div>

            {workFiles.length === 0 ? (
              <div className="glass-subpanel rounded-xl border-dashed p-4 text-center text-[11px] text-slate-600 dark:text-zinc-400">
                {commit.filesChanged || 1} file change(s) recorded in snapshot summary.
              </div>
            ) : (
              <div className="space-y-2">
                {workFiles.map((wf, index) => {
                  const meta = ACTION_BADGE[wf.action?.toUpperCase()] || ACTION_BADGE.MODIFIED;
                  const ActionIcon = meta.Icon;

                  return (
                    <div
                      key={`${wf.path}-${index}`}
                      className="glass-subpanel flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs transition-all hover:border-cyan-400/50"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <ActionIcon className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300 shrink-0" />
                        <div className="min-w-0">
                          <p className="truncate font-mono text-[11px] font-semibold text-slate-900 dark:text-zinc-100" title={wf.path}>
                            {wf.path}
                          </p>
                          {wf.size ? (
                            <p className="text-[10px] font-mono text-slate-500 dark:text-zinc-400">
                              {wf.size} B
                            </p>
                          ) : null}
                        </div>
                      </div>

                      <span
                        className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-mono font-bold ${meta.classes}`}
                      >
                        {meta.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
