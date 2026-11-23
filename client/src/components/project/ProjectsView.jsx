import React, { useState, useEffect } from 'react';
import {
  FolderKanban,
  Plus,
  Calendar,
  Clock,
  CheckCircle2,
  Trash2,
  Edit3,
  ExternalLink,
  AlertTriangle,
  X,
  Save
} from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { api } from '../../api';

export default function ProjectsView() {
  const {
    projects,
    setProjects,
    activeProject,
    setActiveProject,
    setActiveTab,
    setIsNewProjectModalOpen,
  } = useProject();

  const [loading, setLoading] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [deleteCandidate, setDeleteCandidate] = useState(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editStartDate, setEditStartDate] = useState('');
  const [editEndDate, setEditEndDate] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const fetchAllProjects = async () => {
    try {
      setLoading(true);
      const data = await api.getProjects();
      setProjects(data);
    } catch (err) {
      console.error('Failed to fetch projects:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllProjects();
  }, []);

  const openEditModal = (p) => {
    setEditingProject(p);
    setEditTitle(p.title || '');
    setEditCategory(p.category || 'Software Engineering');
    setEditDesc(p.description || '');
    setEditStartDate(p.startDate ? new Date(p.startDate).toISOString().split('T')[0] : '');
    setEditEndDate(p.endDate ? new Date(p.endDate).toISOString().split('T')[0] : '');
    setErrorMsg('');
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingProject) return;
    try {
      setIsSaving(true);
      setErrorMsg('');

      const updated = await api.updateProject(editingProject.id, {
        title: editTitle.trim(),
        category: editCategory.trim(),
        description: editDesc.trim(),
        startDate: editStartDate ? new Date(editStartDate).toISOString() : null,
        endDate: editEndDate ? new Date(editEndDate).toISOString() : null
      });

      setProjects((prev) => prev.map((p) => (p.id === updated.id ? { ...p, ...updated } : p)));
      if (activeProject?.id === updated.id) {
        setActiveProject((prev) => ({ ...prev, ...updated }));
      }

      setEditingProject(null);
      setStatusMsg(`Project "${updated.title}" updated successfully!`);
      setTimeout(() => setStatusMsg(''), 3500);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to update project');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteProject = async () => {
    if (!deleteCandidate) return;
    try {
      await api.deleteProject(deleteCandidate.id);
      const remaining = projects.filter((p) => p.id !== deleteCandidate.id);
      setProjects(remaining);

      if (activeProject?.id === deleteCandidate.id) {
        if (remaining.length > 0) {
          setActiveProject(remaining[0]);
        } else {
          setActiveProject(null);
        }
      }

      setDeleteCandidate(null);
      setStatusMsg(`Project "${deleteCandidate.title}" was permanently deleted.`);
      setTimeout(() => setStatusMsg(''), 3500);
    } catch (err) {
      console.error('Delete project failed:', err);
      setErrorMsg(err.message || 'Failed to delete project');
    }
  };

  return (
    <div className="flex h-full flex-col p-4 sm:p-6 space-y-6 overflow-y-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
            <FolderKanban className="h-5 w-5 text-kyra-700 dark:text-sky-400" />
            <span>Projects Management</span>
          </h2>
          <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
            Manage your project portfolio, schedule timelines, milestones, and deliverables.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {statusMsg && (
            <div className="glass-active flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold">
              <CheckCircle2 className="h-3.5 w-3.5 text-kyra-700 dark:text-sky-400" />
              <span>{statusMsg}</span>
            </div>
          )}

          <button
            onClick={() => setIsNewProjectModalOpen(true)}
            className="app-btn-primary rounded-xl px-4 py-2 text-xs"
          >
            <Plus className="h-4 w-4" />
            <span>New Project</span>
          </button>
        </div>
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="glass-card-surface rounded-2xl p-4">
          <p className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400 uppercase tracking-wider">
            Total Projects
          </p>
          <p className="text-2xl font-black text-slate-900 dark:text-zinc-100 mt-1">
            {projects.length}
          </p>
        </div>

        <div className="glass-card-surface rounded-2xl p-4">
          <p className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400 uppercase tracking-wider">
            Active Workspace
          </p>
          <p className="text-sm font-bold text-kyra-800 dark:text-sky-300 truncate mt-2">
            {activeProject ? activeProject.title : 'None Selected'}
          </p>
        </div>

        <div className="glass-card-surface rounded-2xl p-4">
          <p className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400 uppercase tracking-wider">
            Total Tasks Tracked
          </p>
          <p className="text-2xl font-black text-slate-900 dark:text-zinc-100 mt-1">
            {projects.reduce((acc, p) => acc + (p._count?.tasks || 0), 0)}
          </p>
        </div>

        <div className="glass-card-surface rounded-2xl p-4">
          <p className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400 uppercase tracking-wider">
            Linked Commits
          </p>
          <p className="text-2xl font-black text-kyra-700 dark:text-sky-400 mt-1">
            {projects.reduce((acc, p) => acc + (p._count?.commits || 0), 0)}
          </p>
        </div>
      </div>

      {/* Projects Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {loading && projects.length === 0 ? (
          <div className="col-span-full text-center text-xs text-slate-600 dark:text-zinc-400 py-8">Loading projects...</div>
        ) : (
          projects.map((p) => {
            const isActive = activeProject?.id === p.id;
            const totalTasks = p._count?.tasks || 0;
            const doneTasks = p.doneTasks || 0;
            const progress = p.progress !== undefined ? p.progress : (totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0);

            const start = p.startDate ? new Date(p.startDate) : null;
            const end = p.endDate ? new Date(p.endDate) : null;
            const now = new Date();
            const daysLeft = end ? Math.ceil((end - now) / (1000 * 60 * 60 * 24)) : null;

            return (
              <div
                key={p.id}
                className={`rounded-2xl p-5 flex flex-col justify-between transition-all duration-200 ${
                  isActive
                    ? 'glass-card-surface ring-2 ring-kyra-500/45 dark:ring-sky-400/35'
                    : 'glass-card-surface'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <div className="flex items-center gap-2">
                      <span className="glass-badge font-mono text-xs font-bold px-2 py-0.5 rounded-lg">
                        {p.key}
                      </span>
                      <span className="text-[11px] text-slate-600 dark:text-zinc-400 truncate max-w-[130px]">
                        {p.category}
                      </span>
                    </div>

                    {isActive ? (
                      <span className="glass-active flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold">
                        <span className="h-1.5 w-1.5 rounded-full bg-sky-500 animate-pulse" />
                        Active Workspace
                      </span>
                    ) : (
                      <button
                        onClick={() => {
                          setActiveProject(p);
                          setActiveTab('kanban');
                        }}
                        className="text-[11px] text-kyra-700 dark:text-sky-400 hover:underline font-bold"
                      >
                        Open
                      </button>
                    )}
                  </div>

                  <h3 className="text-base font-bold text-slate-900 dark:text-zinc-100 mb-1.5">
                    {p.title}
                  </h3>

                  <p className="text-xs text-slate-600 dark:text-zinc-400 line-clamp-2 leading-relaxed mb-4">
                    {p.description || 'No description provided.'}
                  </p>

                  <div className="app-card-subtle p-2.5 mb-4 text-xs space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="flex items-center gap-1.5 text-slate-600 dark:text-zinc-400 font-medium">
                        <Calendar className="h-3.5 w-3.5 text-kyra-700 dark:text-sky-400" />
                        Timeline:
                      </span>
                      {end ? (
                        daysLeft !== null && (
                          <span
                            className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded border ${
                              daysLeft < 0
                                ? 'bg-kyra-900/12 text-kyra-950 border-kyra-800/25 dark:bg-sky-500/15 dark:text-sky-200 dark:border-sky-400/30'
                                : daysLeft <= 3
                                ? 'bg-sky-400/25 text-sky-950 border-sky-400/40 dark:bg-sky-500/20 dark:text-sky-200 dark:border-sky-400/35'
                                : 'glass-badge'
                            }`}
                          >
                            {daysLeft < 0 ? `Overdue (${Math.abs(daysLeft)}d)` : `${daysLeft} days remaining`}
                          </span>
                        )
                      ) : (
                        <span className="text-slate-500 dark:text-zinc-500 text-[10px]">No end date set</span>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-800 dark:text-zinc-200">
                      <span>{start ? start.toLocaleDateString() : 'Start: TBD'}</span>
                      <span>→</span>
                      <span className="font-semibold">{end ? end.toLocaleDateString() : 'Deadline: Open'}</span>
                    </div>
                  </div>

                  <div className="space-y-1.5 mb-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                        Deliverable Progress ({doneTasks}/{totalTasks} tasks)
                      </span>
                      <span className="font-bold text-xs text-slate-900 dark:text-zinc-100 font-mono">
                        {progress}%
                      </span>
                    </div>
                    <div className="glass-track w-full h-2 rounded-full overflow-hidden">
                      <div
                        className="bg-gradient-to-r from-kyra-700 to-sky-400 h-full rounded-full transition-all duration-300"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t glass-divider text-xs">
                  {(p.myRole === 'OWNER' || p.myRole === 'ADMIN') ? (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => openEditModal(p)}
                      className="glass-control flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold"
                    >
                      <Edit3 className="h-3.5 w-3.5 text-kyra-700 dark:text-sky-400" />
                      <span>Edit Project</span>
                    </button>

                    <button
                      onClick={() => setDeleteCandidate(p)}
                      className="flex items-center gap-1 p-1.5 rounded-xl text-slate-500 dark:text-zinc-400 glass-hover hover:text-slate-900 dark:hover:text-white transition-colors"
                      title="Delete project"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  ) : (
                    <span className="glass-subpanel rounded-lg px-2 py-1 text-[10px] font-semibold text-slate-600 dark:text-zinc-400">
                      {p.myRole === 'VIEWER' ? 'Viewer' : 'Developer'} access
                    </span>
                  )}

                  {!isActive && (
                    <button
                      onClick={() => {
                        setActiveProject(p);
                        setActiveTab('kanban');
                      }}
                      className="flex items-center gap-1 font-bold text-kyra-700 dark:text-sky-400 hover:underline text-xs"
                    >
                      <span>Switch to Project</span>
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Edit Project Modal */}
      {editingProject && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingProject(null);
          }}
          className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/45 backdrop-blur-md animate-fade-in"
        >
          <div className="glass-modal relative w-full max-w-lg rounded-3xl overflow-hidden p-6 space-y-4 animate-spring-modal">
            <div className="flex items-center justify-between pb-3 border-b glass-divider">
              <div className="flex items-center gap-2">
                <Edit3 className="h-4 w-4 text-kyra-700 dark:text-sky-400" />
                <h3 className="font-bold text-sm text-slate-900 dark:text-zinc-100">
                  Edit Project: [{editingProject.key}]
                </h3>
              </div>
              <button
                onClick={() => setEditingProject(null)}
                className="text-slate-600 dark:text-zinc-400 glass-hover hover:text-slate-900 dark:hover:text-white p-1.5 rounded-xl transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-kyra-800/25 dark:border-sky-400/30 bg-kyra-900/10 dark:bg-sky-500/15 p-3 text-xs text-kyra-950 dark:text-sky-200 font-medium">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
              <div>
                <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">
                  Project Title
                </label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="app-input text-xs py-2"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">
                  Category
                </label>
                <input
                  type="text"
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  placeholder="e.g. Capstone Project, Mobile App, Web Platform"
                  className="app-input text-xs py-2"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-800 dark:text-zinc-200 mb-1 flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-kyra-700 dark:text-sky-400" />
                    <span>Start Date</span>
                  </label>
                  <input
                    type="date"
                    value={editStartDate}
                    onChange={(e) => setEditStartDate(e.target.value)}
                    className="app-input text-xs py-2 font-mono"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-800 dark:text-zinc-200 mb-1 flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-kyra-700 dark:text-sky-400" />
                    <span>Target Deadline</span>
                  </label>
                  <input
                    type="date"
                    value={editEndDate}
                    onChange={(e) => setEditEndDate(e.target.value)}
                    className="app-input text-xs py-2 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">
                  Description & Scope
                </label>
                <textarea
                  rows={3}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="app-input text-xs py-2 resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingProject(null)}
                  className="app-btn-secondary px-4 py-2 rounded-xl text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="app-btn-primary px-5 py-2 rounded-xl text-xs"
                >
                  <Save className="h-4 w-4" />
                  <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {deleteCandidate && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeleteCandidate(null);
          }}
          className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/45 backdrop-blur-md animate-fade-in"
        >
          <div className="glass-modal w-full max-w-md rounded-3xl p-6 space-y-4 animate-spring-modal">
            <div className="flex items-center gap-3 text-slate-900 dark:text-zinc-100">
              <div className="glass-badge h-10 w-10 rounded-xl flex items-center justify-center">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-bold text-base">Delete Project</h3>
                <p className="text-xs text-slate-600 dark:text-zinc-400">This action cannot be undone.</p>
              </div>
            </div>

            <p className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed">
              Are you sure you want to permanently delete <strong>"{deleteCandidate.title}"</strong> ({deleteCandidate.key})?
              All associated Kanban tasks, comments, and repository files will be removed.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteCandidate(null)}
                className="app-btn-secondary px-4 py-2 rounded-xl text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteProject}
                className="app-btn-primary px-5 py-2 rounded-xl text-xs"
              >
                Yes, Delete Project
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
