import React, { useState, useEffect } from 'react';
import ModalPresence from '../common/ModalPresence';
import confetti from 'canvas-confetti';
import {
  X,
  GitCommit,
  UploadCloud,
  Sparkles
} from 'lucide-react';
import AiBadge from '../common/AiBadge';
import { useProject } from '../../context/ProjectContext';
import { api } from '../../api';
import { useProjectPermissions } from '../../features/auth/permissions';

export default function CommitModal() {
  const {
    isCommitModalOpen,
    setIsCommitModalOpen,
    activeProject,
    tasks,
    activeUser,
    refreshProjectData,
    commitInitialTask
  } = useProject();

  const [message, setMessage] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [autoResolve, setAutoResolve] = useState(true);
  const [filePath, setFilePath] = useState('src/components/Feature.jsx');
  const [fileContent, setFileContent] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const { can } = useProjectPermissions();
  const [isSuggestingMessage, setIsSuggestingMessage] = useState(false);
  // The AI-drafted text, so the badge disappears once the user edits it.
  const [aiDraft, setAiDraft] = useState(null);

  useEffect(() => {
    if (commitInitialTask) {
      setSelectedTaskId(commitInitialTask.id);
      setMessage(`feat: complete ${commitInitialTask.title.toLowerCase()} [fixes #${commitInitialTask.key}]`);
      setFilePath(`src/${commitInitialTask.title.toLowerCase().replace(/[^a-z0-9]/g, '-')}.jsx`);
      setFileContent(`// Deliverable for ${commitInitialTask.key}: ${commitInitialTask.title}\nexport default function Solution() {\n  return (\n    <div>\n      <h2>${commitInitialTask.title}</h2>\n      <p>Implemented and tested successfully.</p>\n    </div>\n  );\n}\n`);
    } else {
      setSelectedTaskId('');
      setMessage('');
      setFileContent('');
    }
  }, [commitInitialTask, isCommitModalOpen]);

  if (!isCommitModalOpen) return <ModalPresence open={false} />;

  const handleSelectTask = (taskId) => {
    setSelectedTaskId(taskId);
    const task = tasks.find((t) => t.id === taskId);
    if (task) {
      setMessage(`feat: resolve ${task.title.toLowerCase()} [fixes #${task.key}]`);
    }
  };

  const handleSuggestMessage = async () => {
    const task = tasks.find((t) => t.id === selectedTaskId);
    try {
      setIsSuggestingMessage(true);
      const res = await api.aiSuggestCommit({
        taskTitle: task ? task.title : 'feature deliverable',
        taskKey: task ? task.key : activeProject?.key,
        changedFiles: [filePath]
      });
      if (res.suggestion) {
        setMessage(res.suggestion);
        setAiDraft(res.suggestion);
      }
    } catch (err) {
      console.error('Failed to suggest commit message:', err);
    } finally {
      setIsSuggestingMessage(false);
    }
  };

  const handleFileDrop = (e) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer ? e.dataTransfer.files : e.target.files);
    if (files.length > 0) {
      const file = files[0];
      setFilePath(file.name);
      const reader = new FileReader();
      reader.onload = (event) => {
        setFileContent(event.target.result);
      };
      reader.readAsText(file);
    }
  };

  // main is protected: Owners/Admins commit to it directly; everyone else works
  // on a branch per task and requests a merge from the Control Tree.
  const selectedKey = tasks.find((t) => t.id === selectedTaskId)?.key;
  const targetBranch = can('branch:merge-main') ? 'main' : `task/${selectedKey || 'general'}`;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!message.trim() || !activeProject) return;
    setError('');

    try {
      setIsSubmitting(true);

      const filesToCommit = [
        {
          path: filePath || 'src/deliverable.jsx',
          name: (filePath || 'src/deliverable.jsx').split('/').pop(),
          content: fileContent || '// Deliverable code committed\nconsole.log("kyraAI task deliverable");\n'
        }
      ];

      const res = await api.createCommit({
        projectId: activeProject.id,
        message: message.trim(),
        branch: targetBranch,
        taskId: selectedTaskId || null,
        files: filesToCommit,
        autoResolveTask: autoResolve
      });

      if (autoResolve && res.taskResolved) {
        confetti({
        disableForReducedMotion: true,
          particleCount: 70,
          spread: 80,
          origin: { y: 0.6 },
          colors: ['#1c4c8e', '#2e78d2', '#4e9af0', '#84bbf6', '#bae6fd']
        });
      }

      refreshProjectData();
      setIsCommitModalOpen(false);
    } catch (err) {
      setError(err.message);
      console.error('Failed to commit code:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ModalPresence open>
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) setIsCommitModalOpen(false);
      }}
      className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-6 bg-black/45 backdrop-blur-md animate-fade-in"
    >
      <div className="glass-modal relative flex max-h-[88vh] sm:max-h-[90vh] w-full max-w-2xl flex-col rounded-3xl overflow-hidden my-auto animate-spring-modal">
        <div className="glass-column-header flex items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="glass-badge rounded-xl p-1.5">
              <GitCommit className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-zinc-100">Create Commit & Link Deliverable</h3>
              <p className="text-[11px] text-slate-600 dark:text-zinc-400">
                Directly upload your code to close out task deliverables.
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsCommitModalOpen(false)}
            className="rounded-xl p-1.5 text-slate-600 dark:text-zinc-400 glass-hover hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
          <div className="app-card-subtle p-3.5">
            <label className="text-xs font-bold text-slate-900 dark:text-zinc-100 mb-1.5 flex items-center justify-between">
              <span>Link Task to Auto-Resolve (Workflow Automation)</span>
              <span className="text-[10px] text-slate-600 dark:text-zinc-400 font-medium">Optional</span>
            </label>
            <select
              value={selectedTaskId}
              onChange={(e) => handleSelectTask(e.target.value)}
              className="glass-control w-full rounded-xl px-3 py-2 text-xs focus:outline-none"
            >
              <option value="">No linked task (Standalone Commit)</option>
              {tasks.map((t) => (
                <option key={t.id} value={t.id}>
                  [{t.key}] {t.title} ({t.status})
                </option>
              ))}
            </select>

            {selectedTaskId && (
              <label className="flex items-center gap-2 mt-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoResolve}
                  onChange={(e) => setAutoResolve(e.target.checked)}
                  className="rounded text-kyra-700 focus:ring-0"
                />
                <span className="text-xs text-slate-800 dark:text-zinc-200 font-medium">
                  Automatically mark this task as <strong>DONE</strong> upon commit
                </span>
              </label>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-zinc-200">
                <span>Commit Message <span className="text-kyra-700 dark:text-sky-400">*</span></span>
                {aiDraft !== null && aiDraft === message && <AiBadge />}
              </label>
              <button
                type="button"
                onClick={handleSuggestMessage}
                disabled={isSuggestingMessage}
                className="flex items-center gap-1 text-[11px] font-semibold text-kyra-700 dark:text-sky-400 hover:underline transition-colors"
              >
                <Sparkles className="h-3 w-3" />
                <span>{isSuggestingMessage ? 'Drafting...' : 'AI Commit Message'}</span>
              </button>
            </div>
            <textarea
              rows={2}
              required
              placeholder="feat(auth): add login credentials validation [fixes #CAMPUS-102]"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="app-input text-xs resize-none font-mono"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-800 dark:text-zinc-200 mb-1.5 block">
              Target File Path
            </label>
            <input
              type="text"
              value={filePath}
              onChange={(e) => setFilePath(e.target.value)}
              placeholder="e.g. src/components/Dashboard.jsx"
              className="app-input text-xs font-mono"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                Code Deliverable / Source Content
              </label>
              <label className="text-[11px] text-kyra-700 dark:text-sky-400 hover:underline cursor-pointer font-semibold flex items-center gap-1">
                <UploadCloud className="h-3 w-3" />
                <span>Upload from computer</span>
                <input
                  type="file"
                  onChange={handleFileDrop}
                  className="hidden"
                />
              </label>
            </div>

            <textarea
              rows={5}
              value={fileContent}
              onChange={(e) => setFileContent(e.target.value)}
              placeholder="// Paste your code deliverable or drop a file here..."
              className="app-input p-3 text-xs resize-none font-mono leading-relaxed"
              spellCheck="false"
            />
          </div>

          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-zinc-400 pt-2 border-t glass-divider">
            <span>Author: <strong className="text-slate-900 dark:text-zinc-100">{activeUser?.name || 'Developer'}</strong></span>
            <span>Branch: <code className="text-kyra-800 dark:text-sky-300 font-bold">{targetBranch}</code></span>
          </div>

          {error && (
            <p role="alert" className="text-[11px] app-alert">{error}</p>
          )}

          <div className="pt-3 border-t glass-divider flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setIsCommitModalOpen(false)}
              className="app-btn-secondary rounded-xl px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="app-btn-primary rounded-xl px-5 py-2 text-xs"
            >
              {isSubmitting ? 'Committing...' : 'Commit Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
    </ModalPresence>
  );
}
