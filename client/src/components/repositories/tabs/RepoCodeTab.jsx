import React, { useState, useMemo, useEffect } from 'react';
import {
  Folder,
  FileCode,
  FileText,
  GitBranch,
  GitCommit,
  Plus,
  Edit3,
  Save,
  Trash2,
  Copy,
  Check,
  ChevronRight,
  CornerLeftUp,
  ArrowDownToLine,
  ArrowUpFromLine,
  PlugZap,
  BookOpen,
  Eye,
  X
} from 'lucide-react';
import { api } from '../../../api';
import MarkdownViewer from '../shared/MarkdownViewer';
import { SyncStatusBadge, formatBytes, formatRelativeTime } from '../shared/RoleBadge';

export default function RepoCodeTab({
  repository,
  files = [],
  readme = null,
  activeBranch = 'main',
  onBranchChange,
  onRefresh,
  onOpenSyncModal
}) {
  const perms = useMemo(() => new Set(repository?.permissions || []), [repository?.permissions]);
  const canEdit = perms.has('repo:edit');
  const canPush = perms.has('repo:push');
  const canPull = perms.has('repo:pull');
  const canCreateBranch = perms.has('branch:create');

  const [currentDir, setCurrentDir] = useState('');
  const [selectedFilePath, setSelectedFilePath] = useState(null);
  const [fileContent, setFileContent] = useState('');
  const [loadingFile, setLoadingFile] = useState(false);

  const [isEditingFile, setIsEditingFile] = useState(false);
  const [editDraft, setEditDraft] = useState('');
  const [commitMessage, setCommitMessage] = useState('');
  const [savingFile, setSavingFile] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedSyncCode, setCopiedSyncCode] = useState(false);

  // New file inline composer
  const [isCreatingFile, setIsCreatingFile] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [newFileContent, setNewFileContent] = useState('');
  const [newFileCommitMsg, setNewFileCommitMsg] = useState('');

  // New branch inline popover
  const [isBranchFormOpen, setIsBranchFormOpen] = useState(false);
  const [newBranchName, setNewBranchName] = useState('');
  const [creatingBranch, setCreatingBranch] = useState(false);

  // README inline editor
  const [isEditingReadme, setIsEditingReadme] = useState(false);
  const [readmeDraft, setReadmeDraft] = useState('');
  const [readmePreview, setReadmePreview] = useState(false);
  const [readmeCommitMsg, setReadmeCommitMsg] = useState('');

  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setSelectedFilePath(null);
    setIsEditingFile(false);
    setCurrentDir('');
  }, [repository?.id, activeBranch]);

  // Compute immediate children of `currentDir`
  const directoryEntries = useMemo(() => {
    const prefix = currentDir ? `${currentDir}/` : '';
    const map = new Map();

    for (const f of files) {
      if (!f.path) continue;
      if (currentDir) {
        if (!f.path.startsWith(prefix)) continue;
      }
      const rest = currentDir ? f.path.slice(prefix.length) : f.path;
      if (!rest) continue;

      const slashIdx = rest.indexOf('/');
      if (slashIdx === -1) {
        map.set(rest, {
          ...f,
          displayName: rest
        });
      } else {
        const dirName = rest.slice(0, slashIdx);
        const dirPath = currentDir ? `${currentDir}/${dirName}` : dirName;
        if (!map.has(dirName)) {
          map.set(dirName, {
            id: `virtual-dir-${dirPath}`,
            path: dirPath,
            name: dirName,
            displayName: dirName,
            isDirectory: true,
            size: 0,
            updatedAt: f.updatedAt,
            lastCommitHash: f.lastCommitHash
          });
        }
      }
    }

    return [...map.values()].sort((a, b) => {
      if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
      return a.displayName.localeCompare(b.displayName);
    });
  }, [files, currentDir]);

  const breadcrumbs = useMemo(() => {
    if (!currentDir) return [];
    const parts = currentDir.split('/');
    return parts.map((segment, idx) => ({
      label: segment,
      path: parts.slice(0, idx + 1).join('/')
    }));
  }, [currentDir]);

  const openFile = async (entry) => {
    if (entry.isDirectory) {
      setCurrentDir(entry.path);
      setSelectedFilePath(null);
      setIsEditingFile(false);
      return;
    }

    try {
      setLoadingFile(true);
      setErrorMsg('');
      setSelectedFilePath(entry.path);
      setIsEditingFile(false);
      const data = await api.getRepositoryFile(repository.id, {
        path: entry.path,
        branch: activeBranch
      });
      setFileContent(data.content || '');
      setEditDraft(data.content || '');
      setCommitMessage(`Update ${entry.path}`);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to read file');
    } finally {
      setLoadingFile(false);
    }
  };

  const handleSaveEditedFile = async (e) => {
    e.preventDefault();
    if (!selectedFilePath || !canEdit) return;
    try {
      setSavingFile(true);
      setErrorMsg('');
      await api.saveRepositoryFile(repository.id, {
        path: selectedFilePath,
        content: editDraft,
        branch: activeBranch,
        commitMessage: commitMessage.trim() || `Update ${selectedFilePath}`
      });
      setFileContent(editDraft);
      setIsEditingFile(false);
      await onRefresh?.();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to save file');
    } finally {
      setSavingFile(false);
    }
  };

  const handleDeleteSelectedFile = async () => {
    if (!selectedFilePath || !canEdit) return;
    if (!window.confirm(`Delete "${selectedFilePath}" from ${repository.name}?`)) return;
    try {
      setSavingFile(true);
      setErrorMsg('');
      await api.deleteRepositoryFile(repository.id, selectedFilePath);
      setSelectedFilePath(null);
      setIsEditingFile(false);
      await onRefresh?.();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to delete file');
    } finally {
      setSavingFile(false);
    }
  };

  const handleCreateNewFile = async (e) => {
    e.preventDefault();
    if (!newFileName.trim() || !canEdit) return;
    const targetPath = currentDir
      ? `${currentDir}/${newFileName.trim().replace(/^\/+/, '')}`
      : newFileName.trim().replace(/^\/+/, '');
    try {
      setSavingFile(true);
      setErrorMsg('');
      await api.saveRepositoryFile(repository.id, {
        path: targetPath,
        content: newFileContent,
        branch: activeBranch,
        commitMessage: newFileCommitMsg.trim() || `Create ${targetPath}`
      });
      setIsCreatingFile(false);
      setNewFileName('');
      setNewFileContent('');
      setNewFileCommitMsg('');
      await onRefresh?.();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to create file');
    } finally {
      setSavingFile(false);
    }
  };

  const handleCreateBranch = async (e) => {
    e.preventDefault();
    if (!newBranchName.trim() || !canCreateBranch) return;
    try {
      setCreatingBranch(true);
      setErrorMsg('');
      const created = await api.createRepositoryBranch(repository.id, {
        name: newBranchName.trim()
      });
      setNewBranchName('');
      setIsBranchFormOpen(false);
      await onRefresh?.();
      onBranchChange?.(created.name);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to create branch');
    } finally {
      setCreatingBranch(false);
    }
  };

  const startEditingReadme = () => {
    if (!canEdit) return;
    const defaultBody =
      readme?.content ||
      `# ${repository.name}\n\n${repository.description || 'Project documentation and setup guide.'}\n`;
    setReadmeDraft(defaultBody);
    setReadmeCommitMsg(readme ? 'docs: update README.md' : 'docs: add README.md');
    setReadmePreview(false);
    setIsEditingReadme(true);
  };

  const handleSaveReadme = async (e) => {
    e.preventDefault();
    if (!canEdit) return;
    try {
      setSavingFile(true);
      setErrorMsg('');
      await api.saveRepositoryFile(repository.id, {
        path: readme?.path || 'README.md',
        content: readmeDraft,
        branch: activeBranch,
        commitMessage: readmeCommitMsg.trim() || 'docs: update README.md'
      });
      setIsEditingReadme(false);
      await onRefresh?.();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to update README.md');
    } finally {
      setSavingFile(false);
    }
  };

  const copySyncCode = () => {
    if (!repository?.sync?.connectionCode) return;
    navigator.clipboard.writeText(repository.sync.connectionCode);
    setCopiedSyncCode(true);
    setTimeout(() => setCopiedSyncCode(false), 1800);
  };

  const latestCommit = repository?.latestCommit;
  const sync = repository?.sync || {};

  return (
    <div className="space-y-4">
      {errorMsg && (
        <div className="glass-subpanel rounded-2xl px-4 py-3 text-xs flex items-center justify-between gap-2">
          <span className="app-alert">{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg('')}
            className="text-slate-500 hover:text-slate-800 dark:hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* VS Code Extension Sync & Push/Pull Strip */}
      <div className="glass-subpanel rounded-2xl px-4 py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <SyncStatusBadge status={sync.extensionStatus} lastSyncedAt={sync.lastSyncedAt} />
          <span className="text-xs text-slate-700 dark:text-zinc-300">
            VS Code Pairing:{' '}
            <code className="rounded-lg border border-slate-300/60 bg-white/55 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-900 dark:border-cyan-300/20 dark:bg-white/5 dark:text-cyan-200">
              {sync.connectionCode || '—'}
            </code>
          </span>
          <button
            type="button"
            onClick={copySyncCode}
            className="glass-control inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold"
          >
            {copiedSyncCode ? <Check className="h-3 w-3 text-cyan-500" /> : <Copy className="h-3 w-3" />}
            <span>{copiedSyncCode ? 'Copied' : 'Copy Code'}</span>
          </button>
          {sync.lastSyncedAt && (
            <span className="text-[11px] text-slate-500 dark:text-zinc-400">
              Last synced {formatRelativeTime(sync.lastSyncedAt)}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenSyncModal?.('sync')}
            className="app-btn-secondary py-1.5 px-3 text-xs"
          >
            <PlugZap className="h-3.5 w-3.5 text-kyra-700 dark:text-cyan-300" />
            <span>Clone / Sync Info</span>
          </button>

          {canPull && (
            <button
              type="button"
              onClick={() => onOpenSyncModal?.('pull')}
              className="app-btn-secondary py-1.5 px-3 text-xs"
            >
              <ArrowDownToLine className="h-3.5 w-3.5" />
              <span>Pull</span>
            </button>
          )}

          {canPush && (
            <button
              type="button"
              onClick={() => onOpenSyncModal?.('push')}
              className="app-btn-primary py-1.5 px-3.5 text-xs"
            >
              <ArrowUpFromLine className="h-3.5 w-3.5" />
              <span>Push</span>
            </button>
          )}
        </div>
      </div>

      {/* Branch Selector + Breadcrumbs + File Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 glass-control rounded-xl px-2.5 py-1.5">
            <GitBranch className="h-3.5 w-3.5 text-kyra-700 dark:text-cyan-300" />
            <select
              aria-label="Select branch"
              value={activeBranch}
              onChange={(e) => onBranchChange?.(e.target.value)}
              className="bg-transparent font-mono text-xs font-bold text-slate-900 dark:text-zinc-100 focus:outline-none"
            >
              {(repository?.branches || [{ name: 'main' }]).map((b) => (
                <option key={b.name} value={b.name}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          {canCreateBranch && (
            <button
              type="button"
              onClick={() => setIsBranchFormOpen((v) => !v)}
              className="glass-control inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Branch</span>
            </button>
          )}

          {/* Path Breadcrumbs */}
          <nav aria-label="Repository path" className="flex flex-wrap items-center gap-1 text-xs font-mono pl-1">
            <button
              type="button"
              onClick={() => {
                setCurrentDir('');
                setSelectedFilePath(null);
              }}
              className={`font-bold hover:underline ${
                !currentDir && !selectedFilePath
                  ? 'text-slate-900 dark:text-cyan-200'
                  : 'text-kyra-700 dark:text-sky-300'
              }`}
            >
              {repository?.name}
            </button>
            {breadcrumbs.map((crumb) => (
              <React.Fragment key={crumb.path}>
                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                <button
                  type="button"
                  onClick={() => {
                    setCurrentDir(crumb.path);
                    setSelectedFilePath(null);
                  }}
                  className="font-semibold text-kyra-700 dark:text-sky-300 hover:underline"
                >
                  {crumb.label}
                </button>
              </React.Fragment>
            ))}
            {selectedFilePath && (
              <>
                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                <span className="font-bold text-slate-900 dark:text-zinc-100">
                  {selectedFilePath.split('/').pop()}
                </span>
              </>
            )}
          </nav>
        </div>

        {canEdit && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setIsCreatingFile((v) => !v);
                setSelectedFilePath(null);
              }}
              className="app-btn-secondary py-1.5 px-3 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add File</span>
            </button>
          </div>
        )}
      </div>

      {/* Inline New Branch Form */}
      {isBranchFormOpen && canCreateBranch && (
        <form
          onSubmit={handleCreateBranch}
          className="glass-active rounded-2xl p-3.5 flex flex-wrap items-center gap-2.5"
        >
          <GitBranch className="h-4 w-4 text-kyra-700 dark:text-cyan-300" />
          <span className="text-xs font-bold">Fork branch from main:</span>
          <input
            type="text"
            required
            autoFocus
            value={newBranchName}
            onChange={(e) => setNewBranchName(e.target.value)}
            placeholder="feature/new-capability"
            className="app-input py-1.5 px-3 font-mono text-xs max-w-xs"
          />
          <button type="submit" disabled={creatingBranch} className="app-btn-primary py-1.5 px-3.5 text-xs">
            {creatingBranch ? 'Creating...' : 'Create Branch'}
          </button>
          <button
            type="button"
            onClick={() => setIsBranchFormOpen(false)}
            className="app-btn-secondary py-1.5 px-3 text-xs"
          >
            Cancel
          </button>
        </form>
      )}

      {/* Inline Create File Composer */}
      {isCreatingFile && canEdit && (
        <form onSubmit={handleCreateNewFile} className="glass-card-surface rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-slate-900 dark:text-zinc-100">
              Create New File in <code className="font-mono">{currentDir || '/'}</code> on{' '}
              <code className="font-mono text-kyra-700 dark:text-cyan-300">{activeBranch}</code>
            </h3>
            <button
              type="button"
              onClick={() => setIsCreatingFile(false)}
              className="text-slate-500 hover:text-slate-800 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={newFileName}
              onChange={(e) => setNewFileName(e.target.value)}
              placeholder="filename.js or docs/guide.md"
              className="app-input py-2 font-mono text-xs"
            />
            <input
              type="text"
              value={newFileCommitMsg}
              onChange={(e) => setNewFileCommitMsg(e.target.value)}
              placeholder="Commit message (optional)"
              className="app-input py-2 text-xs"
            />
          </div>

          <textarea
            rows={7}
            value={newFileContent}
            onChange={(e) => setNewFileContent(e.target.value)}
            placeholder="// Write file contents..."
            className="app-input font-mono text-xs leading-relaxed"
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsCreatingFile(false)}
              className="app-btn-secondary py-1.5 px-3 text-xs"
            >
              Cancel
            </button>
            <button type="submit" disabled={savingFile} className="app-btn-primary py-1.5 px-4 text-xs">
              <Save className="h-3.5 w-3.5" />
              <span>{savingFile ? 'Committing...' : `Commit to ${activeBranch}`}</span>
            </button>
          </div>
        </form>
      )}

      {/* Selected File Viewer / Editor OR Directory Tree */}
      {selectedFilePath ? (
        <div className="glass-column rounded-2xl overflow-hidden">
          <div className="glass-column-header px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedFilePath(null);
                  setIsEditingFile(false);
                }}
                className="glass-control inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold"
              >
                <CornerLeftUp className="h-3.5 w-3.5" />
                <span>Back to files</span>
              </button>
              <span className="font-mono text-xs font-bold text-slate-900 dark:text-zinc-100">
                {selectedFilePath}
              </span>
              <span className="text-[11px] font-mono text-slate-500 dark:text-zinc-400">
                ({formatBytes(new Blob([fileContent]).size)})
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(fileContent);
                  setCopiedCode(true);
                  setTimeout(() => setCopiedCode(false), 1800);
                }}
                className="glass-control inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold"
              >
                {copiedCode ? <Check className="h-3.5 w-3.5 text-cyan-500" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedCode ? 'Copied' : 'Copy'}</span>
              </button>

              {canEdit && !isEditingFile && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setEditDraft(fileContent);
                      setIsEditingFile(true);
                    }}
                    className="app-btn-secondary py-1 px-2.5 text-xs"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteSelectedFile}
                    className="glass-control inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-zinc-300"
                    title="Delete file"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>

          {loadingFile ? (
            <div className="p-6 space-y-2">
              <div className="glass-skeleton h-4 w-2/3 rounded" />
              <div className="glass-skeleton h-4 w-1/2 rounded" />
              <div className="glass-skeleton h-28 w-full rounded-xl" />
            </div>
          ) : isEditingFile && canEdit ? (
            <form onSubmit={handleSaveEditedFile} className="p-4 space-y-3">
              <textarea
                rows={14}
                value={editDraft}
                onChange={(e) => setEditDraft(e.target.value)}
                className="app-input font-mono text-xs leading-relaxed"
              />
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                <input
                  type="text"
                  value={commitMessage}
                  onChange={(e) => setCommitMessage(e.target.value)}
                  placeholder={`Update ${selectedFilePath}`}
                  className="app-input py-2 text-xs flex-1"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsEditingFile(false)}
                    className="app-btn-secondary py-2 px-3 text-xs"
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={savingFile} className="app-btn-primary py-2 px-4 text-xs">
                    <Save className="h-3.5 w-3.5" />
                    <span>{savingFile ? 'Committing...' : `Commit to ${activeBranch}`}</span>
                  </button>
                </div>
              </div>
            </form>
          ) : selectedFilePath.toLowerCase().endsWith('.md') ? (
            <div className="p-5 sm:p-6">
              <MarkdownViewer content={fileContent} />
            </div>
          ) : (
            <div className="overflow-x-auto bg-white/30 dark:bg-black/30 p-4">
              <table className="w-full border-collapse font-mono text-xs leading-relaxed">
                <tbody>
                  {(fileContent || '').split('\n').map((line, i) => (
                    <tr key={i} className="hover:bg-kyra-500/10 dark:hover:bg-cyan-400/5">
                      <td className="select-none pr-4 text-right text-[11px] text-slate-400 dark:text-zinc-500 w-10 align-top">
                        {i + 1}
                      </td>
                      <td className="whitespace-pre text-slate-800 dark:text-zinc-200">{line || ' '}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* GitHub-Style File & Folder Table */
        <div className="glass-column rounded-2xl overflow-hidden">
          {/* Latest Commit Strip */}
          <div className="glass-column-header px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            {latestCommit ? (
              <>
                <div className="flex items-center gap-2.5 min-w-0">
                  {latestCommit.author?.avatar && (
                    <img
                      src={latestCommit.author.avatar}
                      alt={latestCommit.author.name}
                      className="h-5 w-5 rounded-full shrink-0"
                    />
                  )}
                  <span className="font-bold text-slate-900 dark:text-zinc-100 shrink-0">
                    {latestCommit.author?.name || 'System'}
                  </span>
                  <span className="truncate text-slate-600 dark:text-zinc-400">
                    {latestCommit.message}
                  </span>
                </div>
                <div className="flex items-center gap-2.5 shrink-0 font-mono text-[11px] text-slate-600 dark:text-zinc-400">
                  <span className="glass-badge rounded-md px-1.5 py-0.5 font-bold">
                    {latestCommit.hash?.slice(0, 7)}
                  </span>
                  <span>{formatRelativeTime(latestCommit.createdAt)}</span>
                  <span className="inline-flex items-center gap-1 font-sans font-semibold text-slate-800 dark:text-zinc-200">
                    <GitCommit className="h-3.5 w-3.5 text-kyra-700 dark:text-cyan-300" />
                    {repository?.counts?.commits || 0} commits
                  </span>
                </div>
              </>
            ) : (
              <span className="text-slate-600 dark:text-zinc-400">
                No commits recorded on <code className="font-mono">{activeBranch}</code> yet.
              </span>
            )}
          </div>

          {/* Directory Rows */}
          <div className="divide-y glass-divider">
            {currentDir && (
              <button
                type="button"
                onClick={() => {
                  const parts = currentDir.split('/');
                  parts.pop();
                  setCurrentDir(parts.join('/'));
                }}
                className="w-full px-4 py-2.5 flex items-center gap-2.5 text-left text-xs font-mono font-bold text-kyra-700 dark:text-cyan-300 glass-hover transition-colors"
              >
                <CornerLeftUp className="h-3.5 w-3.5" />
                <span>..</span>
              </button>
            )}

            {directoryEntries.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-600 dark:text-zinc-400">
                This directory is empty. {canEdit ? 'Use "Add File" or push from VS Code to populate it.' : ''}
              </div>
            ) : (
              directoryEntries.map((entry) => {
                const isMd = !entry.isDirectory && entry.displayName.toLowerCase().endsWith('.md');
                const Icon = entry.isDirectory ? Folder : isMd ? FileText : FileCode;
                return (
                  <button
                    key={entry.path}
                    type="button"
                    onClick={() => openFile(entry)}
                    className="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left text-xs glass-hover transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          entry.isDirectory
                            ? 'text-kyra-600 dark:text-cyan-300 fill-kyra-500/20 dark:fill-cyan-300/20'
                            : 'text-slate-500 dark:text-zinc-400'
                        }`}
                      />
                      <span className="font-mono font-semibold text-slate-900 dark:text-zinc-100 truncate hover:underline">
                        {entry.displayName}
                      </span>
                    </div>

                    <div className="flex items-center gap-4 shrink-0 text-[11px] text-slate-500 dark:text-zinc-400 font-mono">
                      {!entry.isDirectory && <span>{formatBytes(entry.size)}</span>}
                      {entry.lastCommitHash && (
                        <span className="hidden sm:inline">{entry.lastCommitHash.slice(0, 7)}</span>
                      )}
                      <span>{formatRelativeTime(entry.updatedAt)}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Automatic README.md Viewer (GitHub-style below the file tree) */}
      {!selectedFilePath && (
        <div className="glass-column rounded-2xl overflow-hidden">
          <div className="glass-column-header px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-zinc-100">
              <BookOpen className="h-4 w-4 text-kyra-700 dark:text-cyan-300" />
              <span className="font-mono">{readme?.name || 'README.md'}</span>
              {readme?.updatedAt && (
                <span className="text-[11px] font-normal text-slate-500 dark:text-zinc-400">
                  • Updated {formatRelativeTime(readme.updatedAt)}
                </span>
              )}
            </div>

            {canEdit && !isEditingReadme && (
              <button
                type="button"
                onClick={startEditingReadme}
                className="glass-control inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>{readme ? 'Edit README' : 'Add README'}</span>
              </button>
            )}
          </div>

          {isEditingReadme && canEdit ? (
            <form onSubmit={handleSaveReadme} className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex gap-1 glass-subpanel p-1 rounded-xl text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setReadmePreview(false)}
                    className={`px-3 py-1 rounded-lg ${!readmePreview ? 'glass-active font-bold' : ''}`}
                  >
                    Write Markdown
                  </button>
                  <button
                    type="button"
                    onClick={() => setReadmePreview(true)}
                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg ${readmePreview ? 'glass-active font-bold' : ''}`}
                  >
                    <Eye className="h-3 w-3" />
                    Preview
                  </button>
                </div>
              </div>

              {readmePreview ? (
                <div className="glass-subpanel rounded-2xl p-5 min-h-[180px]">
                  <MarkdownViewer content={readmeDraft} />
                </div>
              ) : (
                <textarea
                  rows={12}
                  value={readmeDraft}
                  onChange={(e) => setReadmeDraft(e.target.value)}
                  className="app-input font-mono text-xs leading-relaxed"
                />
              )}

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                <input
                  type="text"
                  value={readmeCommitMsg}
                  onChange={(e) => setReadmeCommitMsg(e.target.value)}
                  placeholder="docs: update README.md"
                  className="app-input py-2 text-xs flex-1"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsEditingReadme(false)}
                    className="app-btn-secondary py-2 px-3 text-xs"
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={savingFile} className="app-btn-primary py-2 px-4 text-xs">
                    <Save className="h-3.5 w-3.5" />
                    <span>{savingFile ? 'Saving...' : `Commit README to ${activeBranch}`}</span>
                  </button>
                </div>
              </div>
            </form>
          ) : readme ? (
            <div className="p-5 sm:p-7">
              <MarkdownViewer content={readme.content} />
            </div>
          ) : (
            <div className="p-7 text-center space-y-2">
              <p className="text-xs text-slate-600 dark:text-zinc-400">
                Help collaborators understand this repository by adding a <code className="font-mono">README.md</code>.
              </p>
              {canEdit && (
                <button type="button" onClick={startEditingReadme} className="app-btn-primary text-xs">
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create README.md</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
