import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  FileCode2,
  FolderOpen,
  ChevronDown,
  FolderCheck,
} from 'lucide-react';
import { useWorkspace, useProjectActions } from '../../context/ProjectContext';
import {
  readDirectoryHandleFiles,
  normalizeFileListSelection,
  readFileHandles,
} from '../../utils/localWorkspacePicker';

export default function FileMenuDropdown() {
  const { connectedWorkspace } = useWorkspace();
  const { connectLocalWorkspaceFiles } = useProjectActions();
  const [isOpen, setIsOpen] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0 });

  const triggerRef = useRef(null);
  const closeTimerRef = useRef(null);
  const fileInputRef = useRef(null);
  const folderInputRef = useRef(null);

  useEffect(() => {
    if (folderInputRef.current) {
      folderInputRef.current.webkitdirectory = true;
      folderInputRef.current.directory = true;
    }
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const updateMenuPosition = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    setMenuPos({ top: rect.bottom + 8, left: rect.left });
  };

  const handleMouseEnter = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    updateMenuPosition();
    setIsOpen(true);
  };

  const handleMouseLeave = () => {
    closeTimerRef.current = setTimeout(() => {
      setIsOpen(false);
    }, 170);
  };

  const handleOpenFileClick = async () => {
    setIsOpen(false);
    const canUseNative =
      typeof window.showOpenFilePicker === 'function' && window.self === window.top;

    if (canUseNative) {
      try {
        const handles = await window.showOpenFilePicker({ multiple: true });
        setIsImporting(true);
        const { workspaceName, files } = await readFileHandles(handles);
        await connectLocalWorkspaceFiles({
          workspaceName,
          source: 'local-file',
          files,
          replace: false,
        });
      } catch (err) {
        if (err?.name !== 'AbortError') {
          fileInputRef.current?.click();
        }
      } finally {
        setIsImporting(false);
      }
      return;
    }

    fileInputRef.current?.click();
  };

  const handleOpenFolderClick = async () => {
    setIsOpen(false);
    const canUseNative =
      typeof window.showDirectoryPicker === 'function' && window.self === window.top;

    if (canUseNative) {
      try {
        const dirHandle = await window.showDirectoryPicker({ mode: 'read' });
        setIsImporting(true);
        const { workspaceName, files } = await readDirectoryHandleFiles(dirHandle);
        await connectLocalWorkspaceFiles({
          workspaceName,
          source: 'local-folder',
          files,
          replace: true,
        });
      } catch (err) {
        if (err?.name !== 'AbortError') {
          folderInputRef.current?.click();
        }
      } finally {
        setIsImporting(false);
      }
      return;
    }

    folderInputRef.current?.click();
  };

  const handleInputFilesChange = async (e, isFolder) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    try {
      setIsImporting(true);
      const { workspaceName, files } = await normalizeFileListSelection(fileList, isFolder);
      await connectLocalWorkspaceFiles({
        workspaceName,
        source: isFolder ? 'local-folder' : 'local-file',
        files,
        replace: isFolder,
      });
    } finally {
      setIsImporting(false);
      e.target.value = '';
    }
  };

  return (
    <>
      <div
        className="relative"
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        <button
          ref={triggerRef}
          type="button"
          onClick={() => {
            updateMenuPosition();
            setIsOpen((prev) => !prev);
          }}
          className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-all duration-200 ${
            isOpen || connectedWorkspace
              ? 'glass-active'
              : 'glass-control text-slate-800 dark:text-zinc-200'
          }`}
          title={
            connectedWorkspace
              ? `Connected: ${connectedWorkspace.name}`
              : 'Open local files or folder'
          }
          aria-haspopup="menu"
          aria-expanded={isOpen}
        >
          <FolderOpen className="h-3.5 w-3.5 text-kyra-600 dark:text-cyan-300 shrink-0" />
          <span>{isImporting ? 'Linking...' : 'File'}</span>
          {connectedWorkspace && (
            <span className="hidden md:inline-block h-1.5 w-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.85)]" />
          )}
          <ChevronDown
            className={`h-3 w-3 text-slate-500 dark:text-zinc-400 transition-transform duration-200 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {/* Hidden local pickers for cross-browser / iframe fallback */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          onChange={(e) => handleInputFilesChange(e, false)}
          className="hidden"
          aria-hidden="true"
        />
        <input
          ref={folderInputRef}
          type="file"
          multiple
          onChange={(e) => handleInputFilesChange(e, true)}
          className="hidden"
          aria-hidden="true"
        />
      </div>

      {isOpen &&
        createPortal(
          <div
            role="menu"
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            style={{
              top: menuPos.top,
              left: menuPos.left,
              transformOrigin: 'top left',
            }}
            className="glass-dropdown fixed z-[99999] w-64 p-2 space-y-1 animate-spring-pop"
          >
            <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-zinc-400">
              Local Workspace
            </p>

            <button
              type="button"
              role="menuitem"
              onClick={handleOpenFileClick}
              className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs text-slate-800 dark:text-zinc-200 glass-hover hover:shadow-[0_0_16px_rgba(103,232,249,0.22)] transition-all"
            >
              <div className="glass-badge flex h-7 w-7 items-center justify-center rounded-lg shrink-0">
                <FileCode2 className="h-3.5 w-3.5 text-kyra-700 dark:text-cyan-300" />
              </div>
              <div className="min-w-0">
                <p className="font-semibold leading-tight">Open File</p>
                <p className="text-[10px] text-slate-600 dark:text-zinc-400 truncate">
                  Add file(s) to Project Files
                </p>
              </div>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={handleOpenFolderClick}
              className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs text-slate-800 dark:text-zinc-200 glass-hover hover:shadow-[0_0_16px_rgba(103,232,249,0.22)] transition-all"
            >
              <div className="glass-badge flex h-7 w-7 items-center justify-center rounded-lg shrink-0">
                <FolderOpen className="h-3.5 w-3.5 text-kyra-700 dark:text-cyan-300" />
              </div>
              <div className="min-w-0">
                <p className="font-semibold leading-tight">Open Folder</p>
                <p className="text-[10px] text-slate-600 dark:text-zinc-400 truncate">
                  Connect local directory tree
                </p>
              </div>
            </button>

            {connectedWorkspace && (
              <div className="mt-1 pt-1.5 border-t glass-divider">
                <div className="glass-subpanel flex items-center gap-2 rounded-xl px-2.5 py-2 text-[10px]">
                  <FolderCheck className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-800 dark:text-zinc-200 truncate">
                      {connectedWorkspace.name}
                    </p>
                    <p className="text-slate-600 dark:text-zinc-400 font-mono">
                      {connectedWorkspace.fileCount} files synced
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
