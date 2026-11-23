import React, { useState, useEffect } from 'react';
import {
  Code2,
  Folder,
  FileCode,
  Upload,
  GitCommit,
  GitBranch,
  Copy,
  Check,
  Save
} from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { api } from '../../api';

export default function RepoExplorer() {
  const {
    activeProject,
    repoFiles,
    commits,
    refreshProjectData,
    setIsCommitModalOpen
  } = useProject();

  const [selectedFile, setSelectedFile] = useState(null);
  const [fileContent, setFileContent] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [loadingFile, setLoadingFile] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (repoFiles && repoFiles.length > 0 && !selectedFile) {
      const readme = repoFiles.find((f) => f.name.toLowerCase() === 'readme.md' && !f.isDirectory);
      const firstNonDir = repoFiles.find((f) => !f.isDirectory);
      handleSelectFile(readme || firstNonDir || repoFiles[0]);
    }
  }, [repoFiles]);

  const handleSelectFile = async (file) => {
    if (file.isDirectory) return;
    try {
      setSelectedFile(file);
      setLoadingFile(true);
      const data = await api.getRepoFileContent(activeProject.id, file.path);
      setFileContent(data.content || '');
      setIsEditing(false);
    } catch (err) {
      console.error('Failed to load file content:', err);
      setFileContent('// Error loading file content');
    } finally {
      setLoadingFile(false);
    }
  };

  const handleSaveFile = async () => {
    if (!selectedFile) return;
    try {
      setIsSaving(true);
      await api.saveRepoFile(activeProject.id, {
        path: selectedFile.path,
        content: fileContent
      });
      setIsEditing(false);
      refreshProjectData();
    } catch (err) {
      console.error('Failed to save file:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(fileContent);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  const latestCommit = commits[0];

  return (
    <div className="flex h-full flex-col p-4 sm:p-6 space-y-4 overflow-hidden">
      <div className="glass-column flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 rounded-2xl">
        <div className="flex items-center gap-3">
          <div className="glass-badge rounded-xl p-2">
            <Code2 className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100 font-mono">
                {activeProject?.repoName || 'repository'}
              </h2>
              <span className="glass-control rounded-full px-2 py-0.5 text-[10px] font-mono flex items-center gap-1">
                <GitBranch className="h-2.5 w-2.5 text-kyra-600 dark:text-sky-400" />
                main
              </span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">
              Integrated Git Repository • Connects code commits directly to task deliverables
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsCommitModalOpen(true)}
            className="app-btn-primary rounded-xl px-3.5 py-2 text-xs"
          >
            <GitCommit className="h-3.5 w-3.5" />
            <span>New Commit / Upload</span>
          </button>
        </div>
      </div>

      {latestCommit && (
        <div className="glass-card-surface flex items-center justify-between rounded-xl px-4 py-2.5 text-xs text-slate-700 dark:text-zinc-300">
          <div className="flex items-center gap-2.5 truncate">
            {latestCommit.author && (
              <img
                src={latestCommit.author.avatar}
                alt={latestCommit.author.name}
                className="h-5 w-5 rounded-full object-cover ring-1 ring-white/80 dark:ring-white/20"
              />
            )}
            <span className="font-semibold text-slate-900 dark:text-zinc-100 truncate">{latestCommit.author?.name || 'Dev'}</span>
            <span className="text-slate-600 dark:text-zinc-400 truncate">{latestCommit.message}</span>
          </div>

          <div className="flex items-center gap-3 shrink-0 text-[11px] font-mono">
            <span className="glass-badge rounded px-1.5 py-0.5 font-bold">
              {latestCommit.hash}
            </span>
            <span className="text-slate-600 dark:text-zinc-400 hidden sm:inline">
              {new Date(latestCommit.createdAt).toLocaleDateString()}
            </span>
          </div>
        </div>
      )}

      <div className="grid flex-1 grid-cols-1 lg:grid-cols-12 gap-4 min-h-[450px] overflow-hidden">
        {/* Left: File Tree */}
        <div className="lg:col-span-4 glass-column rounded-2xl p-3 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between pb-2 mb-2 border-b glass-divider px-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-zinc-400">
              Files ({repoFiles.length})
            </span>
            <button
              onClick={() => setIsCommitModalOpen(true)}
              className="text-[11px] text-kyra-700 dark:text-sky-400 hover:underline flex items-center gap-1 font-semibold"
            >
              <Upload className="h-3 w-3" />
              <span>Upload</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto space-y-1">
            {repoFiles.map((file) => {
              const isSelected = selectedFile?.id === file.id;
              return (
                <button
                  key={file.id}
                  onClick={() => handleSelectFile(file)}
                  className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition-all duration-200 ${
                    isSelected
                      ? 'glass-active font-semibold'
                      : 'text-slate-700 dark:text-zinc-300 glass-hover border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    {file.isDirectory ? (
                      <Folder className="h-4 w-4 text-kyra-600 dark:text-sky-400 shrink-0" />
                    ) : (
                      <FileCode className="h-4 w-4 text-kyra-700 dark:text-sky-400 shrink-0" />
                    )}
                    <span className="truncate font-mono text-[11px]">{file.path}</span>
                  </div>

                  <div className="flex items-center gap-2 text-[10px] text-slate-600 dark:text-zinc-400 font-mono shrink-0">
                    {file.lastCommitHash && (
                      <span className="glass-badge rounded px-1 py-0.5 font-semibold">
                        {file.lastCommitHash}
                      </span>
                    )}
                    <span>{file.size ? `${file.size} B` : ''}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Code Viewer & Editor */}
        <div className="lg:col-span-8 glass-card-surface rounded-2xl flex flex-col overflow-hidden">
          <div className="glass-column-header flex items-center justify-between px-4 py-2.5">
            <div className="flex items-center gap-2 font-mono text-xs text-slate-900 dark:text-zinc-100 font-semibold">
              <FileCode className="h-4 w-4 text-kyra-700 dark:text-sky-400" />
              <span>{selectedFile?.path || 'Select a file'}</span>
              {isEditing && (
                <span className="glass-badge rounded px-1.5 py-0.5 text-[10px] font-sans font-bold">
                  Editing
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleCopyCode}
                className="glass-control flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium"
                title="Copy code"
              >
                {isCopied ? (
                  <>
                    <Check className="h-3 w-3 text-kyra-700 dark:text-sky-400" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>

              {isEditing ? (
                <button
                  onClick={handleSaveFile}
                  disabled={isSaving}
                  className="app-btn-primary rounded-lg px-3 py-1 text-[11px]"
                >
                  <Save className="h-3 w-3" />
                  <span>{isSaving ? 'Saving...' : 'Save File'}</span>
                </button>
              ) : (
                <button
                  onClick={() => setIsEditing(true)}
                  className="glass-control rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                >
                  <span>Edit in Browser</span>
                </button>
              )}
            </div>
          </div>

          <div className="relative flex-1 overflow-auto p-4 font-mono text-xs text-slate-900 dark:text-zinc-200 glass-subpanel border-0">
            {loadingFile ? (
              <div className="flex h-full items-center justify-center text-slate-600 dark:text-zinc-400">
                Loading file contents...
              </div>
            ) : isEditing ? (
              <textarea
                value={fileContent}
                onChange={(e) => setFileContent(e.target.value)}
                className="h-full w-full bg-transparent font-mono text-xs text-slate-900 dark:text-zinc-100 focus:outline-none resize-none leading-relaxed"
                spellCheck="false"
              />
            ) : (
              <pre className="overflow-x-auto leading-relaxed whitespace-pre font-mono">
                {fileContent.split('\n').map((line, idx) => (
                  <div key={idx} className="flex glass-hover rounded px-1">
                    <span className="w-8 shrink-0 select-none text-slate-600 dark:text-zinc-400 text-right pr-3">
                      {idx + 1}
                    </span>
                    <span className="flex-1 text-slate-900 dark:text-zinc-200">{line}</span>
                  </div>
                ))}
              </pre>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
