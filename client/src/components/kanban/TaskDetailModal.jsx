import React, { useState, useEffect } from 'react';
import ModalPresence from '../common/ModalPresence';
import TaskBlockers from './TaskBlockers';
import {
  X,
  CheckSquare,
  Square,
  Plus,
  Trash2,
  GitCommit,
  MessageSquare,
  Send,
  UploadCloud,
  Calendar,
  Lock
} from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { api } from '../../api';
import { useProjectPermissions } from '../../features/auth/permissions';

const STORY_POINT_OPTIONS = [0, 1, 2, 3, 5, 8, 13, 21];

export default function TaskDetailModal() {
  const {
    selectedTask,
    setSelectedTask,
    activeUser,
    projectMembers,
    refreshProjectData,
    openCommitModalWithTask
  } = useProject();
  // Permissions come from the server-issued project role (never the user's job title).
  const perms = useProjectPermissions();
  const canEdit = perms.can('task:edit');
  const canAssign = perms.can('task:assign');
  const canComment = perms.can('task:comment');
  const isLeadOrAdmin = canEdit; // deadline edits are admin-only
  const assignableMembers = (projectMembers || []).filter((m) => m.userId && m.status === 'ACTIVE');

  const [task, setTask] = useState(null);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [newComment, setNewComment] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [descInput, setDescInput] = useState('');
  const [deadlineError, setDeadlineError] = useState('');

  useEffect(() => {
    if (selectedTask?.id) {
      setTask(selectedTask);
      setTitleInput(selectedTask.title || '');
      setDescInput(selectedTask.description || '');
      setDeadlineError('');
      loadTaskDetails(selectedTask.id);
    } else {
      setTask(null);
      setDeadlineError('');
    }
  }, [selectedTask?.id]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setSelectedTask(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [setSelectedTask]);

  const loadTaskDetails = async (id) => {
    try {
      const data = await api.getTask(id);
      setTask(data);
      setTitleInput(data.title || '');
      setDescInput(data.description || '');
    } catch (err) {
      console.error('Failed to load task details:', err);
    }
  };

  if (!selectedTask) return <ModalPresence open={false} />;

  const permTask = task || selectedTask;
  const canProgress = perms.canProgressTask(permTask);
  const canSubtasks = perms.canEditSubtasks(permTask);
  const lockedTitle = 'Only a Project Owner or Admin can change this';

  const handleUpdateField = async (fields) => {
    const taskId = task?.id || selectedTask?.id;
    if (!taskId) return;
    try {
      setDeadlineError('');
      const updated = await api.updateTask(taskId, fields);
      setTask((prev) => ({ ...(prev || {}), ...updated }));
      refreshProjectData();
    } catch (err) {
      console.error('Failed to update task:', err);
      if (err.message && (err.message.includes('Permission') || err.message.includes('deadline') || err.message.includes('Owner') || err.message.includes('Admin'))) {
        setDeadlineError(err.message);
      }
    }
  };

  const handleToggleSubtask = async (subtaskId, completed) => {
    try {
      await api.updateSubtask(subtaskId, { completed: !completed });
      setTask((prev) => ({
        ...prev,
        subtasks: prev.subtasks.map((st) =>
          st.id === subtaskId ? { ...st, completed: !completed } : st
        )
      }));
      refreshProjectData();
    } catch (err) {
      console.error('Failed to toggle subtask:', err);
    }
  };

  const handleAddSubtask = async (e) => {
    e.preventDefault();
    if (!newSubtaskTitle.trim()) return;
    try {
      const created = await api.addSubtask(task.id, newSubtaskTitle.trim());
      setTask((prev) => ({
        ...prev,
        subtasks: [...(prev.subtasks || []), created]
      }));
      setNewSubtaskTitle('');
      refreshProjectData();
    } catch (err) {
      console.error('Failed to add subtask:', err);
    }
  };

  const handleDeleteSubtask = async (subtaskId) => {
    try {
      await api.deleteSubtask(subtaskId);
      setTask((prev) => ({
        ...prev,
        subtasks: prev.subtasks.filter((st) => st.id !== subtaskId)
      }));
      refreshProjectData();
    } catch (err) {
      console.error('Failed to delete subtask:', err);
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!newComment.trim() || !activeUser) return;
    try {
      const comment = await api.addComment(task.id, newComment.trim());
      setTask((prev) => ({
        ...prev,
        comments: [...(prev.comments || []), comment]
      }));
      setNewComment('');
    } catch (err) {
      console.error('Failed to add comment:', err);
    }
  };

  const completedCount = (task?.subtasks || []).filter((s) => s.completed).length;
  const totalSubtasks = (task?.subtasks || []).length;
  const subtaskPercent = totalSubtasks > 0 ? Math.round((completedCount / totalSubtasks) * 100) : 0;

  return (
    <ModalPresence open>
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) setSelectedTask(null);
      }}
      className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-6 bg-black/45 backdrop-blur-md animate-fade-in"
    >
      <div className="glass-modal relative flex max-h-[88vh] sm:max-h-[90vh] w-full max-w-4xl flex-col rounded-3xl overflow-hidden my-auto animate-spring-modal">
        {/* Modal Top Bar */}
        <div className="glass-column-header flex items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="glass-badge rounded-lg px-2.5 py-1 text-xs font-mono font-bold">
              {task?.key || selectedTask.key}
            </span>
            <span className="text-xs font-medium text-slate-600 dark:text-zinc-400">
              {task?.project?.title || 'Project Deliverable'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {task?.status !== 'DONE' && (
              <button
                onClick={() => openCommitModalWithTask(task)}
                className="glass-control flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-kyra-900 dark:text-sky-300"
              >
                <UploadCloud className="h-3.5 w-3.5 text-kyra-700 dark:text-sky-400" />
                <span>Commit & Mark Done</span>
              </button>
            )}

            <button
              onClick={() => setSelectedTask(null)}
              className="rounded-xl p-1.5 text-slate-600 dark:text-zinc-400 glass-hover hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Title & Status Bar */}
          <div className="flex flex-col gap-3.5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div className="flex-1">
                <input
                  type="text"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  readOnly={!canEdit}
                  aria-readonly={!canEdit}
                  title={canEdit ? undefined : lockedTitle}
                  onBlur={() => {
                    if (titleInput.trim() && titleInput !== task?.title) {
                      handleUpdateField({ title: titleInput.trim() });
                    }
                  }}
                  className="w-full bg-transparent text-lg sm:text-xl font-bold text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-kyra-400/30 rounded-xl px-2 py-1 border border-transparent glass-hover transition-all"
                />
              </div>

              {/* Quick Metadata Selectors */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={task?.type || 'STORY'}
                  onChange={(e) => handleUpdateField({ type: e.target.value })}
                  disabled={!canEdit}
                  title={canEdit ? 'Work item type' : lockedTitle}
                  className="glass-control rounded-xl px-3 py-1.5 font-medium focus:outline-none"
                >
                  <option value="STORY">Story</option>
                  <option value="BUG">Bug</option>
                  <option value="TASK">Task</option>
                  <option value="FEATURE">Feature</option>
                  <option value="EPIC">Epic</option>
                  <option value="DOCS">Docs</option>
                </select>

                <select
                  value={task?.status || 'TODO'}
                  onChange={(e) => handleUpdateField({ status: e.target.value })}
                  disabled={!canProgress}
                  title={canProgress ? 'Status' : 'Only the assignee or a project admin can move this task'}
                  className="glass-control rounded-xl px-3 py-1.5 font-semibold focus:outline-none"
                >
                  <option value="TODO">To Do</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="REVIEW">Review & QA</option>
                  <option value="DONE">Done / Shipped</option>
                </select>

                <select
                  value={task?.priority || 'MEDIUM'}
                  onChange={(e) => handleUpdateField({ priority: e.target.value })}
                  disabled={!canEdit}
                  title={canEdit ? 'Priority' : lockedTitle}
                  className="glass-control rounded-xl px-3 py-1.5 font-medium focus:outline-none"
                >
                  <option value="URGENT">Urgent</option>
                  <option value="HIGH">High</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="LOW">Low</option>
                </select>

                <div className="glass-control flex items-center gap-1 rounded-xl px-2.5 py-1">
                  <span className="text-[10px] text-slate-600 dark:text-zinc-400">Pts:</span>
                  <select
                    value={task?.storyPoints ?? 3}
                    onChange={(e) => handleUpdateField({ storyPoints: Number(e.target.value) })}
                    disabled={!canEdit}
                    title={canEdit ? 'Story points (Fibonacci)' : lockedTitle}
                    className="bg-transparent text-center font-bold text-slate-900 dark:text-zinc-100 focus:outline-none"
                  >
                    {STORY_POINT_OPTIONS.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>

                <select
                  value={task?.assigneeId || ''}
                  onChange={(e) => handleUpdateField({ assigneeId: e.target.value || null })}
                  disabled={!canAssign}
                  title={canAssign ? 'Assignee' : 'Only a Project Owner or Admin can assign work'}
                  className="glass-control rounded-xl px-2.5 py-1.5 font-medium focus:outline-none max-w-[140px] truncate"
                >
                  <option value="">Unassigned</option>
                  {task?.assignee && !assignableMembers.some((m) => m.userId === task.assigneeId) && (
                    <option value={task.assigneeId}>{task.assignee.name}</option>
                  )}
                  {assignableMembers.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Task Deadline Row */}
            <div className="app-card-subtle px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-kyra-700 dark:text-sky-400" />
                <div>
                  <span className="text-xs font-bold text-slate-800 dark:text-zinc-200">
                    Task Deadline:
                  </span>
                  {task?.dueDate ? (
                    (() => {
                      let due = null;
                      try {
                        due = new Date(task.dueDate);
                        if (isNaN(due.getTime())) due = null;
                      } catch {
                        due = null;
                      }

                      if (!due) {
                        return <span className="ml-2 text-[11px] text-slate-600 dark:text-zinc-400">No deadline set</span>;
                      }

                      const now = new Date();
                      const diffDays = Math.ceil((due - now) / (1000 * 60 * 60 * 24));
                      const isDone = task.status === 'DONE';

                      if (isDone) {
                        return (
                          <span className="glass-badge ml-2 text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md">
                            Completed on schedule
                          </span>
                        );
                      }
                      if (diffDays < 0) {
                        return (
                          <span className="ml-2 text-[11px] font-mono font-bold text-kyra-950 bg-kyra-900/12 border border-kyra-800/25 dark:bg-sky-500/15 dark:text-sky-200 dark:border-sky-400/30 px-2 py-0.5 rounded-md">
                            Overdue by {Math.abs(diffDays)} day{Math.abs(diffDays) === 1 ? '' : 's'}
                          </span>
                        );
                      }
                      if (diffDays === 0) {
                        return (
                          <span className="ml-2 text-[11px] font-mono font-bold text-sky-950 bg-sky-400/25 border border-sky-400/45 dark:bg-sky-500/20 dark:text-sky-200 dark:border-sky-400/35 px-2 py-0.5 rounded-md">
                            Due Today
                          </span>
                        );
                      }
                      return (
                        <span className="glass-badge ml-2 text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md">
                          Due in {diffDays} day{diffDays === 1 ? '' : 's'}
                        </span>
                      );
                    })()
                  ) : (
                    <span className="ml-2 text-[11px] text-slate-600 dark:text-zinc-400">No deadline set</span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="date"
                  disabled={!isLeadOrAdmin}
                  value={(() => {
                    if (!task?.dueDate) return '';
                    try {
                      const d = new Date(task.dueDate);
                      return isNaN(d.getTime()) ? '' : d.toISOString().split('T')[0];
                    } catch {
                      return '';
                    }
                  })()}
                  onChange={(e) => handleUpdateField({ dueDate: e.target.value ? new Date(e.target.value).toISOString() : null })}
                  className={`rounded-xl border px-2.5 py-1 text-xs font-mono transition-all ${
                    !isLeadOrAdmin
                      ? 'glass-subpanel text-slate-600 dark:text-zinc-400 cursor-not-allowed opacity-75'
                      : 'glass-control focus:outline-none'
                  }`}
                  title={!isLeadOrAdmin ? 'Only the Project Owner or Admin can extend the task deadline' : 'Update or extend task deadline'}
                />

                {!isLeadOrAdmin ? (
                  <div className="flex items-center gap-1 text-[11px] text-slate-700 dark:text-zinc-300 font-semibold">
                    <Lock className="h-3 w-3 text-kyra-700 dark:text-sky-400" />
                    <span>Locked</span>
                  </div>
                ) : (
                  <span className="text-[10px] text-kyra-700 dark:text-sky-400 font-semibold">Owner Access</span>
                )}
              </div>
            </div>

            {!isLeadOrAdmin && (
              <p className="text-[10px] text-slate-600 dark:text-zinc-400 flex items-center gap-1 px-1">
                <Lock className="h-2.5 w-2.5 text-kyra-700 dark:text-sky-400" />
                <span>Developers work within the set time range. Only the Project Owner or Admin can extend this deadline.</span>
              </p>
            )}

            {deadlineError && (
              <p className="text-[11px] text-kyra-950 dark:text-sky-200 bg-kyra-900/10 dark:bg-sky-500/15 border border-kyra-800/25 dark:border-sky-400/30 rounded-lg px-3 py-1.5 font-semibold">
                {deadlineError}
              </p>
            )}
          </div>

          {/* Description Section */}
          <div className="app-card-subtle p-4">
            <h4 className="text-xs font-bold text-slate-800 dark:text-zinc-200 uppercase tracking-wider mb-2">
              Description & Acceptance Criteria
            </h4>
            <textarea
              rows={3}
              value={descInput}
              onChange={(e) => setDescInput(e.target.value)}
              readOnly={!canEdit}
              aria-readonly={!canEdit}
              onBlur={() => {
                if (descInput !== task?.description) {
                  handleUpdateField({ description: descInput });
                }
              }}
              placeholder="Add technical requirements, user stories, or acceptance criteria..."
              className="app-input text-xs resize-none"
            />
          </div>

          {/* Subtasks Checklist */}
          <div className="app-card-subtle p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <CheckSquare className="h-4 w-4 text-kyra-700 dark:text-sky-400" />
                <h4 className="text-xs font-bold text-slate-800 dark:text-zinc-200 uppercase tracking-wider">
                  Subtask Checklist ({completedCount}/{totalSubtasks})
                </h4>
              </div>
              <span className="text-xs font-bold text-kyra-800 dark:text-sky-300 font-mono">{subtaskPercent}%</span>
            </div>

            <div className="glass-track h-1.5 w-full rounded-full mb-3 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-kyra-600 to-sky-400 transition-all duration-300"
                style={{ width: `${subtaskPercent}%` }}
              />
            </div>

            <div className="space-y-1.5">
              {(task?.subtasks || []).map((st) => (
                <div
                  key={st.id}
                  className="group flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs glass-hover transition-colors"
                >
                  <button
                    onClick={() => handleToggleSubtask(st.id, st.completed)}
                    disabled={!canSubtasks}
                    className="flex items-center gap-2 text-left flex-1 disabled:cursor-not-allowed"
                  >
                    {st.completed ? (
                      <CheckSquare className="h-4 w-4 text-kyra-600 dark:text-sky-400 shrink-0" />
                    ) : (
                      <Square className="h-4 w-4 text-slate-600 dark:text-zinc-400 shrink-0" />
                    )}
                    <span className={st.completed ? 'line-through text-slate-600 dark:text-zinc-400' : 'text-slate-900 dark:text-zinc-100 font-medium'}>
                      {st.title}
                    </span>
                  </button>

                  {canSubtasks && (
                  <button
                    onClick={() => handleDeleteSubtask(st.id)}
                    aria-label={`Delete subtask ${st.title}`}
                    className="opacity-0 group-hover:opacity-100 p-1 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white transition-all"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                  )}
                </div>
              ))}
            </div>

            {canSubtasks && (
            <form onSubmit={handleAddSubtask} className="mt-3 flex items-center gap-2">
              <input
                type="text"
                placeholder="Add actionable subtask step..."
                value={newSubtaskTitle}
                onChange={(e) => setNewSubtaskTitle(e.target.value)}
                className="app-input py-1.5 text-xs flex-1"
              />
              <button
                type="submit"
                className="app-btn-secondary px-3.5 py-1.5 text-xs rounded-xl"
              >
                Add
              </button>
            </form>
            )}
          </div>

          {/* Linked Commits Section */}
          <div className="app-card-subtle p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <GitCommit className="h-4 w-4 text-kyra-700 dark:text-sky-400" />
                <h4 className="text-xs font-bold text-slate-900 dark:text-zinc-100 uppercase tracking-wider">
                  Linked Code Commits ({task?.commits?.length || 0})
                </h4>
              </div>
              <button
                onClick={() => openCommitModalWithTask(task)}
                className="text-[11px] text-kyra-700 dark:text-sky-400 hover:underline flex items-center gap-1 font-semibold"
              >
                <Plus className="h-3 w-3" />
                <span>Commit New Code</span>
              </button>
            </div>

            {(task?.commits || []).length === 0 ? (
              <div className="glass-subpanel rounded-xl border-dashed p-3 text-center text-xs text-slate-600 dark:text-zinc-400">
                No code commits linked yet. Upload code or commit changes referencing{' '}
                <code className="text-kyra-800 dark:text-sky-300 font-bold">#{task?.key}</code> to auto-resolve!
              </div>
            ) : (
              <div className="space-y-2">
                {task.commits.map((c) => (
                  <div
                    key={c.id}
                    className="glass-card-surface flex items-center justify-between rounded-xl p-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="glass-badge font-mono font-bold px-2 py-0.5 rounded">
                        {c.hash}
                      </span>
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-zinc-100">{c.message}</p>
                        <p className="text-[10px] text-slate-600 dark:text-zinc-400">
                          {c.author?.name || 'Developer'} • {new Date(c.createdAt).toLocaleString()}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {task && <TaskBlockers task={task} />}

          {/* Activity & Comments Stream */}
          <div className="app-card-subtle p-4">
            <div className="flex items-center gap-2 mb-3">
              <MessageSquare className="h-4 w-4 text-kyra-700 dark:text-sky-400" />
              <h4 className="text-xs font-bold text-slate-800 dark:text-zinc-200 uppercase tracking-wider">
                Team Discussion ({task?.comments?.length || 0})
              </h4>
            </div>

            <div className="space-y-2.5 max-h-56 overflow-y-auto mb-3">
              {(task?.comments || []).length === 0 ? (
                <p className="text-xs text-slate-600 dark:text-zinc-400 italic">No comments yet. Start the discussion!</p>
              ) : (
                task.comments.map((cm) => (
                  <div key={cm.id} className="glass-card-surface rounded-xl p-2.5 text-xs">
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-2">
                        <img
                          src={cm.user?.avatar || 'https://api.dicebear.com/7.x/bottts/svg?seed=u'}
                          alt={cm.user?.name}
                          className="h-5 w-5 rounded-full object-cover ring-1 ring-white/80 dark:ring-white/20"
                        />
                        <span className="font-semibold text-slate-900 dark:text-zinc-100">{cm.user?.name}</span>
                        <span className="text-[10px] text-slate-600 dark:text-zinc-400">{cm.user?.role}</span>
                      </div>
                      <span className="text-[10px] text-slate-600 dark:text-zinc-400">
                        {new Date(cm.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p className="text-slate-700 dark:text-zinc-300 text-xs pl-7 leading-relaxed">{cm.content}</p>
                  </div>
                ))
              )}
            </div>

            {canComment ? (
            <form onSubmit={handleAddComment} className="flex items-center gap-2">
              <input
                type="text"
                placeholder={`Leave a comment as ${activeUser?.name || 'team member'}...`}
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                className="app-input py-2 text-xs flex-1"
              />
              <button
                type="submit"
                className="app-btn-primary px-3.5 py-2 text-xs rounded-xl"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
            ) : (
              <p className="text-[11px] text-slate-600 dark:text-zinc-400 italic">Read-only access: viewers cannot comment.</p>
            )}
          </div>
        </div>
      </div>
    </div>
    </ModalPresence>
  );
}
