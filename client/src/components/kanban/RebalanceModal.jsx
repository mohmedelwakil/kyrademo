import React, { useEffect, useState } from 'react';
import { SPRING } from '../../lib/motion';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { Scale, X, ArrowRight } from 'lucide-react';
import { api } from '../../api';

/**
 * Workload rebalancing, human in the loop: the server suggests reassignments,
 * the admin unticks any they disagree with, and only the kept ones are applied.
 */
export default function RebalanceModal({ projectId, onClose }) {
  const [data, setData] = useState(null);
  const [kept, setKept] = useState(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  useEffect(() => {
    api
      .getRebalance(projectId)
      .then((res) => {
        setData(res);
        setKept(new Set(res.moves.map((m) => m.taskId)));
      })
      .catch((err) => setError(err.message));
  }, [projectId]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !busy && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const name = (id) => (id ? data?.members.find((m) => m.userId === id)?.name || 'Former member' : 'Unassigned');
  const max = Math.max(1, ...(data?.members || []).flatMap((m) => [m.before, m.after]));
  const toggle = (id) =>
    setKept((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const apply = async () => {
    setBusy(true);
    setError('');
    try {
      const moves = data.moves.filter((m) => kept.has(m.taskId)).map(({ taskId, fromUserId, toUserId }) => ({ taskId, fromUserId, toUserId }));
      setResult(await api.applyRebalance(projectId, moves));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  // Portalled: the glass panel around the view (backdrop-filter) would otherwise trap position: fixed.
  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/45 p-3 backdrop-blur-md sm:p-6" onClick={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="rebalance-title"
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={SPRING}
        className="glass-modal flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl"
      >
        <div className="glass-column-header flex items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="glass-badge rounded-xl p-1.5">
              <Scale className="h-4 w-4" />
            </div>
            <div>
              <h3 id="rebalance-title" className="text-sm font-bold text-slate-900 dark:text-zinc-100">Rebalance workload</h3>
              <p className="text-[11px] text-slate-600 dark:text-zinc-400">
                {data ? `Suggested from open story points in ${data.scope}. Only unstarted work is moved.` : 'Working out who has what…'}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={busy} className="glass-control rounded-xl p-1.5" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {!data && !error && (
            <div className="space-y-2" aria-busy="true">
              <div className="glass-skeleton h-6 rounded-lg" />
              <div className="glass-skeleton h-6 rounded-lg" />
              <div className="glass-skeleton h-16 rounded-xl" />
            </div>
          )}

          {data && (
            <>
              <div className="space-y-1.5" aria-label="Open points per person, before and after">
                {data.members.map((m) => (
                  <div key={m.userId} className="grid grid-cols-[7rem_1fr_4.5rem] items-center gap-2 text-[11px]">
                    <span className="truncate font-semibold text-slate-800 dark:text-zinc-200">{m.name}</span>
                    <div className="glass-track relative h-2 overflow-hidden rounded-full">
                      <div className="absolute inset-y-0 left-0 rounded-full bg-slate-400/50 dark:bg-zinc-500/50" style={{ width: `${(m.before / max) * 100}%` }} />
                      <div className="absolute inset-y-0 left-0 rounded-full bg-kyra-700 dark:bg-cyan-400 transition-[width] duration-300" style={{ width: `${(m.after / max) * 100}%`, opacity: 0.85 }} />
                    </div>
                    <span className="text-right font-mono text-slate-700 dark:text-zinc-300">
                      {m.before === m.after ? `${m.after} pts` : `${m.before} → ${m.after}`}
                    </span>
                  </div>
                ))}
              </div>

              {data.moves.length === 0 ? (
                <p className="glass-subpanel rounded-xl p-4 text-center text-xs text-slate-700 dark:text-zinc-300">
                  The load is already even. Nothing to change.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {data.moves.map((m) => (
                    <li key={m.taskId}>
                      <label className="glass-subpanel flex cursor-pointer items-start gap-2.5 rounded-xl p-2.5 text-xs">
                        <input type="checkbox" checked={kept.has(m.taskId)} onChange={() => toggle(m.taskId)} disabled={Boolean(result)} className="mt-0.5" />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-1.5 font-semibold text-slate-900 dark:text-zinc-100">
                            <span className="font-mono">{m.taskKey}</span>
                            <span className="truncate">{m.title}</span>
                            <span className="glass-badge rounded px-1.5 text-[10px] font-mono">{m.points}p</span>
                          </span>
                          <span className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-700 dark:text-zinc-300">
                            {name(m.fromUserId)} <ArrowRight className="h-3 w-3" aria-label="to" /> {name(m.toUserId)}
                          </span>
                          <span className="mt-0.5 block text-[10px] text-slate-600 dark:text-zinc-400">{m.reason}</span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          {result && (
            <p role="status" className="glass-subpanel rounded-xl p-3 text-xs text-slate-800 dark:text-zinc-200">
              Reassigned {result.applied.length} task(s){result.applied.length ? `: ${result.applied.join(', ')}` : ''}.
              {result.skipped.length > 0 && ` Skipped ${result.skipped.map((s) => s.taskKey).join(', ')} (changed since the suggestion).`}
            </p>
          )}
          {error && <p role="alert" className="text-xs app-alert">{error}</p>}
        </div>

        <div className="glass-column-header flex items-center justify-end gap-2 border-t glass-divider px-6 py-3.5">
          <button type="button" onClick={onClose} disabled={busy} className="app-btn-secondary rounded-xl px-4 py-2 text-xs">
            {result ? 'Done' : 'Cancel'}
          </button>
          {!result && data?.moves.length > 0 && (
            <button type="button" onClick={apply} disabled={busy || kept.size === 0} className="app-btn-primary rounded-xl px-4 py-2 text-xs disabled:opacity-50">
              {busy ? 'Applying…' : `Apply ${kept.size} change${kept.size === 1 ? '' : 's'}`}
            </button>
          )}
        </div>
      </motion.div>
    </div>,
    document.body
  );
}
