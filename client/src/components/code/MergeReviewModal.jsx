import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { GitMerge, X } from 'lucide-react';

/**
 * Human review of a merge that both sides changed.
 *
 * For every conflicting file the reviewer sees the trunk's version next to the
 * branch's and must pick one. Nothing is merged until every file has a choice;
 * the server enforces the same rule.
 */
export default function MergeReviewModal({ branchName, conflicts, busy, error, onCancel, onConfirm }) {
  const [choices, setChoices] = useState({});
  const decided = conflicts.every((c) => choices[c.path]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !busy && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onCancel]);

  return (
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-6 bg-black/45 backdrop-blur-md"
      onClick={(e) => e.target === e.currentTarget && !busy && onCancel()}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="merge-review-title"
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
        className="glass-modal flex max-h-[88vh] w-full max-w-4xl flex-col rounded-3xl overflow-hidden"
      >
        <div className="glass-column-header flex items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="glass-badge rounded-xl p-1.5">
              <GitMerge className="h-4 w-4 text-cyan-600 dark:text-cyan-300" />
            </div>
            <div>
              <h3 id="merge-review-title" className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                Review merge: <code className="font-mono">{branchName}</code> → main
              </h3>
              <p className="text-[11px] text-slate-600 dark:text-zinc-400">
                {conflicts.length} file{conflicts.length === 1 ? ' was' : 's were'} changed on both sides. Choose which version to keep.
              </p>
            </div>
          </div>
          <button type="button" onClick={onCancel} disabled={busy} className="glass-control rounded-xl p-1.5" aria-label="Cancel merge">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {conflicts.map((c) => (
            <fieldset key={c.path} className="app-card-subtle rounded-2xl p-3.5">
              <legend className="px-1 text-xs font-mono font-bold text-slate-900 dark:text-zinc-100">{c.path}</legend>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {[
                  ['main', 'Keep main', c.mainContent],
                  ['branch', `Take ${branchName}`, c.branchContent]
                ].map(([side, label, content]) => (
                  <label
                    key={side}
                    className={`flex flex-col gap-2 rounded-xl border p-2.5 cursor-pointer transition-colors ${
                      choices[c.path] === side
                        ? 'border-cyan-400/80 bg-cyan-400/10 shadow-[0_0_14px_rgba(34,211,238,0.22)]'
                        : 'border-slate-300/50 dark:border-white/10'
                    }`}
                  >
                    <span className="flex items-center gap-2 text-[11px] font-semibold text-slate-800 dark:text-zinc-200">
                      <input
                        type="radio"
                        name={`resolve-${c.path}`}
                        checked={choices[c.path] === side}
                        onChange={() => setChoices((prev) => ({ ...prev, [c.path]: side }))}
                      />
                      {label}
                    </span>
                    <pre className="max-h-56 overflow-auto rounded-lg bg-slate-900/5 dark:bg-black/30 p-2.5 text-[11px] leading-relaxed font-mono text-slate-800 dark:text-zinc-200 whitespace-pre-wrap break-all">
                      {content ?? '(file does not exist on this side)'}
                    </pre>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>

        <div className="glass-column-header flex items-center justify-between gap-3 border-t glass-divider px-6 py-3.5">
          <span role={error ? 'alert' : undefined} className={`text-[11px] ${error ? 'font-semibold text-rose-700 dark:text-rose-300' : 'text-slate-600 dark:text-zinc-400'}`}>
            {error || (decided ? 'Ready to merge.' : 'Choose a version for every file to continue.')}
          </span>
          <div className="flex gap-2">
            <button type="button" onClick={onCancel} disabled={busy} className="app-btn-secondary rounded-xl px-4 py-2 text-xs">
              Cancel
            </button>
            <button
              type="button"
              disabled={!decided || busy}
              onClick={() => onConfirm(choices)}
              className="app-btn-primary rounded-xl px-4 py-2 text-xs disabled:opacity-50"
            >
              <GitMerge className="h-3.5 w-3.5" />
              <span>{busy ? 'Merging…' : 'Merge with these choices'}</span>
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
