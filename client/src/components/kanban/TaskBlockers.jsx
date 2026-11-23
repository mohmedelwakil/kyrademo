import React, { useState } from 'react';
import { OctagonAlert, CheckCircle2, Plus } from 'lucide-react';
import { api } from '../../api';
import { useBoard, useProjectActions, useWorkspace, upsertById } from '../../context/ProjectContext';
import { useProjectPermissions } from '../../features/auth/permissions';

const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

/**
 * Blockers on one task: raise one (contributors), see who is blocked and why,
 * and resolve it (reporter, assignee or admin — the server enforces the same).
 */
export default function TaskBlockers({ task }) {
  const { blockers } = useBoard();
  const { activeProject, activeUser } = useWorkspace();
  const { setBlockers } = useProjectActions();
  const { can, isAdmin } = useProjectPermissions();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState({ title: '', severity: 'MEDIUM', description: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const list = blockers.filter((b) => b.taskId === task.id);
  const open = list.filter((b) => b.status !== 'RESOLVED');
  const canReport = can('blocker:report');
  const mayResolve = (b) => isAdmin || b.reportedBy?.id === activeUser?.id || task.assigneeId === activeUser?.id;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const created = await api.reportBlocker({ projectId: activeProject.id, taskId: task.id, ...form });
      setBlockers((prev) => upsertById(prev, created));
      setForm({ title: '', severity: 'MEDIUM', description: '' });
      setIsFormOpen(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const resolve = async (b) => {
    setError('');
    // Optimistic: shown resolved at once, restored if the server refuses.
    setBlockers((prev) => upsertById(prev, { ...b, status: 'RESOLVED' }));
    try {
      const resolved = await api.resolveBlocker(b.id);
      setBlockers((prev) => upsertById(prev, resolved));
    } catch (err) {
      setBlockers((prev) => upsertById(prev, b));
      setError(err.message);
    }
  };

  return (
    <div className="app-card-subtle p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <OctagonAlert className="h-4 w-4 text-kyra-700 dark:text-sky-400" />
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-zinc-200">
            Blockers ({open.length} open)
          </h4>
        </div>
        {canReport && !isFormOpen && (
          <button
            type="button"
            onClick={() => setIsFormOpen(true)}
            className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-kyra-700 dark:text-cyan-300 glass-hover"
          >
            <Plus className="h-3 w-3" />
            Report blocker
          </button>
        )}
      </div>

      {isFormOpen && (
        <form onSubmit={submit} className="mb-3 space-y-2">
          <div className="flex gap-2">
            <input
              autoFocus
              required
              minLength={3}
              maxLength={200}
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="What is stopping this task?"
              aria-label="Blocker summary"
              className="app-input flex-1 py-1.5 text-xs"
            />
            <select
              value={form.severity}
              onChange={(e) => setForm((f) => ({ ...f, severity: e.target.value }))}
              aria-label="Severity"
              className="glass-control rounded-xl px-2 text-[11px] font-semibold"
            >
              {SEVERITIES.map((s) => (
                <option key={s} value={s}>
                  {s[0] + s.slice(1).toLowerCase()}
                </option>
              ))}
            </select>
          </div>
          <textarea
            rows={2}
            maxLength={5000}
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            placeholder="Details: what you tried, who could unblock it (optional)"
            aria-label="Blocker details"
            className="app-input resize-none text-xs"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setIsFormOpen(false)} className="app-btn-secondary rounded-xl px-3 py-1.5 text-xs">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="app-btn-primary rounded-xl px-3 py-1.5 text-xs">
              {busy ? 'Reporting…' : 'Report and notify admins'}
            </button>
          </div>
        </form>
      )}

      {error && <p role="alert" className="mb-2 text-[11px] app-alert">{error}</p>}

      {list.length === 0 && !isFormOpen ? (
        <p className="text-[11px] text-slate-600 dark:text-zinc-400">Nothing is blocking this task.</p>
      ) : (
        <ul className="space-y-1.5">
          {list.map((b) => (
            <li key={b.id} className={`flex items-start justify-between gap-2 rounded-xl px-2.5 py-2 text-xs glass-subpanel ${b.status === 'RESOLVED' ? 'opacity-70' : ''}`}>
              <div className="min-w-0">
                <p className={`font-semibold text-slate-900 dark:text-zinc-100 ${b.status === 'RESOLVED' ? 'line-through' : ''}`}>{b.title}</p>
                {b.description && <p className="mt-0.5 text-[11px] text-slate-700 dark:text-zinc-300">{b.description}</p>}
                <p className="mt-0.5 text-[10px] text-slate-600 dark:text-zinc-400">
                  {b.severity[0] + b.severity.slice(1).toLowerCase()} · {b.reportedBy?.name}
                  {b.status === 'RESOLVED' && b.resolvedBy ? ` · resolved by ${b.resolvedBy.name}` : ''}
                </p>
              </div>
              {b.status !== 'RESOLVED' && mayResolve(b) && (
                <button
                  type="button"
                  onClick={() => resolve(b)}
                  className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-kyra-700 dark:text-cyan-300 glass-hover"
                >
                  <CheckCircle2 className="h-3 w-3" />
                  Resolve
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
