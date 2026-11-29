import React from 'react';
import { SPRING } from '../../lib/motion';
import { motion } from 'framer-motion';
import {
  Kanban,
  ListTodo,
  Code2,
  MessageSquare,
  BarChart3,
  Calendar,
  Activity,
  GitBranch,
  Sparkles,
  Zap,
  Users,
  FolderKanban,
  FolderGit2,
  Settings,
} from 'lucide-react';
import { useWorkspace, useBoard, useProjectUI, useProjectActions } from '../../context/ProjectContext';

/* ─────────────────────────────────────────────────────────────────────────────
   kyraAI Sidebar — 3-Theme Frosted Glass Left Navigation Panel
   ───────────────────────────────────────────────────────────────────────────── */

const NAV_GROUPS = [
  {
    label: 'Planning',
    items: [
      { id: 'projects', label: 'All Projects',      icon: FolderKanban },
      { id: 'kanban',   label: 'Kanban Board',      icon: Kanban },
      { id: 'backlog',  label: 'Backlog & Sprints', icon: ListTodo },
      { id: 'timeline', label: 'Gantt Timeline',    icon: Calendar },
    ],
  },
  {
    label: 'Code',
    items: [
      { id: 'repositories', label: 'Repositories',     icon: FolderGit2 },
      { id: 'repo',         label: 'Repository',       icon: Code2 },
      { id: 'commits',      label: 'The Control Tree', icon: GitBranch },
    ],
  },
  {
    label: 'Team',
    items: [
      { id: 'members', label: 'Members',   icon: Users },
      { id: 'chat',    label: 'Team Chat', icon: MessageSquare },
    ],
  },
  {
    label: 'Activity & System',
    items: [
      { id: 'activity',  label: 'Activity',  icon: Activity },
      { id: 'analytics', label: 'Analytics', icon: BarChart3 },
      { id: 'settings',  label: 'Settings',  icon: Settings },
    ],
  },
];

export default function Sidebar({ isMobileOpen, onCloseMobile }) {
  const { activeProject, projects, projectMembers, repositories } = useWorkspace();
  const { tasks, commits, sprints } = useBoard();
  // Progress of the active sprint when there is one, else of the whole project.
  const activeSprint = sprints.find((s) => s.status === 'ACTIVE');
  const scoped = activeSprint ? tasks.filter((t) => t.sprintId === activeSprint.id) : tasks;
  const { activeTab } = useProjectUI();
  const { setActiveTab, setSelectedRepositoryId, setIsAiGeneratorOpen } = useProjectActions();

  const doneCount       = scoped.filter((t) => t.status === 'DONE').length;
  const progressPercent = scoped.length > 0 ? Math.round((doneCount / scoped.length) * 100) : 0;

  const badges = {
    projects:     projects?.length,
    repositories: repositories?.length,
    kanban:       tasks.length,
    commits:      commits.length,
    members:      projectMembers?.length,
  };

  const handleSelect = (tabId) => {
    if (tabId === 'repositories') {
      setSelectedRepositoryId(null);
    }
    setActiveTab(tabId);
    onCloseMobile?.();
  };

  return (
    <>
      {isMobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm lg:hidden animate-fade-in"
        />
      )}

      <aside
        className={`glass-shell fixed bottom-0 top-16 z-40 flex w-60 flex-col rounded-2xl
          transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]
          lg:static lg:translate-x-0 ${isMobileOpen ? 'translate-x-0 left-4 bottom-4' : '-translate-x-full'}`}
      >

        {/* ── Project Info ─────────────────────────────────────────────────── */}
        <div className="px-4 py-4 border-b glass-divider">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-600 dark:text-zinc-400">
              Project
            </span>
            <span className="flex items-center gap-1 text-[10px] text-kyra-700 dark:text-sky-400 font-mono font-semibold">
              <GitBranch className="h-3 w-3" />
              main
            </span>
          </div>
          <h2 className="font-display font-bold text-sm text-slate-900 dark:text-zinc-100 truncate" title={activeProject?.title}>
            {activeProject?.title || 'No project selected'}
          </h2>
          <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5 truncate">
            {activeProject?.category || 'Software Project'}
          </p>

          {/* Sprint progress bar */}
          <div className="mt-3">
            <div className="flex items-center justify-between text-[11px] mb-1.5">
              <span className="text-slate-600 dark:text-zinc-400 font-medium truncate">{activeSprint ? activeSprint.name : 'Project'}</span>
              <span className="font-bold text-slate-800 dark:text-zinc-200 font-mono">{progressPercent}%</span>
            </div>
            <div className="glass-track h-1.5 w-full rounded-full overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-kyra-600 to-sky-400 transition-all duration-500"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] text-slate-600 dark:text-zinc-400 mt-1.5 font-medium">
              <span>{doneCount}/{scoped.length} done</span>
              <span>{commits.length} commits</span>
            </div>
          </div>
        </div>

        {/* ── Navigation ───────────────────────────────────────────────────── */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <p className="px-2 mb-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-600 dark:text-zinc-400">
                {group.label}
              </p>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon     = item.icon;
                  const isActive = activeTab === item.id;
                  const badge    = badges[item.id];

                  return (
                    <button
                      key={item.id}
                      onClick={() => handleSelect(item.id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`relative flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium transition-all duration-200 active:scale-[0.98] ${
                        isActive
                          ? 'font-semibold text-[var(--active-text)] border border-transparent'
                          : 'text-slate-700 dark:text-zinc-300 glass-hover hover:text-slate-900 dark:hover:text-white hover:translate-x-0.5 border border-transparent'
                      }`}
                    >
                      {/* One shared highlight that glides between items instead of blinking. */}
                      {isActive && (
                        <motion.span
                          layoutId="sidebar-active"
                          className="glass-active absolute inset-0 rounded-xl"
                          transition={SPRING}
                          aria-hidden="true"
                        />
                      )}
                      <div className="relative flex items-center gap-2.5">
                        <div className={`rounded-lg p-1.5 transition-all duration-200 ${
                          isActive
                            ? 'bg-ice-navy dark:bg-sky-700 text-white shadow-sm'
                            : 'glass-subpanel text-slate-600 dark:text-zinc-400'
                        }`}>
                          <Icon className="h-3.5 w-3.5" />
                        </div>
                        <span>{item.label}</span>
                      </div>

                      {badge !== undefined && badge > 0 && (
                        <span className={`relative rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          isActive
                            ? 'glass-badge font-bold'
                            : 'glass-subpanel text-slate-600 dark:text-zinc-400'
                        }`}>
                          {badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* ── AI Quick Launch ───────────────────────────────────────────────── */}
        <div className="p-3 border-t glass-divider">
          <div className="glass-subpanel rounded-xl p-3">
            <div className="flex items-center gap-2 mb-1.5">
              <div className="glass-badge flex h-6 w-6 items-center justify-center rounded-lg">
                <Sparkles className="h-3.5 w-3.5" />
              </div>
              <span className="text-xs font-bold text-slate-900 dark:text-zinc-100">kyraAI</span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-zinc-400 mb-2.5 leading-relaxed">
              Describe a feature and let AI break it into tasks instantly.
            </p>
            <button
              onClick={() => { setIsAiGeneratorOpen(true); onCloseMobile?.(); }}
              className="app-btn-primary w-full py-2 text-xs rounded-lg"
            >
              <Zap className="h-3.5 w-3.5" />
              Generate Tasks
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 border-t glass-divider flex items-center justify-between text-[11px] text-slate-600 dark:text-zinc-400">
          <span className="font-display font-bold text-slate-800 dark:text-zinc-200">kyraAI</span>
          <span className="flex items-center gap-1.5 text-kyra-700 dark:text-sky-400 font-semibold">
            <span className="h-1.5 w-1.5 rounded-full bg-sky-500 animate-pulse" />
            Live
          </span>
        </div>
      </aside>
    </>
  );
}
