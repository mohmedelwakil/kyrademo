import React, { lazy, Suspense, useMemo, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ListTodo,
  Plus,
  Play,
  CheckCircle2,
  Sparkles,
  Trophy,
  Trash2,
  Scale,
  CalendarRange,
  BookOpen,
  Bug,
  ClipboardList,
  Zap,
  FileText,
  X
} from 'lucide-react';
import { useProject, upsertById } from '../../context/ProjectContext';
import { api } from '../../api';
import { useProjectPermissions } from '../../features/auth/permissions';
import { AdminOnlyHint } from '../../features/auth/Can';

const RebalanceModal = lazy(() => import('./RebalanceModal'));

const TYPE_META = {
  STORY: { Icon: BookOpen, label: 'Story' },
  BUG: { Icon: Bug, label: 'Bug' },
  TASK: { Icon: ClipboardList, label: 'Task' },
  FEATURE: { Icon: Sparkles, label: 'Feature' },
  EPIC: { Icon: Zap, label: 'Epic' },
  DOCS: { Icon: FileText, label: 'Docs' }
};

const points = (list) => list.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : null);

function TaskRow({ task, onOpen, action }) {
  const meta = TYPE_META[task.type] || TYPE_META.TASK;
  return (
    <div
      onClick={() => onOpen(task)}
      className="glass-card-surface group flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl p-3 text-xs cursor-pointer"
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className="glass-badge inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold" title={meta.label}>
          <meta.Icon className="h-2.5 w-2.5" />
          <span className="hidden sm:inline font-mono">{meta.label}</span>
        </span>
        <span className="shrink-0 font-mono text-[11px] font-bold text-slate-700 dark:text-zinc-300">{task.key}</span>
        <span className={`truncate font-medium ${task.status === 'DONE' ? 'line-through text-slate-600 dark:text-zinc-400' : 'text-slate-900 dark:text-zinc-100'}`}>
          {task.title}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-2 text-[11px]" onClick={(e) => e.stopPropagation()}>
        <span className="glass-subpanel rounded-md px-2 py-0.5 text-[10px] font-semibold">{task.status.replace('_', ' ')}</span>
        <span className="glass-subpanel rounded px-1.5 py-0.5 font-mono font-semibold text-slate-700 dark:text-zinc-300">{task.storyPoints || 0}p</span>
        {task.assignee && (
          <img src={task.assignee.avatar} alt={task.assignee.name} title={task.assignee.name} className="h-6 w-6 rounded-full object-cover ring-1 ring-white/80 dark:ring-white/20" />
        )}
        {action}
      </div>
    </div>
  );
}

export default function BacklogView() {
  const { tasks, sprints, activeProject, setSelectedTask, setIsCreateTaskModalOpen, setIsAiGeneratorOpen, setTasks, setSprints } = useProject();
  const { can } = useProjectPermissions();
  const canManage = can('sprint:manage');
  const canCreateTask = can('task:create');
  const canRebalance = can('task:assign');

  const [quickTitle, setQuickTitle] = useState('');
  const [quickType, setQuickType] = useState('STORY');
  const [newSprint, setNewSprint] = useState(null); // { name, goal } while the form is open
  const [completing, setCompleting] = useState(null); // { sprintId, carryOverTo }
  const [isRebalanceOpen, setIsRebalanceOpen] = useState(false);
  const [error, setError] = useState('');

  const openSprints = useMemo(
    () =>
      sprints
        .filter((s) => s.status !== 'COMPLETED')
        .sort((a, b) => (a.status === 'ACTIVE' ? -1 : b.status === 'ACTIVE' ? 1 : a.order - b.order)),
    [sprints]
  );
  const completedSprints = sprints.filter((s) => s.status === 'COMPLETED').sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt));
  const plannedSprints = openSprints.filter((s) => s.status === 'PLANNED');
  const hasActive = openSprints.some((s) => s.status === 'ACTIVE');
  const tasksIn = (sprintId) => tasks.filter((t) => t.sprintId === sprintId);
  const backlog = tasks.filter((t) => !t.sprintId && t.status !== 'DONE');

  const run = async (fn) => {
    setError('');
    try {
      return await fn();
    } catch (err) {
      setError(err.message);
      return null;
    }
  };

  // Optimistic: the row moves at once and moves back if the server refuses.
  const moveTask = (task, sprintId) =>
    run(async () => {
      setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, sprintId } : t)));
      try {
        await api.updateTask(task.id, { sprintId });
      } catch (err) {
        setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, sprintId: task.sprintId } : t)));
        throw err;
      }
    });

  const handleCreateSprint = async (e) => {
    e.preventDefault();
    const created = await run(() => api.createSprint({ projectId: activeProject.id, name: newSprint.name.trim(), goal: newSprint.goal.trim() || undefined }));
    if (created) {
      setSprints((prev) => upsertById(prev, created));
      setNewSprint(null);
    }
  };

  const handleStart = async (sprint) => {
    const started = await run(() => api.startSprint(sprint.id));
    if (started) setSprints((prev) => upsertById(prev, started));
  };

  const handleDelete = async (sprint) => {
    if (!window.confirm(`Delete "${sprint.name}"? Its ${tasksIn(sprint.id).length} task(s) go back to the backlog.`)) return;
    const res = await run(() => api.deleteSprint(sprint.id));
    if (res) {
      setSprints((prev) => prev.filter((s) => s.id !== sprint.id));
      setTasks((prev) => prev.map((t) => (t.sprintId === sprint.id ? { ...t, sprintId: null } : t)));
    }
  };

  const handleComplete = async () => {
    const { sprintId, carryOverTo } = completing;
    const res = await run(() => api.completeSprint(sprintId, carryOverTo || null));
    if (!res) return;
    setSprints((prev) => upsertById(prev, res.sprint));
    setTasks((prev) => prev.map((t) => (t.sprintId === sprintId && t.status !== 'DONE' ? { ...t, sprintId: res.carryOverTo } : t)));
    setCompleting(null);
    confetti({ disableForReducedMotion: true, particleCount: 80, spread: 100, origin: { y: 0.6 }, colors: ['#1c4c8e', '#2e78d2', '#4e9af0', '#84bbf6', '#bae6fd'] });
  };

  const handleQuickAdd = async (e) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    const created = await run(() =>
      api.createTask({ projectId: activeProject.id, title: quickTitle.trim(), type: quickType, status: 'TODO', storyPoints: 3, priority: 'MEDIUM' })
    );
    if (created) {
      setTasks((prev) => upsertById(prev, created));
      setQuickTitle('');
    }
  };

  const sprintPicker = (task) =>
    canManage && openSprints.length > 0 ? (
      <select
        value=""
        onChange={(e) => e.target.value && moveTask(task, e.target.value)}
        aria-label={`Add ${task.key} to a sprint`}
        className="glass-control rounded-lg px-2 py-1 text-[10px] font-semibold"
      >
        <option value="">Add to sprint…</option>
        {openSprints.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
    ) : null;

  return (
    <div className="flex h-full flex-col p-4 sm:p-6 space-y-5 overflow-y-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
            <ListTodo className="h-5 w-5 text-kyra-700 dark:text-sky-400" />
            <span>Sprint Planning & Backlog</span>
          </h2>
          <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">Plan sprints, pull work from the backlog, and keep the load even.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canRebalance && (
            <button onClick={() => setIsRebalanceOpen(true)} className="glass-control flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold">
              <Scale className="h-3.5 w-3.5 text-kyra-600 dark:text-sky-400" />
              <span>Rebalance workload</span>
            </button>
          )}
          <button onClick={() => setIsAiGeneratorOpen(true)} className="glass-control flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold">
            <Sparkles className="h-3.5 w-3.5 text-kyra-600 dark:text-sky-400" />
            <span>AI Plan Feature</span>
          </button>
          {canManage && !newSprint && (
            <button onClick={() => setNewSprint({ name: `Sprint ${sprints.length + 1}`, goal: '' })} className="app-btn-secondary rounded-xl px-3.5 py-2 text-xs">
              <CalendarRange className="h-3.5 w-3.5" />
              <span>New Sprint</span>
            </button>
          )}
          {canCreateTask && (
            <button onClick={() => setIsCreateTaskModalOpen(true)} className="app-btn-primary rounded-xl px-3.5 py-2 text-xs">
              <Plus className="h-3.5 w-3.5" />
              <span>New Issue</span>
            </button>
          )}
        </div>
      </div>

      {error && <p role="alert" className="text-xs app-alert">{error}</p>}
      {!canManage && <AdminOnlyHint label="Sprint planning: admins only" />}

      {newSprint && (
        <form onSubmit={handleCreateSprint} className="glass-column flex flex-wrap items-center gap-2 rounded-2xl p-4">
          <input
            autoFocus
            required
            maxLength={80}
            value={newSprint.name}
            onChange={(e) => setNewSprint((s) => ({ ...s, name: e.target.value }))}
            aria-label="Sprint name"
            className="app-input w-40 py-2 text-xs"
          />
          <input
            maxLength={500}
            value={newSprint.goal}
            onChange={(e) => setNewSprint((s) => ({ ...s, goal: e.target.value }))}
            placeholder="Sprint goal (optional)"
            aria-label="Sprint goal"
            className="app-input min-w-[200px] flex-1 py-2 text-xs"
          />
          <button type="submit" className="app-btn-primary rounded-xl px-4 py-2 text-xs">Create sprint</button>
          <button type="button" onClick={() => setNewSprint(null)} className="app-btn-secondary rounded-xl px-3 py-2 text-xs">Cancel</button>
        </form>
      )}

      {openSprints.length === 0 && !newSprint && (
        <div className="glass-subpanel rounded-2xl border-dashed p-6 text-center text-xs text-slate-600 dark:text-zinc-400">
          No sprints planned yet.{canManage ? ' Create one with "New Sprint", then add work from the backlog.' : ''}
        </div>
      )}

      {openSprints.map((sprint) => {
        const list = tasksIn(sprint.id);
        const done = list.filter((t) => t.status === 'DONE');
        const pct = list.length ? Math.round((points(done) / Math.max(1, points(list))) * 100) : 0;
        const isActive = sprint.status === 'ACTIVE';
        const dates = [fmtDate(sprint.startDate), fmtDate(sprint.endDate)].filter(Boolean).join(' – ');
        return (
          <section key={sprint.id} className={`glass-column rounded-2xl p-4 sm:p-5 ${isActive ? 'ring-1 ring-cyan-400/40' : ''}`} aria-label={sprint.name}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b glass-divider pb-3">
              <div className="flex items-center gap-3">
                <span className="glass-badge flex h-8 w-8 items-center justify-center rounded-xl">
                  {isActive ? <Play className="h-4 w-4 fill-current" /> : <CalendarRange className="h-4 w-4" />}
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">{sprint.name}</h3>
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${isActive ? 'glass-active' : 'glass-subpanel'}`}>
                      {isActive ? 'Active' : 'Planned'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-zinc-400">
                    {[sprint.goal, dates].filter(Boolean).join(' · ') || 'No goal set'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="glass-control rounded-full px-2.5 py-1 font-mono text-[11px]">{list.length} issues</span>
                <span className="glass-badge rounded-full px-2.5 py-1 font-mono text-[11px] font-bold">
                  {isActive ? `${points(done)}/${points(list)} pts · ${pct}%` : `${points(list)} pts`}
                </span>
                {canManage && isActive && (
                  <button onClick={() => setCompleting({ sprintId: sprint.id, carryOverTo: plannedSprints[0]?.id || '' })} className="app-btn-primary rounded-xl px-3.5 py-1.5 text-xs">
                    <Trophy className="h-3.5 w-3.5" />
                    <span>Complete sprint</span>
                  </button>
                )}
                {canManage && !isActive && (
                  <>
                    <button
                      onClick={() => handleStart(sprint)}
                      disabled={hasActive}
                      title={hasActive ? 'Complete the active sprint first' : undefined}
                      className="app-btn-primary rounded-xl px-3.5 py-1.5 text-xs disabled:opacity-50"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>Start sprint</span>
                    </button>
                    <button onClick={() => handleDelete(sprint)} className="rounded-lg p-1.5 text-slate-600 dark:text-zinc-400 glass-hover" aria-label={`Delete ${sprint.name}`}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {completing?.sprintId === sprint.id && (
              <div className="glass-subpanel mb-4 flex flex-wrap items-center gap-2 rounded-xl p-3 text-xs">
                <span className="text-slate-800 dark:text-zinc-200">
                  {list.length - done.length} unfinished issue(s) move to
                </span>
                <select
                  value={completing.carryOverTo}
                  onChange={(e) => setCompleting((c) => ({ ...c, carryOverTo: e.target.value }))}
                  aria-label="Where unfinished work goes"
                  className="glass-control rounded-lg px-2 py-1 text-xs font-semibold"
                >
                  {plannedSprints.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                  <option value="">the backlog</option>
                </select>
                <button onClick={handleComplete} className="app-btn-primary rounded-xl px-3 py-1.5 text-xs">Complete</button>
                <button onClick={() => setCompleting(null)} className="app-btn-secondary rounded-xl px-3 py-1.5 text-xs">Cancel</button>
              </div>
            )}

            {list.length === 0 ? (
              <p className="glass-subpanel rounded-xl border-dashed p-6 text-center text-xs text-slate-600 dark:text-zinc-400">
                No issues yet. {canManage ? 'Use "Add to sprint" on backlog items below.' : ''}
              </p>
            ) : (
              <div className="space-y-2">
                {list.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    onOpen={setSelectedTask}
                    action={
                      canManage && task.status !== 'DONE' ? (
                        <button onClick={() => moveTask(task, null)} className="rounded-lg p-1 text-slate-600 dark:text-zinc-400 glass-hover" aria-label={`Move ${task.key} back to the backlog`} title="Back to backlog">
                          <X className="h-3.5 w-3.5" />
                        </button>
                      ) : null
                    }
                  />
                ))}
              </div>
            )}
          </section>
        );
      })}

      {/* Backlog */}
      <section className="glass-column rounded-2xl p-4 sm:p-5" aria-label="Backlog">
        <div className="mb-4 flex items-center justify-between border-b glass-divider pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">Backlog</h3>
            <p className="text-[11px] text-slate-600 dark:text-zinc-400">Open work not yet planned into a sprint</p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="glass-control rounded-full px-2.5 py-1 font-mono text-[11px]">{backlog.length} items</span>
            <span className="glass-control rounded-full px-2.5 py-1 font-mono text-[11px]">{points(backlog)} pts</span>
          </div>
        </div>

        {canCreateTask && (
          <form onSubmit={handleQuickAdd} className="mb-4 flex flex-wrap items-center gap-2">
            <select value={quickType} onChange={(e) => setQuickType(e.target.value)} aria-label="Issue type" className="glass-control rounded-xl px-2.5 py-2 text-xs font-medium">
              {Object.entries(TYPE_META).map(([value, m]) => (
                <option key={value} value={value}>{m.label}</option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Quick add an issue to the backlog"
              aria-label="New issue title"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              className="app-input min-w-[200px] flex-1 py-2 text-xs"
            />
            <button type="submit" className="app-btn-secondary rounded-xl px-4 py-2 text-xs">Add</button>
          </form>
        )}

        <div className="space-y-2">
          {backlog.length === 0 ? (
            <p className="text-center text-xs text-slate-600 dark:text-zinc-400">The backlog is empty.</p>
          ) : (
            backlog.map((task) => <TaskRow key={task.id} task={task} onOpen={setSelectedTask} action={sprintPicker(task)} />)
          )}
        </div>
      </section>

      {completedSprints.length > 0 && (
        <section className="glass-column rounded-2xl p-4 sm:p-5" aria-label="Completed sprints">
          <div className="mb-3 flex items-center gap-2 border-b glass-divider pb-3">
            <CheckCircle2 className="h-4 w-4 text-sky-700 dark:text-sky-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">Completed sprints</h3>
          </div>
          <ul className="space-y-1.5">
            {completedSprints.map((s) => {
              const shipped = tasksIn(s.id);
              return (
                <li key={s.id} className="glass-subpanel flex items-center justify-between rounded-xl px-3 py-2 text-xs">
                  <span className="font-semibold text-slate-900 dark:text-zinc-100">{s.name}</span>
                  <span className="font-mono text-[11px] text-slate-700 dark:text-zinc-300">
                    {shipped.length} shipped · {points(shipped)} pts · {fmtDate(s.completedAt)}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {isRebalanceOpen && (
        <Suspense fallback={null}>
          <RebalanceModal projectId={activeProject.id} onClose={() => setIsRebalanceOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}
