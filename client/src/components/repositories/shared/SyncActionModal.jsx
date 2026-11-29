import React, { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  PlugZap,
  Copy,
  Check,
  RefreshCw,
  Upload,
  Plus,
  Trash2,
  X,
  Lock,
  GitBranch,
  Download
} from 'lucide-react';
import { api } from '../../../api';
import { formatRelativeTime } from './RoleBadge';

export default function SyncActionModal({
  isOpen,
  initialMode = 'sync', // 'sync' | 'pull' | 'push'
  repository,
  activeBranch = 'main',
  canPush = false,
  canRegenerateCode = false,
  onClose,
  onCompleted
}) {
  const [mode, setMode] = useState(initialMode);
  const [branch, setBranch] = useState(activeBranch || 'main');
  const [newBranchName, setNewBranchName] = useState('');
  const [useNewBranch, setUseNewBranch] = useState(false);
  const [commitMessage, setCommitMessage] = useState('');
  const [stagedFiles, setStagedFiles] = useState([{ path: 'README.md', content: repository?.readme?.content || `# ${repository?.name || 'repository'}\n` }]);
  const [copiedKey, setCopiedKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pullResult, setPullResult] = useState(null);
  const fileInputRef = useRef(null);

  if (!isOpen || !repository) return null;

  const sync = repository.sync || {};
  const branches = repository.branches || [{ name: 'main' }];

  const copyValue = (key, text) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1800);
  };

  const handleLocalFilePick = async (e) => {
    const picked = Array.from(e.target.files || []);
    if (picked.length === 0) return;
    const loaded = await Promise.all(
      picked.slice(0, 50).map(async (f) => ({
        path: f.webkitRelativePath || f.name,
        content: await f.text()
      }))
    );
    setStagedFiles(loaded);
    e.target.value = '';
  };

  const handlePull = async () => {
    try {
      setBusy(true);
      setError('');
      const res = await api.pullRepository(repository.id, { branch });
      setPullResult(res);
      onCompleted?.({ type: 'PULL', branch, result: res });
    } catch (err) {
      setError(err.message || 'Pull failed');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadSnapshot = () => {
    if (!pullResult?.files) return;
    const blob = new Blob([JSON.stringify(pullResult, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${repository.name}-${pullResult.branch}-snapshot.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePush = async (e) => {
    e.preventDefault();
    if (!canPush) return;
    const targetBranch = useNewBranch ? newBranchName.trim() : branch;
    if (!targetBranch) {
      setError('Specify a target branch name');
      return;
    }
    const validFiles = stagedFiles.filter((f) => f.path.trim());
    if (validFiles.length === 0) {
      setError('Stage at least one file to push');
      return;
    }

    try {
      setBusy(true);
      setError('');
      const res = await api.pushRepository(repository.id, {
        branch: targetBranch,
        message: commitMessage.trim() || `Update ${validFiles.length} file(s) on ${targetBranch}`,
        files: validFiles.map((f) => ({ path: f.path.trim(), content: f.content }))
      });
      onCompleted?.({ type: 'PUSH', branch: targetBranch, result: res });
      onClose?.();
    } catch (err) {
      setError(err.message || 'Push failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRegenerate = async () => {
    if (!canRegenerateCode) return;
    try {
      setBusy(true);
      setError('');
      const next = await api.regenerateRepoSyncCode(repository.id);
      onCompleted?.({ type: 'CODE_ROTATED', result: next });
    } catch (err) {
      setError(err.message || 'Failed to rotate connection code');
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-sm animate-fade-in">
      <div
        role="dialog"
        aria-modal="true"
        className="glass-modal w-full max-w-2xl max-h-[90vh] flex flex-col rounded-3xl p-6 animate-spring-modal"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-4 border-b glass-divider shrink-0">
          <div>
            <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-zinc-100">
              Repository Sync & Push / Pull Controls
            </h2>
            <p className="text-xs text-slate-600 dark:text-zinc-400 font-mono mt-0.5">
              {repository.name} • Role: {repository.roleLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="glass-control rounded-xl p-1.5 text-slate-600 dark:text-zinc-300"
            aria-label="Close sync modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="glass-subpanel flex gap-1.5 rounded-2xl p-1.5 mt-4 shrink-0">
          {[
            { id: 'sync', label: 'VS Code Sync & Clone', icon: PlugZap, allowed: true },
            { id: 'pull', label: 'Pull Latest', icon: ArrowDownToLine, allowed: true },
            { id: 'push', label: 'Push Changes', icon: ArrowUpFromLine, allowed: canPush }
          ].map((t) => {
            const Icon = t.icon;
            const active = mode === t.id;
            return (
              <button
                key={t.id}
                type="button"
                disabled={!t.allowed}
                onClick={() => {
                  setError('');
                  setMode(t.id);
                }}
                title={!t.allowed ? 'Read-only Viewers cannot push changes' : undefined}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all ${
                  active
                    ? 'glass-active font-bold'
                    : t.allowed
                      ? 'glass-hover text-slate-700 dark:text-zinc-300'
                      : 'opacity-45 cursor-not-allowed text-slate-500 dark:text-zinc-500'
                }`}
              >
                {!t.allowed ? <Lock className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="mt-4 flex-1 overflow-y-auto pr-1 space-y-4">
          {error && (
            <div className="glass-subpanel rounded-xl px-3.5 py-2.5 text-xs">
              <span className="app-alert">{error}</span>
            </div>
          )}

          {mode === 'sync' && (
            <div className="space-y-4">
              <div className="glass-subpanel rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-zinc-100">
                    VS Code Extension Pairing Code
                  </span>
                  <span className="text-[11px] text-slate-600 dark:text-zinc-400">
                    Status:{' '}
                    <strong className="text-slate-900 dark:text-cyan-200">
                      {sync.extensionStatus === 'CONNECTED' ? 'Connected' : 'Disconnected'}
                    </strong>
                    {sync.lastSyncedAt ? ` • Synced ${formatRelativeTime(sync.lastSyncedAt)}` : ''}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <code className="app-input font-mono text-sm font-bold tracking-wider select-all flex-1">
                    {sync.connectionCode || '—'}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyValue('code', sync.connectionCode)}
                    className="app-btn-secondary shrink-0 py-2.5"
                  >
                    {copiedKey === 'code' ? <Check className="h-4 w-4 text-cyan-500" /> : <Copy className="h-4 w-4" />}
                    <span>{copiedKey === 'code' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                {sync.connectedUser && (
                  <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-300 pt-1">
                    <img
                      src={sync.connectedUser.avatar}
                      alt={sync.connectedUser.name}
                      className="h-5 w-5 rounded-full"
                    />
                    <span>
                      Active IDE session linked to <strong>{sync.connectedUser.name}</strong>
                    </span>
                  </div>
                )}
              </div>

              <div className="glass-subpanel rounded-2xl p-4 space-y-2.5">
                <span className="text-xs font-bold text-slate-900 dark:text-zinc-100 block">
                  Extension CLI / Quick Clone Command
                </span>
                <div className="flex items-center gap-2">
                  <code className="app-input font-mono text-xs select-all flex-1">
                    {sync.cliCommand || `kyra clone ${sync.connectionCode}`}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyValue('cli', sync.cliCommand || `kyra clone ${sync.connectionCode}`)}
                    className="app-btn-secondary shrink-0"
                  >
                    {copiedKey === 'cli' ? <Check className="h-3.5 w-3.5 text-cyan-500" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>Copy</span>
                  </button>
                </div>
                <ol className="list-decimal pl-4 pt-1 space-y-1 text-[11px] text-slate-600 dark:text-zinc-400">
                  <li>Open the <strong>kyraAI Extension</strong> panel inside VS Code.</li>
                  <li>Sign in with your account JWT and paste the pairing code above.</li>
                  <li>Every commit or push from VS Code automatically updates files, README.md, and the Sync Activity Log live.</li>
                </ol>
              </div>

              {canRegenerateCode && (
                <div className="glass-subpanel rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-zinc-100">Rotate Pairing Code (Owner Only)</p>
                    <p className="text-[11px] text-slate-600 dark:text-zinc-400">
                      Invalidates the current code immediately and disconnects any linked IDE.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleRegenerate}
                    className="app-btn-secondary"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
                    <span>Rotate Code</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {mode === 'pull' && (
            <div className="space-y-4">
              <div className="glass-subpanel rounded-2xl p-4 space-y-3">
                <label className="block text-xs font-bold text-slate-800 dark:text-zinc-200">
                  Select Branch to Pull
                </label>
                <div className="flex items-center gap-2.5">
                  <select
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    className="app-input font-mono text-xs flex-1"
                  >
                    {branches.map((b) => (
                      <option key={b.name} value={b.name}>
                        {b.name} {b.isProtected ? '(default)' : ''}
                      </option>
                    ))}
                  </select>
                  <button type="button" disabled={busy} onClick={handlePull} className="app-btn-primary shrink-0 py-2.5">
                    <ArrowDownToLine className="h-4 w-4" />
                    <span>{busy ? 'Pulling...' : 'Pull Latest'}</span>
                  </button>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-zinc-400">
                  Fetches the latest synced working tree and records a Pull entry in the repository Activity Log.
                </p>
              </div>

              {pullResult && (
                <div className="glass-active rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">
                      Pulled {pullResult.filesCount} file(s) from <code className="font-mono">{pullResult.branch}</code>
                    </span>
                    <button type="button" onClick={handleDownloadSnapshot} className="app-btn-secondary py-1 px-2.5 text-[11px]">
                      <Download className="h-3 w-3" />
                      <span>Download Bundle</span>
                    </button>
                  </div>
                  {pullResult.latestCommit && (
                    <p className="text-xs font-mono opacity-90">
                      HEAD {pullResult.latestCommit.hash}: {pullResult.latestCommit.message}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {mode === 'push' && canPush && (
            <form onSubmit={handlePush} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-800 dark:text-zinc-200 mb-1">
                    Target Branch
                  </label>
                  {!useNewBranch ? (
                    <select
                      value={branch}
                      onChange={(e) => setBranch(e.target.value)}
                      className="app-input font-mono text-xs"
                    >
                      {branches.map((b) => (
                        <option key={b.name} value={b.name}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={newBranchName}
                      onChange={(e) => setNewBranchName(e.target.value)}
                      placeholder="feature/my-changes"
                      className="app-input font-mono text-xs"
                    />
                  )}
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => setUseNewBranch((v) => !v)}
                    className="app-btn-secondary w-full py-2.5"
                  >
                    <GitBranch className="h-3.5 w-3.5" />
                    <span>{useNewBranch ? 'Use Existing Branch' : 'Push to New Branch'}</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 dark:text-zinc-200 mb-1">
                  Commit Message
                </label>
                <input
                  type="text"
                  required
                  value={commitMessage}
                  onChange={(e) => setCommitMessage(e.target.value)}
                  placeholder="feat: update repository files"
                  className="app-input text-xs sm:text-sm"
                />
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800 dark:text-zinc-200">
                    Staged Files ({stagedFiles.length})
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      onChange={handleLocalFilePick}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="app-btn-secondary py-1.5 px-3 text-[11px]"
                    >
                      <Upload className="h-3 w-3" />
                      <span>Load Local Files</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStagedFiles((prev) => [...prev, { path: '', content: '' }])}
                      className="app-btn-secondary py-1.5 px-3 text-[11px]"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Add File</span>
                    </button>
                  </div>
                </div>

                {stagedFiles.map((file, idx) => (
                  <div key={idx} className="glass-subpanel rounded-2xl p-3 space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        required
                        value={file.path}
                        onChange={(e) =>
                          setStagedFiles((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, path: e.target.value } : item))
                          )
                        }
                        placeholder="src/index.js or README.md"
                        className="app-input py-1.5 font-mono text-xs flex-1"
                      />
                      {stagedFiles.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setStagedFiles((prev) => prev.filter((_, i) => i !== idx))}
                          className="glass-control rounded-lg p-1.5 text-slate-600 dark:text-zinc-300"
                          aria-label="Remove staged file"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <textarea
                      rows={4}
                      value={file.content}
                      onChange={(e) =>
                        setStagedFiles((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, content: e.target.value } : item))
                        )
                      }
                      placeholder="// File content..."
                      className="app-input font-mono text-xs resize-y"
                    />
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={onClose} className="app-btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="app-btn-primary">
                  <ArrowUpFromLine className="h-3.5 w-3.5" />
                  <span>{busy ? 'Pushing...' : 'Commit & Push'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
