import React, { useState } from 'react';
import ModalPresence from '../common/ModalPresence';
import { X, Sparkles, Plus, Trash2 } from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { api } from '../../api';
import { useProjectPermissions } from '../../features/auth/permissions';

export default function CreateTaskModal() {
  const {
    isCreateTaskModalOpen,
    setIsCreateTaskModalOpen,
    activeProject,
    projectMembers,
    refreshProjectData
  } = useProject();
  const { can } = useProjectPermissions();
  const assignableMembers = (projectMembers || []).filter((m) => m.userId && m.status === 'ACTIVE');
  const [error, setError] = useState('');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('MEDIUM');
  const [type, setType] = useState('STORY');
  const [status, setStatus] = useState('TODO');
  const [storyPoints, setStoryPoints] = useState(3);
  const [dueDate, setDueDate] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [subtasks, setSubtasks] = useState(['']);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);

  // Creating work items is an Owner/Admin action (enforced by the API as well).
  if (!isCreateTaskModalOpen || !can('task:create')) return <ModalPresence open={false} />;

  const handleAddSubtaskField = () => {
    setSubtasks([...subtasks, '']);
  };

  const handleSubtaskChange = (index, value) => {
    const updated = [...subtasks];
    updated[index] = value;
    setSubtasks(updated);
  };

  const handleRemoveSubtaskField = (index) => {
    setSubtasks(subtasks.filter((_, i) => i !== index));
  };

  const handleAiAssist = async () => {
    if (!title.trim()) return;
    try {
      setIsGeneratingAi(true);
      const res = await api.aiBreakdown(title, activeProject?.id, false);
      if (res.tasks && res.tasks.length > 0) {
        const topTask = res.tasks[0];
        setDescription(topTask.description || description);
        setPriority(topTask.priority || priority);
        setStoryPoints(topTask.storyPoints || storyPoints);
        if (topTask.subtasks && topTask.subtasks.length > 0) {
          setSubtasks(topTask.subtasks);
        }
      }
    } catch (err) {
      console.error('AI Assist error:', err);
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !activeProject) return;

    try {
      setIsSubmitting(true);
      setError('');
      const validSubtasks = subtasks.filter((s) => s.trim().length > 0);

      await api.createTask({
        projectId: activeProject.id,
        title: title.trim(),
        description: description.trim(),
        priority,
        type,
        status,
        storyPoints: Number(storyPoints),
        dueDate: dueDate ? new Date(dueDate).toISOString() : null,
        assigneeId: assigneeId || null,
        subtasks: validSubtasks
      });

      refreshProjectData();
      setIsCreateTaskModalOpen(false);
      setTitle('');
      setDescription('');
      setDueDate('');
      setSubtasks(['']);
    } catch (err) {
      setError(err.message);
      console.error('Failed to create task:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ModalPresence open>
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) setIsCreateTaskModalOpen(false);
      }}
      className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-6 bg-black/45 backdrop-blur-md animate-fade-in"
    >
      <div className="glass-modal relative flex max-h-[88vh] sm:max-h-[90vh] w-full max-w-2xl flex-col rounded-3xl overflow-hidden my-auto animate-spring-modal">
        {/* Header */}
        <div className="glass-column-header flex items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm text-slate-900 dark:text-zinc-100">Create New Task</span>
            <span className="glass-badge rounded-md px-2 py-0.5 text-[10px] font-mono font-bold">
              {activeProject?.key}
            </span>
          </div>
          <button
            onClick={() => setIsCreateTaskModalOpen(false)}
            className="rounded-xl p-1.5 text-slate-600 dark:text-zinc-400 glass-hover hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                Task Title <span className="text-kyra-700 dark:text-sky-400">*</span>
              </label>
              {title.trim().length > 3 && (
                <button
                  type="button"
                  onClick={handleAiAssist}
                  disabled={isGeneratingAi}
                  className="flex items-center gap-1 text-[11px] font-semibold text-kyra-700 dark:text-sky-400 hover:underline transition-colors"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>{isGeneratingAi ? 'Analyzing...' : 'AI Enhance & Subtasks'}</span>
                </button>
              )}
            </div>
            <input
              type="text"
              required
              placeholder="e.g. Implement user authentication with JWT and refresh tokens"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="app-input text-xs"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-800 dark:text-zinc-200 mb-1.5 block">
              Description & Acceptance Criteria
            </label>
            <textarea
              rows={3}
              placeholder="What needs to be done? Acceptance conditions, technical notes..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="app-input text-xs resize-none"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1 block">Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="glass-control w-full rounded-xl px-2.5 py-2 text-xs focus:outline-none font-medium"
              >
                <option value="STORY">Story</option>
                <option value="BUG">Bug</option>
                <option value="TASK">Task</option>
                <option value="FEATURE">Feature</option>
                <option value="EPIC">Epic</option>
                <option value="DOCS">Docs</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1 block">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="glass-control w-full rounded-xl px-2.5 py-2 text-xs focus:outline-none"
              >
                <option value="URGENT">Urgent</option>
                <option value="HIGH">High</option>
                <option value="MEDIUM">Medium</option>
                <option value="LOW">Low</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1 block">Points</label>
              <select
                value={storyPoints}
                onChange={(e) => setStoryPoints(e.target.value)}
                className="glass-control w-full rounded-xl px-2.5 py-2 text-xs focus:outline-none font-bold"
              >
                <option value={1}>1 pt</option>
                <option value={2}>2 pts</option>
                <option value={3}>3 pts</option>
                <option value={5}>5 pts</option>
                <option value={8}>8 pts</option>
                <option value={13}>13 pts</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1 block">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="glass-control w-full rounded-xl px-2.5 py-2 text-xs focus:outline-none"
              >
                <option value="TODO">To Do</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="REVIEW">Review</option>
                <option value="DONE">Done</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-800 dark:text-zinc-200 mb-1.5 block">Assignee</label>
              <select
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="glass-control w-full rounded-xl px-3 py-2 text-xs focus:outline-none"
              >
                <option value="">Unassigned</option>
                {assignableMembers.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.name}{m.title ? ` (${m.title})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-800 dark:text-zinc-200 mb-1.5 flex items-center justify-between">
                <span>Task Deadline</span>
                <span className="text-[10px] text-kyra-700 dark:text-sky-400 font-semibold">Schedule milestone</span>
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="app-input py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                Actionable Subtasks Checklist
              </label>
              <button
                type="button"
                onClick={handleAddSubtaskField}
                className="flex items-center gap-1 text-[11px] text-kyra-700 dark:text-sky-400 hover:underline transition-colors font-semibold"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Step</span>
              </button>
            </div>

            <div className="space-y-2">
              {subtasks.map((st, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder={`Step ${idx + 1}...`}
                    value={st}
                    onChange={(e) => handleSubtaskChange(idx, e.target.value)}
                    className="app-input py-1.5 text-xs flex-1"
                  />
                  {subtasks.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveSubtaskField(idx)}
                      className="text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white p-1"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t glass-divider flex items-center justify-end gap-2.5">
            {error && (
              <span role="alert" className="mr-auto text-[11px] app-alert">
                {error}
              </span>
            )}
            <button
              type="button"
              onClick={() => setIsCreateTaskModalOpen(false)}
              className="app-btn-secondary rounded-xl px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="app-btn-primary rounded-xl px-5 py-2 text-xs"
            >
              {isSubmitting ? 'Creating...' : 'Create Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
    </ModalPresence>
  );
}
