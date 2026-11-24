import React, { useEffect, useState } from 'react';
import { SPRING } from '../../lib/motion';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { GitMerge, X, Sparkles, PencilLine } from 'lucide-react';
import { api } from '../../api';
import AiBadge from '../common/AiBadge';

/**
 * Human review of a merge that both sides changed.
 *
 * For every conflicting file the reviewer keeps main's version, the branch's,
 * or a combined version: proposed by the AI (on request) or written by hand,
 * editable either way. Nothing is merged until every file has a choice; the
 * server enforces the same rule and re-checks combined JS/JSON for syntax.
 */
export default function MergeReviewModal({ branchId, branchName, conflicts, busy, error, onCancel, onConfirm }) {
  const [choices, setChoices] = useState({}); // path -> 'main' | 'branch' | 'combined'
  const [combined, setCombined] = useState({}); // path -> { content, syntax, fromAi, edited }
  const [asking, setAsking] = useState({}); // path -> true while the AI works
  const [aiErrors, setAiErrors] = useState({});
  const decided = conflicts.every((c) => choices[c.path] && (choices[c.path] !== 'combined' || combined[c.path]));

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !busy && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onCancel]);

  const askAi = async (path) => {
    setAsking((a) => ({ ...a, [path]: true }));
    setAiErrors((e) => ({ ...e, [path]: '' }));
    try {
      const proposal = await api.aiMergeProposal(branchId, path);
      setCombined((c) => ({ ...c, [path]: { content: proposal.content, syntax: proposal.syntax, fromAi: true, edited: false } }));
      setChoices((c) => ({ ...c, [path]: 'combined' }));
    } catch (err) {
      setAiErrors((e) => ({ ...e, [path]: err.message }));
    } finally {
      setAsking((a) => ({ ...a, [path]: false }));
    }
  };

  const writeByHand = (c) => {
    setCombined((prev) => ({ ...prev, [c.path]: { content: c.branchContent ?? c.mainContent ?? '', syntax: null, fromAi: false, edited: true } }));
    setChoices((prev) => ({ ...prev, [c.path]: 'combined' }));
  };

  const confirm = () =>
    onConfirm(
      Object.fromEntries(
        conflicts.map((c) => [c.path, choices[c.path] === 'combined' ? { content: combined[c.path].content } : choices[c.path]])
      )
    );

  const optionClass = (active) =>
    `flex flex-col gap-2 rounded-xl border p-2.5 cursor-pointer transition-colors ${
      active ? 'border-cyan-400/80 bg-cyan-400/10 shadow-[0_0_14px_rgba(34,211,238,0.22)]' : 'border-slate-300/50 dark:border-white/10'
    }`;

  // Portalled: the glass panel around the view (backdrop-filter) would otherwise trap position: fixed.
  return createPortal(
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
        transition={SPRING}
        className="glass-modal flex max-h-[88vh] w-full max-w-5xl flex-col rounded-3xl overflow-hidden"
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
                {conflicts.length} file{conflicts.length === 1 ? ' was' : 's were'} changed on both sides. Keep one version or combine them.
              </p>
            </div>
          </div>
          <button type="button" onClick={onCancel} disabled={busy} className="glass-control rounded-xl p-1.5" aria-label="Cancel merge">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {conflicts.map((c) => {
            const mine = combined[c.path];
            return (
              <fieldset key={c.path} className="app-card-subtle rounded-2xl p-3.5">
                <legend className="px-1 text-xs font-mono font-bold text-slate-900 dark:text-zinc-100">{c.path}</legend>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {[
                    ['main', 'Keep main', c.mainContent],
                    ['branch', `Take ${branchName}`, c.branchContent]
                  ].map(([side, label, content]) => (
                    <label key={side} className={optionClass(choices[c.path] === side)}>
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

                {/* Combined version: AI proposal or hand-written, always editable before merging. */}
                {mine ? (
                  <label className={`mt-3 ${optionClass(choices[c.path] === 'combined')}`}>
                    <span className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-800 dark:text-zinc-200">
                      <input
                        type="radio"
                        name={`resolve-${c.path}`}
                        checked={choices[c.path] === 'combined'}
                        onChange={() => setChoices((prev) => ({ ...prev, [c.path]: 'combined' }))}
                      />
                      Combined version
                      {mine.fromAi && !mine.edited && <AiBadge label="Proposal" title="Proposed by AI — read it before merging" />}
                      {mine.fromAi && mine.edited && <span className="glass-subpanel rounded-full px-2 py-0.5 text-[10px]">AI proposal, edited</span>}
                      <span className="ml-auto text-[10px] font-medium text-slate-600 dark:text-zinc-400" role="status">
                        {mine.edited || !mine.syntax
                          ? 'Syntax is checked again when you merge'
                          : !mine.syntax.checked
                            ? 'Syntax not checked for this file type'
                            : mine.syntax.ok
                              ? `Parses as valid ${mine.syntax.language === 'json' ? 'JSON' : 'JavaScript'}`
                              : ''}
                      </span>
                    </span>
                    {mine.syntax?.checked && !mine.syntax.ok && !mine.edited && (
                      <span role="alert" className="text-[11px] app-alert">
                        Does not parse{mine.syntax.line ? ` (line ${mine.syntax.line})` : ''}: {mine.syntax.error}. Fix it below or pick a side.
                      </span>
                    )}
                    <textarea
                      value={mine.content}
                      onChange={(e) => {
                        const content = e.target.value;
                        setCombined((prev) => ({ ...prev, [c.path]: { ...prev[c.path], content, edited: true } }));
                        setChoices((prev) => ({ ...prev, [c.path]: 'combined' }));
                      }}
                      rows={Math.min(16, Math.max(5, mine.content.split('\n').length + 1))}
                      spellCheck={false}
                      aria-label={`Combined version of ${c.path}`}
                      className="app-input font-mono text-[11px] leading-relaxed"
                    />
                  </label>
                ) : (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => askAi(c.path)}
                      disabled={asking[c.path] || busy}
                      className="glass-control flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-semibold disabled:opacity-60"
                    >
                      <Sparkles className={`h-3.5 w-3.5 ${asking[c.path] ? 'animate-pulse' : ''}`} />
                      {asking[c.path] ? 'Combining…' : 'Ask AI to combine'}
                    </button>
                    <button
                      type="button"
                      onClick={() => writeByHand(c)}
                      disabled={busy}
                      className="flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-semibold text-kyra-700 dark:text-cyan-300 glass-hover"
                    >
                      <PencilLine className="h-3.5 w-3.5" />
                      Combine by hand
                    </button>
                    {aiErrors[c.path] && (
                      <span role="alert" className="text-[11px] app-alert">
                        {aiErrors[c.path]}
                      </span>
                    )}
                  </div>
                )}
              </fieldset>
            );
          })}
        </div>

        <div className="glass-column-header flex items-center justify-between gap-3 border-t glass-divider px-6 py-3.5">
          <span role={error ? 'alert' : undefined} className={`text-[11px] ${error ? 'app-alert' : 'text-slate-600 dark:text-zinc-400'}`}>
            {error || (decided ? 'Ready to merge.' : 'Choose a version for every file to continue.')}
          </span>
          <div className="flex gap-2">
            <button type="button" onClick={onCancel} disabled={busy} className="app-btn-secondary rounded-xl px-4 py-2 text-xs">
              Cancel
            </button>
            <button type="button" disabled={!decided || busy} onClick={confirm} className="app-btn-primary rounded-xl px-4 py-2 text-xs disabled:opacity-50">
              <GitMerge className="h-3.5 w-3.5" />
              <span>{busy ? 'Merging…' : 'Merge with these choices'}</span>
            </button>
          </div>
        </div>
      </motion.div>
    </div>,
    document.body
  );
}
