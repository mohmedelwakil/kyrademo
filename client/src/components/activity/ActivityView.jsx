import React, { useState, useEffect } from 'react';
import {
  Activity,
  GitCommit,
  CheckCircle2,
  MessageSquare,
  TrendingUp,
  Clock
} from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { api } from '../../api';

export default function ActivityView() {
  const { activeProject } = useProject();
  const [activityData, setActivityData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (activeProject?.id) {
      loadActivity(activeProject.id);
    }
  }, [activeProject?.id]);

  const loadActivity = async (projectId) => {
    try {
      setLoading(true);
      const data = await api.getActivity(projectId);
      setActivityData(data);
    } catch (err) {
      console.error('Failed to load project activity:', err);
    } finally {
      setLoading(false);
    }
  };

  const dailyStats = activityData?.dailyStats || [];
  const recentEvents = activityData?.recentEvents || [];
  const maxActivity = Math.max(1, ...dailyStats.map((d) => d.totalActivity || 0));

  return (
    <div className="flex h-full flex-col p-4 sm:p-6 space-y-6 overflow-y-auto">
      <div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
          <Activity className="h-5 w-5 text-kyra-700 dark:text-sky-400" />
          <span>Project Activity & Velocity Trends</span>
        </h2>
        <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
          Graphical charts tracking team code commits, deliverable closures, and development momentum.
        </p>
      </div>

      <div className="glass-column rounded-3xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b glass-divider pb-3 mb-6">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-kyra-700 dark:text-sky-400" />
            <h3 className="font-bold text-sm text-slate-900 dark:text-zinc-100">7-Day Development Velocity Graph</h3>
          </div>

          <div className="flex items-center gap-4 text-xs">
            <span className="flex items-center gap-1.5 text-slate-700 dark:text-zinc-300 font-medium">
              <span className="h-3 w-3 rounded bg-sky-400 border border-white/60 dark:border-white/20"></span>
              <span>Code Commits</span>
            </span>
            <span className="flex items-center gap-1.5 text-slate-700 dark:text-zinc-300 font-medium">
              <span className="h-3 w-3 rounded bg-kyra-700 dark:bg-sky-600 border border-white/60 dark:border-white/20"></span>
              <span>Closed Tasks</span>
            </span>
          </div>
        </div>

        <div className="h-56 w-full flex items-end justify-between gap-3 pt-6 pb-2 px-2">
          {dailyStats.map((day, idx) => {
            const commitHeight = (day.commits / maxActivity) * 160;
            const taskHeight = (day.completedTasks / maxActivity) * 160;

            return (
              <div key={idx} className="flex-1 flex flex-col items-center gap-2 group h-full justify-end">
                <span className="text-[10px] font-mono text-slate-600 dark:text-zinc-400 font-semibold opacity-0 group-hover:opacity-100 transition-opacity">
                  {day.totalActivity} items
                </span>

                <div className="glass-subpanel w-full max-w-[48px] rounded-t-xl overflow-hidden flex flex-col justify-end p-0.5 transition-all group-hover:ring-2 group-hover:ring-kyra-400/50">
                  {day.commits > 0 && (
                    <div
                      className="w-full bg-sky-400 rounded-t-lg transition-all duration-500"
                      style={{ height: `${Math.max(12, commitHeight)}px` }}
                      title={`${day.commits} commits on ${day.label}`}
                    />
                  )}
                  {day.completedTasks > 0 && (
                    <div
                      className="w-full bg-kyra-700 dark:bg-sky-600 rounded-t-sm transition-all duration-500"
                      style={{ height: `${Math.max(12, taskHeight)}px` }}
                      title={`${day.completedTasks} completed tasks on ${day.label}`}
                    />
                  )}
                  {day.totalActivity === 0 && (
                    <div className="w-full h-1 bg-slate-300/60 dark:bg-white/10 rounded" />
                  )}
                </div>

                <span className="text-[10px] font-mono text-slate-600 dark:text-zinc-400 font-medium text-center truncate">
                  {day.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="glass-column rounded-3xl p-6">
        <h3 className="font-bold text-sm text-slate-900 dark:text-zinc-100 mb-4 flex items-center gap-2">
          <Clock className="h-4 w-4 text-kyra-700 dark:text-sky-400" />
          <span>Recent Audit & Delivery Stream</span>
        </h3>

        <div className="space-y-2.5 max-h-96 overflow-y-auto pr-2">
          {loading ? (
            <p className="text-xs text-slate-600 dark:text-zinc-400 text-center py-6">Loading stream...</p>
          ) : recentEvents.length === 0 ? (
            <p className="text-xs text-slate-600 dark:text-zinc-400 text-center py-6">No recent events recorded yet.</p>
          ) : (
            recentEvents.map((evt) => {
              const isCommit = evt.type === 'COMMIT';
              const isTask = evt.type === 'TASK';
              return (
                <div
                  key={evt.id}
                  className="glass-card-surface flex items-start justify-between rounded-xl p-3 text-xs"
                >
                  <div className="flex items-start gap-3">
                    <div className="glass-badge rounded-lg p-1.5 shrink-0 mt-0.5">
                      {isCommit ? (
                        <GitCommit className="h-4 w-4" />
                      ) : isTask ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : (
                        <MessageSquare className="h-4 w-4" />
                      )}
                    </div>

                    <div>
                      <p className="font-semibold text-slate-900 dark:text-zinc-100">{evt.title}</p>
                      <p className="text-[11px] text-slate-600 dark:text-zinc-400 line-clamp-1 mt-0.5">
                        {evt.description}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0 text-[10px] text-slate-600 dark:text-zinc-400 font-mono ml-4">
                    <span>{new Date(evt.timestamp).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
