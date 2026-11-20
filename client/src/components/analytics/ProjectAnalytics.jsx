import React from 'react';
import {
  BarChart3,
  TrendingUp,
  CheckCircle2,
  GitCommit,
  Users,
  Layers
} from 'lucide-react';
import TiltCard from '../common/TiltCard';
import { useProject } from '../../context/ProjectContext';

export default function ProjectAnalytics() {
  const { tasks, commits, users, activeProject } = useProject();

  const totalTasks = tasks.length;
  const doneTasks = tasks.filter((t) => t.status === 'DONE').length;
  const inProgressTasks = tasks.filter((t) => t.status === 'IN_PROGRESS').length;
  const reviewTasks = tasks.filter((t) => t.status === 'REVIEW').length;
  const todoTasks = tasks.filter((t) => t.status === 'TODO').length;

  const totalPoints = tasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
  const donePoints = tasks
    .filter((t) => t.status === 'DONE')
    .reduce((sum, t) => sum + (t.storyPoints || 0), 0);

  const progressPercent = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

  const memberWorkload = users.map((u) => {
    const userTasks = tasks.filter((t) => t.assigneeId === u.id);
    const userDone = userTasks.filter((t) => t.status === 'DONE').length;
    const userPoints = userTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
    return {
      user: u,
      taskCount: userTasks.length,
      doneCount: userDone,
      points: userPoints
    };
  });

  return (
    <div className="flex h-full flex-col p-4 sm:p-6 space-y-6 overflow-y-auto">
      <div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-kyra-700 dark:text-sky-400" />
          <span>Project Velocity & Deliverables Analytics</span>
        </h2>
        <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
          Real-time metrics for sprint progress, team workload, and software commits for {activeProject?.title}.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <TiltCard maxTilt={6} className="glass-card-surface rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-zinc-400 font-medium mb-2">
            <span>Sprint Completion</span>
            <CheckCircle2 className="h-4 w-4 text-kyra-600 dark:text-sky-400" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-zinc-100">{progressPercent}%</span>
            <span className="text-xs text-kyra-700 dark:text-sky-300 font-semibold">
              {doneTasks}/{totalTasks} closed
            </span>
          </div>
          <div className="glass-track mt-3 h-1.5 w-full rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-kyra-700 to-sky-400 transition-all duration-500"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </TiltCard>

        <TiltCard maxTilt={6} className="glass-card-surface rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-zinc-400 font-medium mb-2">
            <span>Sprint Velocity</span>
            <TrendingUp className="h-4 w-4 text-kyra-700 dark:text-sky-400" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-zinc-100">{donePoints}</span>
            <span className="text-xs text-slate-600 dark:text-zinc-400">/ {totalPoints} story points</span>
          </div>
          <p className="text-[11px] text-kyra-700 dark:text-sky-300 mt-2 font-semibold">
            {totalPoints - donePoints} pts remaining in backlog
          </p>
        </TiltCard>

        <TiltCard maxTilt={6} className="glass-card-surface rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-zinc-400 font-medium mb-2">
            <span>Repository Commits</span>
            <GitCommit className="h-4 w-4 text-sky-600 dark:text-sky-400" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-zinc-100">{commits.length}</span>
            <span className="text-xs text-slate-600 dark:text-zinc-400">commits recorded</span>
          </div>
          <p className="text-[11px] text-sky-800 dark:text-sky-300 mt-2 font-semibold">
            Directly linked to task deliverables
          </p>
        </TiltCard>

        <TiltCard maxTilt={6} className="glass-card-surface rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-zinc-400 font-medium mb-2">
            <span>Active Contributors</span>
            <Users className="h-4 w-4 text-slate-800 dark:text-sky-400" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-zinc-100">{users.length}</span>
            <span className="text-xs text-slate-600 dark:text-zinc-400">team members</span>
          </div>
          <p className="text-[11px] text-slate-700 dark:text-zinc-300 mt-2 font-semibold">
            100% team participation
          </p>
        </TiltCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 glass-column rounded-2xl p-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-zinc-200 mb-4 flex items-center gap-2">
            <Layers className="h-4 w-4 text-kyra-700 dark:text-sky-400" />
            <span>Task Distribution by Workflow State</span>
          </h3>

          <div className="space-y-3.5 text-xs">
            {[
              { label: 'Done / Shipped', count: doneTasks, bar: 'bg-kyra-700 dark:bg-sky-500' },
              { label: 'In Progress', count: inProgressTasks, bar: 'bg-kyra-500 dark:bg-sky-400' },
              { label: 'Review & QA', count: reviewTasks, bar: 'bg-sky-400 dark:bg-sky-300' },
              { label: 'To Do (Backlog)', count: todoTasks, bar: 'bg-slate-500 dark:bg-zinc-500' },
            ].map((row) => (
              <div key={row.label}>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-800 dark:text-zinc-200 font-semibold">{row.label}</span>
                  <span className="font-mono text-slate-700 dark:text-zinc-300 font-semibold">
                    {row.count} tasks ({totalTasks > 0 ? Math.round((row.count / totalTasks) * 100) : 0}%)
                  </span>
                </div>
                <div className="glass-track h-2 w-full rounded-full overflow-hidden">
                  <div
                    className={`h-full ${row.bar} rounded-full transition-all duration-500`}
                    style={{ width: `${totalTasks > 0 ? (row.count / totalTasks) * 100 : 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 glass-column rounded-2xl p-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-zinc-200 mb-4 flex items-center gap-2">
            <Users className="h-4 w-4 text-kyra-700 dark:text-sky-400" />
            <span>Team Member Contribution & Workload</span>
          </h3>

          <div className="space-y-3">
            {memberWorkload.map((m) => (
              <div
                key={m.user.id}
                className="glass-card-surface flex items-center justify-between rounded-xl p-3 text-xs"
              >
                <div className="flex items-center gap-3">
                  <img
                    src={m.user.avatar}
                    alt={m.user.name}
                    className="h-8 w-8 rounded-full object-cover ring-1 ring-white/80 dark:ring-white/15"
                  />
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-zinc-100">{m.user.name}</p>
                    <p className="text-[10px] text-slate-600 dark:text-zinc-400">{m.user.role}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 text-right">
                  <div>
                    <span className="font-mono text-xs font-bold text-kyra-800 dark:text-sky-300">
                      {m.points} pts
                    </span>
                    <p className="text-[10px] text-slate-600 dark:text-zinc-400">
                      {m.doneCount} of {m.taskCount} tasks done
                    </p>
                  </div>

                  <div className="glass-track w-16 h-2 rounded-full overflow-hidden hidden sm:block">
                    <div
                      className="h-full bg-kyra-600 dark:bg-sky-400 rounded-full"
                      style={{
                        width: `${m.taskCount > 0 ? (m.doneCount / m.taskCount) * 100 : 0}%`
                      }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
