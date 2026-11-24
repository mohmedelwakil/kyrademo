import React, { useState, useEffect } from 'react';
import { SPRING } from '../../lib/motion';
import { createPortal } from 'react-dom';
import ModalPresence from '../common/ModalPresence';
import { motion } from 'framer-motion';
import {
  X,
  GitCommit,
  GitBranch,
  Plus,
  Trash2,
  FileCode2,
} from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { api } from '../../api';
import { useProjectPermissions } from '../../features/auth/permissions';

export default function ControlTreeCommitModal({
  isOpen,
  initialBranch = 'main',
  branches = ['main'],
  onClose,
}) {
  const {
    activeProject,
    tasks,
    repoFiles,
    refreshProjectData,
  } = useProject();

  // main is protected: only Owners/Admins commit to it. Everyone else commits to
  // a feature branch (an existing one, or a new name, which the server creates).
  const canCommitToMain = useProjectPermissions().can('branch:merge-main');
  const featureBranches = branches.filter((b) => b !== 'main');
  const defaultBranch = (wanted) =>
    canCommitToMain || (wanted && wanted !== 'main') ? wanted || 'main' : featureBranches[0] || 'feature/my-work';
  const [branch, setBranch] = useState(defaultBranch(initialBranch));
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [files, setFiles] = useState([
    { path: 'src/components/Update.jsx', action: 'UPDATED', content: '' },
  ]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setBranch(defaultBranch(initialBranch));
    setError('');
    setMessage('');
    setSelectedTaskId('');
    const defaultPath =
      repoFiles.find((f) => !f.isDirectory)?.path || 'src/components/FeatureUpdate.jsx';
    setFiles([
      {
        path: defaultPath,
        action: repoFiles.some((f) => f.path === defaultPath) ? 'UPDATED' : 'CREATED',
        content: `// Updated on ${initialBranch || 'main'}\n`,
      },
    ]);
  }, [isOpen, initialBranch, repoFiles]);

  if (!isOpen) return createPortal(<ModalPresence open={false} />, document.body);

  const handleAddFileRow = () => {
    setFiles((prev) => [
      ...prev,
      { path: 'src/module/file.js', action: 'CREATED', content: '' },
    ]);
  };

  const handleRemoveFileRow = (idx) => {
    setFiles((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  };

  const handleUpdateFileRow = (idx, key, val) => {
    setFiles((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [key]: val } : row))
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!message.trim() || !activeProject?.id) return;

    const cleanFiles = files
      .filter((f) => f.path && f.path.trim())
      .map((f) => {
        const p = f.path.trim();
        return {
          path: p,
          name: p.split('/').pop(),
          action: f.action || 'MODIFIED',
          content: f.content || `// ${f.action || 'MODIFIED'} via The Control Tree (${branch})\n`,
        };
      });

    try {
      setIsSubmitting(true);
      setError('');
      await api.createCommit({
        projectId: activeProject.id,
        message: message.trim(),
        branch: branch.trim() || 'main',
        taskId: selectedTaskId || null,
        files: cleanFiles,
        autoResolveTask: false,
      });
      await refreshProjectData();
      onClose();
    } catch (err) {
      setError(err.message);
      console.error('Failed to add commit to branch:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Portalled: the glass panel around the view (backdrop-filter) would otherwise trap position: fixed.
  return createPortal(
    <ModalPresence open>
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-6 bg-black/45 backdrop-blur-md animate-fade-in"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={SPRING}
        className="glass-modal relative flex max-h-[88vh] w-full max-w-xl flex-col rounded-3xl overflow-hidden"
      >
        <div className="glass-column-header flex items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="glass-badge rounded-xl p-1.5">
              <GitCommit className="h-4 w-4 text-cyan-600 dark:text-cyan-300" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-zinc-100">
                Add Update / Commit to Branch
              </h3>
              <p className="text-[11px] text-slate-600 dark:text-zinc-400">
                Commit work files directly onto Main Branch or child branches.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-600 dark:text-zinc-400 glass-hover hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-800 dark:text-zinc-200 mb-1.5 flex items-center gap-1.5">
                <GitBranch className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" />
                Target Branch
              </label>
              {/* Pick an existing branch or type a new name; the server creates it. */}
              <input
                list="control-tree-branch-options"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                placeholder="feature/my-work"
                className="glass-control w-full rounded-xl px-3 py-2 text-xs font-mono font-semibold focus:outline-none"
              />
              <datalist id="control-tree-branch-options">
                {(canCommitToMain ? branches : featureBranches).map((b) => (
                  <option key={b} value={b} />
                ))}
              </datalist>
              {!canCommitToMain && branch.trim() === 'main' && (
                <p className="mt-1 text-[10px] text-slate-600 dark:text-zinc-400">
                  main is protected — commit to a feature branch and request a merge.
                </p>
              )}
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-800 dark:text-zinc-200 mb-1.5 block">
                Linked Task (Optional)
              </label>
              <select
                value={selectedTaskId}
                onChange={(e) => setSelectedTaskId(e.target.value)}
                className="glass-control w-full rounded-xl px-3 py-2 text-xs focus:outline-none"
              >
                <option value="">Standalone Version Commit</option>
                {tasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    [{t.key}] {t.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-800 dark:text-zinc-200 mb-1.5 block">
              Commit Message <span className="text-cyan-600 dark:text-cyan-400">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="e.g. feat(auth): refine token validation & middleware"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="app-input text-xs font-mono"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                Work Files Changed in This Node
              </label>
              <button
                type="button"
                onClick={handleAddFileRow}
                className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-kyra-700 dark:text-cyan-300 glass-hover transition-colors"
              >
                <Plus className="h-3 w-3" />
                Add File
              </button>
            </div>

            <div className="space-y-2">
              {files.map((row, idx) => (
                <div
                  key={idx}
                  className="glass-subpanel flex items-center gap-2 rounded-xl p-2"
                >
                  <FileCode2 className="h-4 w-4 text-cyan-600 dark:text-cyan-300 shrink-0" />
                  <input
                    type="text"
                    list="control-tree-existing-files"
                    value={row.path}
                    onChange={(e) => handleUpdateFileRow(idx, 'path', e.target.value)}
                    placeholder="path/to/file.js"
                    className="app-input py-1.5 px-2.5 text-[11px] font-mono flex-1"
                  />
                  <select
                    value={row.action}
                    onChange={(e) => handleUpdateFileRow(idx, 'action', e.target.value)}
                    className="glass-control rounded-lg px-2 py-1.5 text-[10px] font-mono font-bold uppercase focus:outline-none"
                  >
                    <option value="CREATED">Created</option>
                    <option value="UPDATED">Updated</option>
                    <option value="MODIFIED">Modified</option>
                  </select>
                  {files.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveFileRow(idx)}
                      className="rounded-lg p-1 text-slate-600 dark:text-zinc-400 glass-hover"
                      title="Remove row"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
              <datalist id="control-tree-existing-files">
                {repoFiles
                  .filter((f) => !f.isDirectory)
                  .map((f) => (
                    <option key={f.id || f.path} value={f.path} />
                  ))}
              </datalist>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-[11px] app-alert">{error}</p>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t glass-divider">
            <button
              type="button"
              onClick={onClose}
              className="app-btn-secondary rounded-xl px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !branch.trim() || (!canCommitToMain && branch.trim() === 'main')}
              className="app-btn-primary rounded-xl px-4 py-2 text-xs"
            >
              <GitCommit className="h-3.5 w-3.5" />
              <span>{isSubmitting ? 'Committing...' : `Commit to ${branch}`}</span>
            </button>
          </div>
        </form>
      </motion.div>
    </div>
    </ModalPresence>,
    document.body
  );
}
