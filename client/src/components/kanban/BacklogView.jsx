import React, { useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ListTodo,
  Plus,
  Play,
  CheckCircle2,
  Sparkles,
  GitCommit,
  ArrowUpRight,
  Trophy,
  Rocket,
  BookOpen,
  Bug,
  ClipboardList,
  Zap,
  FileText
} from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { api } from '../../api';
import { useProjectPermissions } from '../../features/auth/permissions';
import { AdminOnlyHint } from '../../features/auth/Can';

export default function BacklogView() {
  const {
    tasks,
    activeProject,
    setSelectedTask,
    setIsCreateTaskModalOpen,
    setIsAiGeneratorOpen,
    refreshProjectData
  } = useProject();
  const { can } = useProjectPermissions();
  const canManageSprint = can('sprint:manage');
  const canCreateTask = can('task:create');

  const [quickTitle, setQuickTitle] = useState('');
  const [quickType, setQuickType] = useState('STORY');
  const [isCompletingSprint, setIsCompletingSprint] = useState(false);

  const typeMeta = {
    STORY:   { Icon: BookOpen,      label: 'Story',   bg: 'bg-sky-200/50 text-sky-950 border-sky-300/60 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-400/25' },
    BUG:     { Icon: Bug,           label: 'Bug',     bg: 'bg-kyra-900/12 text-kyra-950 border-kyra-800/25 dark:bg-sky-500/20 dark:text-sky-200 dark:border-sky-400/30' },
    TASK:    { Icon: ClipboardList, label: 'Task',    bg: 'bg-sky-100/65 text-slate-800 border-sky-200/75 dark:bg-white/[0.07] dark:text-zinc-300 dark:border-white/15' },
    FEATURE: { Icon: Sparkles,      label: 'Feature', bg: 'bg-kyra-100/80 text-kyra-900 border-kyra-200/80 dark:bg-sky-400/15 dark:text-sky-300 dark:border-sky-400/25' },
    EPIC:    { Icon: Zap,           label: 'Epic',    bg: 'bg-sky-200/65 text-sky-950 border-sky-300/60 dark:bg-sky-500/20 dark:text-sky-200 dark:border-sky-400/30' },
    DOCS:    { Icon: FileText,      label: 'Docs',    bg: 'bg-sky-100/55 text-slate-700 border-sky-200/70 dark:bg-white/[0.06] dark:text-zinc-400 dark:border-white/10' }
  };

  const activeSprintTasks = tasks.filter((t) => t.status === 'IN_PROGRESS' || t.status === 'REVIEW');
  const todoTasks = tasks.filter((t) => t.status === 'TODO');
  const doneTasks = tasks.filter((t) => t.status === 'DONE');

  const totalSprintPoints = activeSprintTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
  const totalBacklogPoints = todoTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
  const totalCompletedPoints = doneTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);

  const handleQuickAdd = async (e) => {
    e.preventDefault();
    if (!quickTitle.trim() || !activeProject) return;
    try {
      await api.createTask({
        projectId: activeProject.id,
        title: quickTitle.trim(),
        type: quickType,
        status: 'TODO',
        storyPoints: 3,
        priority: 'MEDIUM'
      });
      setQuickTitle('');
      refreshProjectData();
    } catch (err) {
      console.error('Failed to quick add task:', err);
    }
  };

  const handleMoveToSprint = async (taskId) => {
    try {
      await api.updateTaskStatus(taskId, 'IN_PROGRESS');
      refreshProjectData();
    } catch (err) {
      console.error('Failed to move task to sprint:', err);
    }
  };

  const handleStartSprintWithTopBacklog = async () => {
    if (todoTasks.length === 0) return;
    try {
      const itemsToMove = todoTasks.slice(0, 3);
      for (const t of itemsToMove) {
        await api.updateTaskStatus(t.id, 'IN_PROGRESS');
      }
      refreshProjectData();
    } catch (err) {
      console.error('Failed to start sprint:', err);
    }
  };

  const handleCompleteSprint = async () => {
    if (activeSprintTasks.length === 0) return;
    const confirm = window.confirm(`Complete active sprint and graduate all ${activeSprintTasks.length} active deliverables to DONE?`);
    if (!confirm) return;

    try {
      setIsCompletingSprint(true);
      for (const t of activeSprintTasks) {
        await api.updateTaskStatus(t.id, 'DONE');
      }

      confetti({
        disableForReducedMotion: true,
        particleCount: 80,
        spread: 100,
        origin: { y: 0.6 },
        colors: ['#1c4c8e', '#2e78d2', '#4e9af0', '#84bbf6', '#bae6fd']
      });

      refreshProjectData();
    } catch (err) {
      console.error('Failed to complete sprint:', err);
    } finally {
      setIsCompletingSprint(false);
    }
  };

  return (
    <div className="flex h-full flex-col p-4 sm:p-6 space-y-5 overflow-y-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
            <ListTodo className="h-5 w-5 text-kyra-700 dark:text-sky-400" />
            <span>Sprint Planning & Backlog</span>
          </h2>
          <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
            Organize deliverables, prioritize story points, and control sprint lifecycles.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsAiGeneratorOpen(true)}
            className="glass-control flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
          >
            <Sparkles className="h-3.5 w-3.5 text-kyra-600 dark:text-sky-400" />
            <span>AI Plan Feature</span>
          </button>
          {canCreateTask && (
          <button
            onClick={() => setIsCreateTaskModalOpen(true)}
            className="app-btn-primary rounded-xl px-3.5 py-2 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Issue</span>
          </button>
          )}
        </div>
      </div>

      {/* Section 1: Active Sprint */}
      <div className="glass-column rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b glass-divider pb-3 mb-4">
          <div className="flex items-center gap-3">
            <span className="glass-badge flex h-8 w-8 items-center justify-center rounded-xl font-bold text-xs">
              <Play className="h-4 w-4 fill-current" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">Sprint 1: Core Deliverables</h3>
                <span className="glass-badge rounded-full px-2.5 py-0.5 text-[10px] font-bold">
                  ACTIVE
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-zinc-400">Target milestone • 2-week iteration</p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="glass-control rounded-full px-2.5 py-1 font-mono text-[11px]">
              {activeSprintTasks.length} issues
            </span>
            <span className="glass-badge rounded-full px-2.5 py-1 font-mono font-bold text-[11px]">
              {totalSprintPoints} pts
            </span>

            {!canManageSprint && <AdminOnlyHint label="Sprint control: admins only" />}

            {canManageSprint && activeSprintTasks.length > 0 && (
              <button
                onClick={handleCompleteSprint}
                disabled={isCompletingSprint}
                className="app-btn-primary rounded-xl px-3.5 py-1.5 text-xs"
                title="Complete this sprint and mark active issues done"
              >
                <Trophy className="h-3.5 w-3.5" />
                <span>{isCompletingSprint ? 'Completing...' : 'Complete Sprint'}</span>
              </button>
            )}

            {canManageSprint && activeSprintTasks.length === 0 && todoTasks.length > 0 && (
              <button
                onClick={handleStartSprintWithTopBacklog}
                className="app-btn-primary rounded-xl px-3.5 py-1.5 text-xs"
                title="Pull top backlog items into active sprint"
              >
                <Rocket className="h-3.5 w-3.5" />
                <span>Start Sprint (Top 3)</span>
              </button>
            )}
          </div>
        </div>

        {activeSprintTasks.length === 0 ? (
          <div className="glass-subpanel p-8 text-center text-xs text-slate-600 dark:text-zinc-400 border-dashed rounded-xl space-y-2">
            <p className="font-semibold text-slate-800 dark:text-zinc-200">No active issues in this sprint.</p>
            <p>Select "Start Sprint" on backlog items below to kick off development!</p>
          </div>
        ) : (
          <div className="space-y-2">
            {activeSprintTasks.map((task) => {
              const currentType = typeMeta[task.type] || typeMeta.TASK;
              const TypeIcon = currentType.Icon;
              return (
                <div
                  key={task.id}
                  onClick={() => setSelectedTask(task)}
                  className="glass-card-surface group flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl p-3 text-xs cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold border ${currentType.bg}`}
                      title={currentType.label}
                    >
                      <TypeIcon className="h-2.5 w-2.5" />
                      <span className="hidden sm:inline font-mono">{currentType.label}</span>
                    </span>
                    <span className="font-mono text-[11px] font-bold text-kyra-800 dark:text-sky-300">
                      {task.key}
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-zinc-100 group-hover:text-kyra-700 dark:group-hover:text-sky-300 transition-colors">
                      {task.title}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 text-[11px]">
                    <span className="glass-badge rounded-md px-2 py-0.5 font-semibold text-[10px]">
                      {task.status.replace('_', ' ')}
                    </span>
                    <span className="glass-subpanel rounded px-1.5 py-0.5 font-mono text-slate-700 dark:text-zinc-300 font-semibold">
                      {task.storyPoints || 3}p
                    </span>
                    {task.assignee && (
                      <img
                        src={task.assignee.avatar}
                        alt={task.assignee.name}
                        title={task.assignee.name}
                        className="h-6 w-6 rounded-full object-cover ring-1 ring-white/80 dark:ring-white/20"
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Section 2: Product Backlog */}
      <div className="glass-column rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between border-b glass-divider pb-3 mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">Product Backlog Queue</h3>
            <p className="text-[11px] text-slate-600 dark:text-zinc-400">Upcoming stories, bugs, and deliverables</p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="glass-control rounded-full px-2.5 py-1 font-mono text-[11px]">
              {todoTasks.length} items
            </span>
            <span className="glass-control rounded-full px-2.5 py-1 font-mono text-[11px]">
              {totalBacklogPoints} pts
            </span>
          </div>
        </div>

        {canCreateTask && (
        <form onSubmit={handleQuickAdd} className="flex flex-wrap items-center gap-2 mb-4">
          <select
            value={quickType}
            onChange={(e) => setQuickType(e.target.value)}
            className="glass-control rounded-xl px-2.5 py-2 text-xs focus:outline-none font-medium"
          >
            <option value="STORY">Story</option>
            <option value="BUG">Bug</option>
            <option value="TASK">Task</option>
            <option value="FEATURE">Feature</option>
            <option value="EPIC">Epic</option>
            <option value="DOCS">Docs</option>
          </select>

          <input
            type="text"
            placeholder="+ Quick add issue to backlog (press Enter)..."
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            className="app-input flex-1 min-w-[200px] py-2 text-xs"
          />
          <button
            type="submit"
            className="app-btn-secondary px-4 py-2 text-xs rounded-xl"
          >
            Add
          </button>
        </form>
        )}

        <div className="space-y-2">
          {todoTasks.map((task) => {
            const currentType = typeMeta[task.type] || typeMeta.TASK;
            const TypeIcon = currentType.Icon;
            return (
              <div
                key={task.id}
                onClick={() => setSelectedTask(task)}
                className="glass-card-surface group flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl p-3 text-xs cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold border ${currentType.bg}`}
                    title={currentType.label}
                  >
                    <TypeIcon className="h-2.5 w-2.5" />
                    <span className="hidden sm:inline font-mono">{currentType.label}</span>
                  </span>
                  <span className="font-mono text-[11px] font-bold text-slate-600 dark:text-zinc-400">
                    {task.key}
                  </span>
                  <span className="font-medium text-slate-900 dark:text-zinc-100 group-hover:text-kyra-700 dark:group-hover:text-sky-300 transition-colors">
                    {task.title}
                  </span>
                </div>

                <div className="flex items-center gap-2 text-[11px]">
                  <span className="glass-subpanel rounded px-1.5 py-0.5 font-mono text-slate-700 dark:text-zinc-300">
                    {task.storyPoints || 3}p
                  </span>
                  {canManageSprint && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleMoveToSprint(task.id);
                    }}
                    className="glass-badge flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-bold hover:opacity-85 transition-all active:scale-95"
                  >
                    <span>Start Sprint</span>
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Section 3: Completed Deliverables */}
      <div className="glass-column rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between border-b glass-divider pb-3 mb-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-sky-700 dark:text-sky-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
              Completed Deliverables ({doneTasks.length})
            </h3>
          </div>
          <span className="text-xs font-mono text-kyra-800 dark:text-sky-300 font-bold">
            {totalCompletedPoints} pts finished
          </span>
        </div>

        <div className="space-y-1.5">
          {doneTasks.map((task) => {
            const currentType = typeMeta[task.type] || typeMeta.TASK;
            const TypeIcon = currentType.Icon;
            return (
              <div
                key={task.id}
                onClick={() => setSelectedTask(task)}
                className="glass-card-surface flex items-center justify-between rounded-xl p-2.5 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9px] font-semibold border ${currentType.bg}`}>
                    <TypeIcon className="h-2.5 w-2.5" />
                  </span>
                  <span className="font-mono text-[10px] font-bold text-kyra-700 dark:text-sky-400">{task.key}</span>
                  <span className="line-through text-slate-600 dark:text-zinc-400">{task.title}</span>
                </div>
                {task.commits && task.commits.length > 0 && (
                  <span className="flex items-center gap-1 font-mono text-[10px] text-kyra-800 dark:text-sky-300 font-semibold">
                    <GitCommit className="h-3 w-3" />
                    {task.commits[0].hash}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
