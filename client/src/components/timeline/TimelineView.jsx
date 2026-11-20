import React, { useState, useEffect } from 'react';
import { Calendar } from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { api } from '../../api';

export default function TimelineView() {
  const { activeProject, setSelectedTask } = useProject();
  const [timelineTasks, setTimelineTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (activeProject?.id) {
      loadTimeline(activeProject.id);
    }
  }, [activeProject?.id]);

  const loadTimeline = async (projectId) => {
    try {
      setLoading(true);
      const data = await api.getTimeline(projectId);
      setTimelineTasks(data);
    } catch (err) {
      console.error('Failed to load timeline:', err);
    } finally {
      setLoading(false);
    }
  };

  const now = new Date();
  const baseStart = new Date(now.getTime() - 7 * 86400000);
  const baseEnd = new Date(now.getTime() + 14 * 86400000);
  const totalDuration = baseEnd.getTime() - baseStart.getTime();

  const dayMarkers = [];
  for (let i = 0; i < 21; i++) {
    const d = new Date(baseStart.getTime() + i * 86400000);
    dayMarkers.push({
      date: d,
      label: d.toLocaleDateString('en-US', { weekday: 'narrow', month: 'numeric', day: 'numeric' }),
      isToday: d.toDateString() === now.toDateString()
    });
  }

  const filteredTasks = timelineTasks.filter((t) => {
    if (filterStatus !== 'ALL' && t.status !== filterStatus) return false;
    if (searchQuery && !t.title.toLowerCase().includes(searchQuery.toLowerCase()) && !t.key.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  });

  const getStatusColor = (status) => {
    switch (status) {
      case 'DONE':
        return 'from-ice-navy to-kyra-800 dark:from-sky-700 dark:to-sky-600 border-white/40 dark:border-sky-400/40 text-white';
      case 'IN_PROGRESS':
        return 'from-kyra-600 to-sky-500 border-white/50 dark:border-sky-400/40 text-white';
      case 'REVIEW':
        return 'from-sky-300/90 to-kyra-300/90 dark:from-sky-500/35 dark:to-kyra-500/35 border-white/70 dark:border-sky-400/30 text-slate-900 dark:text-sky-100';
      default:
        return 'from-sky-100/90 to-kyra-100/90 dark:from-white/10 dark:to-white/5 border-white/80 dark:border-white/15 text-slate-900 dark:text-zinc-200';
    }
  };

  return (
    <div className="flex h-full flex-col p-4 sm:p-6 space-y-5 overflow-hidden">
      <div className="glass-column flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 rounded-2xl">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
            <Calendar className="h-5 w-5 text-kyra-700 dark:text-sky-400" />
            <span>Project Roadmap & Sprint Timeline (Gantt)</span>
          </h2>
          <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">
            Deliverable schedule for {activeProject?.title} plotted across active sprint cycles.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="glass-control rounded-xl px-3 py-1.5 text-xs focus:outline-none"
          >
            <option value="ALL">All Statuses</option>
            <option value="TODO">To Do</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="REVIEW">Review & QA</option>
            <option value="DONE">Done</option>
          </select>

          <input
            type="text"
            placeholder="Search timeline..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="app-input py-1.5 text-xs w-36 sm:w-48"
          />
        </div>
      </div>

      <div className="flex-1 glass-column rounded-3xl flex flex-col overflow-hidden">
        <div className="glass-column-header flex">
          <div className="w-56 sm:w-72 shrink-0 p-3 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-zinc-400 border-r glass-divider">
            Task Deliverable
          </div>

          <div className="flex-1 overflow-x-auto flex">
            {dayMarkers.map((m, idx) => (
              <div
                key={idx}
                className={`flex-1 min-w-[42px] py-2.5 text-center text-[10px] font-mono border-r glass-divider ${
                  m.isToday
                    ? 'glass-active font-bold'
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                <div>{m.label}</div>
                {m.isToday && <span className="text-[9px] text-kyra-800 dark:text-sky-300 font-bold">Today</span>}
              </div>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y glass-divider">
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-600 dark:text-zinc-400">Loading timeline data...</div>
          ) : filteredTasks.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-600 dark:text-zinc-400">No tasks match timeline criteria.</div>
          ) : (
            filteredTasks.map((t) => {
              const taskStart = new Date(t.startDate).getTime();
              const taskDue = new Date(t.dueDate).getTime();

              const leftPercent = Math.max(0, Math.min(100, ((taskStart - baseStart.getTime()) / totalDuration) * 100));
              const rightPercent = Math.max(0, Math.min(100, ((taskDue - baseStart.getTime()) / totalDuration) * 100));
              const widthPercent = Math.max(8, rightPercent - leftPercent);

              return (
                <div
                  key={t.id}
                  onClick={() => setSelectedTask(t)}
                  className="flex items-center glass-hover transition-colors cursor-pointer group"
                >
                  <div className="w-56 sm:w-72 shrink-0 p-3 border-r glass-divider flex items-center justify-between gap-2">
                    <div className="truncate">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[10px] font-bold text-kyra-800 dark:text-sky-300">
                          {t.key}
                        </span>
                        <span className="glass-badge rounded px-1 py-0.2 text-[9px] font-mono">
                          {t.storyPoints}p
                        </span>
                      </div>
                      <p className="text-xs text-slate-900 dark:text-zinc-100 truncate font-semibold group-hover:text-kyra-700 dark:group-hover:text-sky-300 transition-colors">
                        {t.title}
                      </p>
                    </div>

                    {t.assignee && (
                      <img
                        src={t.assignee.avatar}
                        alt={t.assignee.name}
                        title={t.assignee.name}
                        className="h-6 w-6 rounded-full object-cover ring-1 ring-white/80 dark:ring-white/20 shrink-0"
                      />
                    )}
                  </div>

                  <div className="flex-1 relative h-14 overflow-hidden flex items-center px-2">
                    <div className="absolute inset-0 flex pointer-events-none">
                      {dayMarkers.map((_, idx) => (
                        <div key={idx} className="flex-1 min-w-[42px] border-r glass-divider opacity-50 h-full" />
                      ))}
                    </div>

                    <div
                      className={`relative z-10 flex items-center justify-between rounded-xl border bg-gradient-to-r ${getStatusColor(
                        t.status
                      )} px-3 py-1.5 shadow-glass-sm backdrop-blur-md transition-all duration-200 hover:scale-[1.02] overflow-hidden`}
                      style={{
                        left: `${leftPercent}%`,
                        width: `${widthPercent}%`,
                        minWidth: '120px'
                      }}
                    >
                      <span className="text-[11px] font-bold truncate shrink-0">
                        {t.status.replace('_', ' ')}
                      </span>

                      <span className="text-[10px] font-mono opacity-85 shrink-0">
                        {t.progress}%
                      </span>

                      <div
                        className="absolute bottom-0 left-0 h-1 bg-white/40"
                        style={{ width: `${t.progress}%` }}
                      />
                    </div>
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
