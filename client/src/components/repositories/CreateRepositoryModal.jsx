import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  FolderGit2,
  Globe,
  Lock,
  X,
  FileText,
  Sparkles,
  Check
} from 'lucide-react';
import { api } from '../../api';
import { useAuth } from '../../context/AuthContext';

function previewSlug(raw) {
  return (
    String(raw || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'new-repository'
  );
}

export default function CreateRepositoryModal({ isOpen, onClose, onCreated }) {
  const { user } = useAuth();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState('PUBLIC');
  const [initializeWithReadme, setInitializeWithReadme] = useState(true);
  const [gitignoreTemplate, setGitignoreTemplate] = useState('Node');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Repository name is required');
      return;
    }

    try {
      setSubmitting(true);
      setError('');
      const created = await api.createRepository({
        name: name.trim(),
        title: name.trim(),
        description: description.trim(),
        visibility,
        initializeWithReadme,
        gitignoreTemplate
      });
      setName('');
      setDescription('');
      setVisibility('PUBLIC');
      setInitializeWithReadme(true);
      onCreated?.(created);
      onClose?.();
    } catch (err) {
      setError(err.message || 'Failed to create repository');
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-sm animate-fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-repo-title"
        className="glass-modal w-full max-w-lg rounded-3xl p-6 animate-spring-modal overflow-hidden"
      >
        <div className="flex items-start justify-between gap-3 pb-4 border-b glass-divider">
          <div className="flex items-center gap-3">
            <div className="glass-badge rounded-2xl p-2.5">
              <FolderGit2 className="h-5 w-5 text-kyra-700 dark:text-cyan-300" />
            </div>
            <div>
              <h2 id="create-repo-title" className="font-display text-lg font-extrabold text-slate-900 dark:text-zinc-100">
                Create a New Repository
              </h2>
              <p className="text-xs text-slate-600 dark:text-zinc-400">
                Includes version-controlled branches, Pull Requests, and VS Code extension sync.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="glass-control rounded-xl p-1.5 text-slate-600 dark:text-zinc-300"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="glass-subpanel rounded-xl px-3.5 py-2.5 text-xs">
              <span className="app-alert">{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-800 dark:text-zinc-200 mb-1.5">
              Repository Name <span className="text-kyra-600 dark:text-cyan-300">*</span>
            </label>
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. neural-campus-engine"
              className="app-input font-mono text-xs sm:text-sm"
            />
            <p className="mt-1.5 text-[11px] font-mono text-slate-600 dark:text-zinc-400">
              {user?.name || 'owner'} / <strong className="text-slate-900 dark:text-cyan-200">{previewSlug(name)}</strong>
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 dark:text-zinc-200 mb-1.5">
              Description <span className="font-normal text-slate-500 dark:text-zinc-400">(optional)</span>
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short summary of what this repository builds..."
              className="app-input text-xs sm:text-sm resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {[
              {
                id: 'PUBLIC',
                label: 'Public',
                desc: 'Visible badge for shared academic & open team repos.',
                icon: Globe
              },
              {
                id: 'PRIVATE',
                label: 'Private',
                desc: 'Restricted strictly to invited repository collaborators.',
                icon: Lock
              }
            ].map((opt) => {
              const Icon = opt.icon;
              const selected = visibility === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setVisibility(opt.id)}
                  className={`text-left rounded-2xl p-3.5 transition-all ${
                    selected ? 'glass-active' : 'glass-subpanel glass-hover'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                      <Icon className="h-3.5 w-3.5 text-kyra-700 dark:text-cyan-300" />
                      {opt.label}
                    </span>
                    {selected && <Check className="h-3.5 w-3.5 text-kyra-700 dark:text-cyan-300" />}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-zinc-400 leading-snug">{opt.desc}</p>
                </button>
              );
            })}
          </div>

          <div className="glass-subpanel rounded-2xl p-3.5 space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-zinc-400">
              Initialize this repository with:
            </p>

            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={initializeWithReadme}
                onChange={(e) => setInitializeWithReadme(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-sky-600"
              />
              <div>
                <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-zinc-100">
                  <FileText className="h-3.5 w-3.5 text-kyra-700 dark:text-cyan-300" />
                  Add a README.md file
                </span>
                <span className="block text-[11px] text-slate-600 dark:text-zinc-400">
                  Creates an initial Markdown overview rendered on the repository home page.
                </span>
              </div>
            </label>

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs font-semibold text-slate-800 dark:text-zinc-200">Add .gitignore template</span>
              <select
                value={gitignoreTemplate}
                onChange={(e) => setGitignoreTemplate(e.target.value)}
                className="app-input w-auto py-1.5 px-3 text-xs font-mono"
              >
                <option value="None">None</option>
                <option value="Node">Node</option>
                <option value="Python">Python</option>
                <option value="General">General</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="app-btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="app-btn-primary">
              <Sparkles className="h-3.5 w-3.5" />
              <span>{submitting ? 'Creating Repository...' : 'Create Repository'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
