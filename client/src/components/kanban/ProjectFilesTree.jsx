import React, { useMemo, useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Folder,
  FolderOpen,
  FileCode2,
  ChevronRight,
  ChevronDown,
  Link2,
  X,
  PanelRightClose,
  Search,
} from 'lucide-react';

function buildFileTree(files = []) {
  const root = { name: 'root', path: '', isDirectory: true, children: {} };

  files.forEach((file) => {
    if (!file?.path) return;
    const cleanPath = String(file.path).replace(/^\/+/, '');
    const parts = cleanPath.split('/').filter(Boolean);
    if (parts.length === 0) return;

    let current = root;
    parts.forEach((segment, idx) => {
      const isLast = idx === parts.length - 1;
      const currentPath = parts.slice(0, idx + 1).join('/');
      if (!current.children[segment]) {
        current.children[segment] = {
          name: segment,
          path: currentPath,
          isDirectory: isLast ? Boolean(file.isDirectory) : true,
          file: isLast && !file.isDirectory ? file : null,
          children: {},
        };
      } else if (isLast && !file.isDirectory) {
        current.children[segment].isDirectory = false;
        current.children[segment].file = file;
      }
      current = current.children[segment];
    });
  });

  function sortNodes(nodeMap) {
    return Object.values(nodeMap)
      .sort((a, b) => {
        if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
        return a.name.localeCompare(b.name);
      })
      .map((node) => ({
        ...node,
        childList: sortNodes(node.children),
      }));
  }

  return sortNodes(root.children);
}

export default function ProjectFilesTree({
  repoFiles = [],
  tasks = [],
  connectedWorkspace,
  taskFileLinks = {},
  connectingTaskId = null,
  snappedFilePath = null,
  isWireDragging = false,
  onToggleFileLink,
  onDisconnectFile,
  onCollapse,
  onTreeLayoutChange,
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [collapsedFolders, setCollapsedFolders] = useState({});

  const filteredFiles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return repoFiles;
    return repoFiles.filter((f) => f.path?.toLowerCase().includes(q));
  }, [repoFiles, searchTerm]);

  const treeNodes = useMemo(() => buildFileTree(filteredFiles), [filteredFiles]);

  // Reverse map: filePath -> linked Task objects
  const fileToTasksMap = useMemo(() => {
    const taskById = new Map(tasks.map((t) => [t.id, t]));
    const reverse = {};
    Object.entries(taskFileLinks).forEach(([taskId, paths]) => {
      const task = taskById.get(taskId);
      if (!task || !Array.isArray(paths)) return;
      paths.forEach((p) => {
        if (!reverse[p]) reverse[p] = [];
        reverse[p].push(task);
      });
    });
    return reverse;
  }, [tasks, taskFileLinks]);

  const activeLinkedSet = useMemo(
    () => new Set(connectingTaskId ? taskFileLinks[connectingTaskId] || [] : []),
    [connectingTaskId, taskFileLinks]
  );

  // Auto-expand ancestor folders for files linked to active task so endpoints stay visible
  useEffect(() => {
    if (!connectingTaskId) return;
    const paths = taskFileLinks[connectingTaskId] || [];
    if (paths.length === 0) return;
    setCollapsedFolders((prev) => {
      let changed = false;
      const next = { ...prev };
      paths.forEach((p) => {
        const parts = p.split('/');
        for (let i = 1; i < parts.length; i++) {
          const folderPath = parts.slice(0, i).join('/');
          if (next[folderPath]) {
            delete next[folderPath];
            changed = true;
          }
        }
      });
      return changed ? next : prev;
    });
  }, [connectingTaskId, taskFileLinks]);

  useEffect(() => {
    onTreeLayoutChange?.();
  }, [collapsedFolders, searchTerm, repoFiles.length, onTreeLayoutChange]);

  const toggleFolder = (path) => {
    setCollapsedFolders((prev) => ({ ...prev, [path]: !prev[path] }));
  };

  const renderNode = (node, depth = 0) => {
    if (node.isDirectory) {
      const isExpanded = !collapsedFolders[node.path];
      return (
        <div key={node.path}>
          <button
            type="button"
            onClick={() => toggleFolder(node.path)}
            style={{ paddingLeft: `${8 + depth * 12}px` }}
            className="flex w-full items-center gap-1.5 rounded-lg py-1.5 pr-2 text-left text-[11px] font-medium text-slate-700 dark:text-zinc-300 glass-hover transition-colors"
          >
            {isExpanded ? (
              <ChevronDown className="h-3 w-3 text-slate-600 dark:text-zinc-400 shrink-0" />
            ) : (
              <ChevronRight className="h-3 w-3 text-slate-600 dark:text-zinc-400 shrink-0" />
            )}
            {isExpanded ? (
              <FolderOpen className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300 shrink-0" />
            ) : (
              <Folder className="h-3.5 w-3.5 text-kyra-600 dark:text-sky-400 shrink-0" />
            )}
            <span className="truncate font-mono">{node.name}</span>
          </button>

          {isExpanded && node.childList.length > 0 && (
            <div className="space-y-0.5">
              {node.childList.map((child) => renderNode(child, depth + 1))}
            </div>
          )}
        </div>
      );
    }

    const linkedTasks = fileToTasksMap[node.path] || [];
    const isLinkedToActive = activeLinkedSet.has(node.path);
    const isSnapped = snappedFilePath === node.path;

    return (
      <div
        key={node.path}
        data-file-path={node.path}
        onClick={() => {
          if (connectingTaskId) {
            onToggleFileLink?.(connectingTaskId, node.path);
          }
        }}
        style={{ paddingLeft: `${10 + depth * 12}px` }}
        className={`group relative flex items-center justify-between gap-2 rounded-xl py-1.5 pr-2 text-[11px] transition-all duration-200 ${
          connectingTaskId ? 'cursor-pointer' : ''
        } ${
          isSnapped
            ? 'glass-active ring-1 ring-cyan-400/80 shadow-[0_0_20px_rgba(34,211,238,0.38)] scale-[1.015]'
            : isLinkedToActive
            ? 'glass-active ring-1 ring-cyan-400/50 shadow-[0_0_14px_rgba(34,211,238,0.22)]'
            : 'text-slate-700 dark:text-zinc-300 glass-hover border border-transparent'
        }`}
      >
        {/* Left Target Anchor Port for SVG Bezier Snap */}
        <span
          data-file-port={node.path}
          className={`flex h-3 w-3 shrink-0 items-center justify-center rounded-full transition-all duration-200 ${
            isSnapped
              ? 'bg-cyan-400 scale-125 shadow-[0_0_12px_rgba(34,211,238,0.95)] ring-2 ring-white dark:ring-zinc-900'
              : isLinkedToActive
              ? 'bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.85)]'
              : connectingTaskId && isWireDragging
              ? 'border border-cyan-400/75 bg-cyan-200/50 dark:bg-cyan-500/20 shadow-[0_0_8px_rgba(34,211,238,0.45)]'
              : linkedTasks.length > 0
              ? 'bg-kyra-400/70 dark:bg-cyan-400/60'
              : 'border border-slate-400/40 dark:border-zinc-500/40 bg-white/40 dark:bg-white/5 opacity-60 group-hover:opacity-100'
          }`}
        />

        <div className="flex flex-1 items-center gap-1.5 min-w-0">
          <FileCode2
            className={`h-3.5 w-3.5 shrink-0 ${
              isSnapped || isLinkedToActive
                ? 'text-cyan-600 dark:text-cyan-300'
                : 'text-kyra-600 dark:text-sky-400'
            }`}
          />
          <span className="truncate font-mono text-[11px]" title={node.path}>
            {node.name}
          </span>
        </div>

        {/* Linked Task Badges & Uncouple Button */}
        <div className="flex items-center gap-1 shrink-0">
          {linkedTasks.slice(0, 2).map((lt) => (
            <span
              key={lt.id}
              className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[9px] font-mono font-bold ${
                lt.id === connectingTaskId
                  ? 'bg-cyan-400/25 text-kyra-950 dark:text-cyan-200 border border-cyan-400/50'
                  : 'glass-badge'
              }`}
              title={`Linked to ${lt.key}: ${lt.title}`}
            >
              {lt.key}
              {lt.id === connectingTaskId && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDisconnectFile?.(lt.id, node.path);
                  }}
                  className="ml-0.5 rounded hover:bg-cyan-400/30 p-0.2"
                  title="Disconnect file"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              )}
            </span>
          ))}
          {linkedTasks.length > 2 && (
            <span className="glass-badge rounded px-1 py-0.5 text-[9px] font-mono font-bold">
              +{linkedTasks.length - 2}
            </span>
          )}
        </div>
      </div>
    );
  };

  const fileCount = repoFiles.filter((f) => !f.isDirectory).length;

  return (
    <motion.aside
      initial={{ opacity: 0, x: 18 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 18 }}
      transition={{ type: 'spring', stiffness: 360, damping: 28 }}
      className={`glass-column relative z-20 flex w-72 xl:w-80 shrink-0 flex-col rounded-2xl overflow-hidden transition-all duration-200 ${
        connectingTaskId
          ? 'ring-1 ring-cyan-400/45 shadow-[0_0_26px_rgba(34,211,238,0.14)]'
          : ''
      }`}
    >
      {/* Header */}
      <div className="glass-column-header flex items-center justify-between px-3.5 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-[11px] tracking-wider uppercase text-slate-800 dark:text-zinc-100">
              PROJECT FILES
            </h3>
            <span className="glass-badge rounded-full px-1.5 py-0.5 text-[10px] font-bold font-mono">
              {fileCount}
            </span>
          </div>
          <p className="text-[10px] text-slate-600 dark:text-zinc-400 font-mono truncate mt-0.5">
            {connectedWorkspace ? `Local: ${connectedWorkspace.name}` : 'Repository workspace'}
          </p>
        </div>

        <button
          type="button"
          onClick={onCollapse}
          className="rounded-lg p-1 text-slate-600 dark:text-zinc-400 glass-hover hover:text-slate-900 dark:hover:text-white transition-all"
          title="Hide Project Files"
        >
          <PanelRightClose className="h-4 w-4" />
        </button>
      </div>

      {/* Filter input */}
      <div className="px-3 pt-2.5 pb-1.5">
        <div className="relative">
          <Search className="absolute left-2.5 top-2 h-3 w-3 text-slate-600 dark:text-zinc-400" />
          <input
            type="text"
            placeholder="Filter project files..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="app-input rounded-xl py-1.5 pl-7 pr-2.5 text-[11px]"
          />
        </div>
      </div>

      {/* Scrollable File Tree */}
      <div
        onScroll={() => onTreeLayoutChange?.()}
        className={`flex-1 overflow-y-auto px-2 pt-1 space-y-0.5 ${connectingTaskId ? 'pb-14' : 'pb-3'}`}
      >
        {treeNodes.length === 0 ? (
          <div className="glass-subpanel m-2 flex h-36 flex-col items-center justify-center rounded-xl border-dashed p-4 text-center">
            <p className="text-xs font-medium text-slate-700 dark:text-zinc-300">No files loaded</p>
            <p className="text-[10px] text-slate-600 dark:text-zinc-400 mt-1">
              Use File → Open Folder in the top navbar to connect a directory.
            </p>
          </div>
        ) : (
          treeNodes.map((node) => renderNode(node, 0))
        )}
      </div>
      {/* Connection-mode hint floats over the bottom edge: inserting it inline would
          push every file row (and its wire port) down mid-drag. */}
      <AnimatePresence>
        {connectingTaskId && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="pointer-events-none absolute inset-x-3 bottom-3 z-10"
            role="status"
          >
            <div className="glass-dropdown flex items-center gap-2 !rounded-xl border-cyan-400/40 px-2.5 py-1.5 text-[10px] font-medium text-slate-800 dark:text-cyan-100 shadow-[0_0_14px_rgba(34,211,238,0.2)]">
              <Link2 className="h-3 w-3 text-cyan-700 dark:text-cyan-300 shrink-0" />
              <span>
                {isWireDragging
                  ? 'Drop onto a file port to couple'
                  : 'Snap cyan wire or click files to couple'}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.aside>
  );
}
