import React, { memo, useEffect, useRef } from 'react';
import { motion, useAnimationControls } from 'framer-motion';
import {
  CheckCircle2,
  Clock,
  GitCommit,
  CheckSquare,
  Sparkles,
  UploadCloud,
  ChevronRight,
  BookOpen,
  Bug,
  ClipboardList,
  Zap,
  FileText,
  Link2,
  OctagonAlert,
  Maximize2,
} from 'lucide-react';
import TiltCard from '../common/TiltCard';
import { useProjectActions } from '../../context/ProjectContext';

const CARD_CONTENT = (
  task,
  currentType,
  priorityColors,
  completedSubtasks,
  totalSubtasks,
  latestCommit,
  nextStatus,
  onStatusChange,
  openCommitModalWithTask,
  setSelectedTask,
  linkedFilesCount,
  isConnecting,
  blockerCount
) => {
  const TypeIcon = currentType.Icon;

  return (
    <>
      {/* Header: Key, Type, Priority */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold border ${currentType.bg}`}
            title={`Issue Type: ${currentType.label}`}
          >
            <TypeIcon className="h-2.5 w-2.5 shrink-0" />
            <span className="hidden sm:inline font-mono">{currentType.label}</span>
          </span>
          <span className="text-[11px] font-mono font-bold text-slate-700 dark:text-zinc-300 truncate">
            {task.key}
          </span>
          {task.storyPoints ? (
            <span className="glass-badge shrink-0 rounded px-1.5 py-0.2 text-[10px] font-bold" title="Story Points">
              {task.storyPoints}p
            </span>
          ) : null}
        </div>

        <span
          className={`rounded-md border px-2 py-0.5 text-[10px] uppercase tracking-wider shrink-0 ${
            priorityColors[task.priority] || priorityColors.MEDIUM
          }`}
        >
          {task.priority}
        </span>
      </div>

      {/* Task Title */}
      <h3 className="text-xs font-bold text-slate-900 dark:text-zinc-100 group-hover:text-kyra-700 dark:group-hover:text-sky-300 transition-colors line-clamp-2 mb-1.5 leading-relaxed">
        {task.title}
      </h3>

      {/* Description Snippet */}
      {task.description && (
        <p className="text-[11px] text-slate-600 dark:text-zinc-400 line-clamp-2 mb-2.5 leading-snug">
          {task.description}
        </p>
      )}

      {blockerCount > 0 && (
        <div className="mb-2 mr-1.5 inline-flex items-center gap-1 rounded-lg border border-slate-500/40 bg-slate-900/10 dark:bg-white/10 px-2 py-0.5 text-[10px] font-bold text-slate-900 dark:text-zinc-100">
          <OctagonAlert className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>Blocked{blockerCount > 1 ? ` ×${blockerCount}` : ''}</span>
        </div>
      )}

      {/* Linked Files Multi-Coupling Pill */}
      {linkedFilesCount > 0 && (
        <div
          className={`mb-2 inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[10px] font-mono font-semibold transition-all ${
            isConnecting
              ? 'border-cyan-400/65 bg-cyan-400/20 text-kyra-950 dark:text-cyan-200 shadow-[0_0_12px_rgba(34,211,238,0.28)]'
              : 'border-cyan-400/35 bg-cyan-200/30 dark:bg-cyan-500/12 text-kyra-800 dark:text-cyan-300'
          }`}
        >
          <Link2 className="h-3 w-3 text-cyan-600 dark:text-cyan-300 shrink-0" />
          <span>
            {linkedFilesCount} linked {linkedFilesCount === 1 ? 'file' : 'files'}
          </span>
        </div>
      )}

      {/* Linked Commit Badge */}
      {latestCommit && (
        <div className="glass-subpanel mb-2.5 flex items-center gap-1.5 rounded-lg px-2 py-1 text-[10px] text-slate-800 dark:text-zinc-200">
          <GitCommit className="h-3 w-3 text-kyra-700 dark:text-sky-400 shrink-0" />
          <span className="font-mono font-bold text-kyra-800 dark:text-sky-300">{latestCommit.hash}</span>
          <span className="truncate text-slate-600 dark:text-zinc-400">{latestCommit.message}</span>
        </div>
      )}

      {/* Task Deadline Badge */}
      {task.dueDate && (
        <div className="mb-2.5 flex items-center gap-1.5 text-[10px]">
          {(() => {
            let due = null;
            try {
              due = new Date(task.dueDate);
              if (isNaN(due.getTime())) due = null;
            } catch {
              due = null;
            }
            if (!due) return null;

            const now = new Date();
            const diffDays = Math.ceil((due - now) / (1000 * 60 * 60 * 24));
            const isDone = task.status === 'DONE';

            if (isDone) {
              return (
                <span className="flex items-center gap-1 text-sky-800 dark:text-sky-300 font-mono font-semibold">
                  <CheckCircle2 className="h-3 w-3 text-sky-600 dark:text-sky-400" />
                  <span>Completed</span>
                </span>
              );
            }
            if (diffDays < 0) {
              return (
                <span className="flex items-center gap-1 rounded-md bg-kyra-900/12 text-kyra-950 border border-kyra-800/25 dark:bg-sky-500/15 dark:text-sky-200 dark:border-sky-400/30 px-2 py-0.5 font-mono font-bold">
                  <Clock className="h-3 w-3 text-kyra-800 dark:text-sky-300" />
                  <span>Overdue ({Math.abs(diffDays)}d)</span>
                </span>
              );
            }
            if (diffDays === 0) {
              return (
                <span className="flex items-center gap-1 rounded-md bg-sky-500/20 text-sky-950 border border-sky-400/40 dark:bg-sky-500/20 dark:text-sky-200 dark:border-sky-400/35 px-2 py-0.5 font-mono font-bold">
                  <Clock className="h-3 w-3 text-sky-800 dark:text-sky-300" />
                  <span>Due Today</span>
                </span>
              );
            }
            return (
              <span className="glass-subpanel flex items-center gap-1 rounded-md text-slate-700 dark:text-zinc-300 px-2 py-0.5 font-mono">
                <Clock className="h-3 w-3 text-slate-600 dark:text-zinc-400" />
                <span>Due in {diffDays}d</span>
              </span>
            );
          })()}
        </div>
      )}

      {/* Footer */}
      <div className="flex items-center justify-between gap-1.5 pt-2 border-t glass-divider text-[11px] text-slate-600 dark:text-zinc-400">
        {/* Left side gives way in narrow columns so the assignee avatar is never clipped. */}
        <div className="flex min-w-0 items-center gap-2.5 overflow-hidden">
          {totalSubtasks > 0 && (
            <div className="flex items-center gap-1 text-[10px] font-medium" title={`${completedSubtasks}/${totalSubtasks} subtasks completed`}>
              <CheckSquare className="h-3 w-3 text-kyra-600 dark:text-sky-400" />
              <span>{completedSubtasks}/{totalSubtasks}</span>
            </div>
          )}

          {task.status !== 'DONE' && (
            <button
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                openCommitModalWithTask(task);
              }}
              className="flex min-w-0 items-center gap-1 rounded p-0.5 text-[10px] text-kyra-700 dark:text-sky-400 hover:text-kyra-900 dark:hover:text-sky-300 transition-colors font-semibold"
              title="Upload code / commit to mark this task done"
              aria-label="Commit code for this task"
            >
              <UploadCloud className="h-3.5 w-3.5 shrink-0" />
            </button>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              setSelectedTask(task);
            }}
            className="rounded-lg p-1 text-slate-600 dark:text-zinc-400 glass-hover hover:text-slate-900 dark:hover:text-white transition-all"
            title="Open task details"
          >
            <Maximize2 className="h-3 w-3" />
          </button>

          {nextStatus && onStatusChange && (
            <button
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                if (onStatusChange) onStatusChange(task.id, nextStatus);
              }}
              className="rounded-lg p-1 text-slate-600 dark:text-zinc-400 glass-hover hover:text-slate-900 dark:hover:text-white transition-all active:scale-90"
              title={`Move to ${nextStatus.replace('_', ' ')}`}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          )}

          {task.assignee ? (
            <img
              src={task.assignee.avatar}
              alt={task.assignee.name}
              title={`Assigned to ${task.assignee.name}`}
              className="h-6 w-6 rounded-full object-cover ring-1 ring-white/80 dark:ring-white/20 shadow-xs"
            />
          ) : (
            <div
              className="glass-badge h-6 w-6 rounded-full flex items-center justify-center text-[10px] font-semibold"
              title="Unassigned"
            >
              ?
            </div>
          )}
        </div>
      </div>
    </>
  );
};

function TaskCard({
  task,
  onStatusChange,
  isDragging = false,
  isOverlay = false,
  settleKey = 0,
  isConnecting = false,
  linkedFilesCount = 0,
  blockerCount = 0,
  isWireDragging = false,
  onToggleConnectionMode,
  onStartWireDrag,
  onHoverTask,
}) {
  const { setSelectedTask, openCommitModalWithTask } = useProjectActions();
  const controls = useAnimationControls();
  const lastHandledSettleRef = useRef(0);

  useEffect(() => {
    if (!settleKey || isDragging || isOverlay || lastHandledSettleRef.current === settleKey) {
      return;
    }
    lastHandledSettleRef.current = settleKey;
    controls.start({
      scaleX: [1.036, 0.978, 1.014, 0.995, 1],
      scaleY: [0.958, 1.024, 0.988, 1.005, 1],
      y: [3, -3.5, 1.2, -0.4, 0],
      rotateZ: [0.25, -0.9, 0.45, -0.15, 0],
      transition: {
        duration: 0.56,
        times: [0, 0.28, 0.56, 0.8, 1],
        ease: [0.22, 1, 0.36, 1],
      },
    });
  }, [settleKey, isDragging, isOverlay, controls]);

  const priorityColors = {
    URGENT: 'bg-kyra-900/15 text-kyra-950 border-kyra-800/30 dark:bg-sky-500/20 dark:text-sky-200 dark:border-sky-400/35 font-bold',
    HIGH:   'bg-kyra-500/20 text-kyra-900 border-kyra-400/45 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-400/25 font-bold',
    MEDIUM: 'bg-kyra-200/60 text-kyra-900 border-kyra-300/70 dark:bg-white/[0.08] dark:text-zinc-200 dark:border-white/15 font-semibold',
    LOW:    'bg-sky-100/50 text-slate-700 border-sky-200/70 dark:bg-white/[0.05] dark:text-zinc-400 dark:border-white/10 font-medium'
  };

  const typeMeta = {
    STORY:   { Icon: BookOpen,      label: 'Story',   bg: 'bg-sky-200/50 text-sky-950 border-sky-300/60 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-400/25' },
    BUG:     { Icon: Bug,           label: 'Bug',     bg: 'bg-kyra-900/12 text-kyra-950 border-kyra-800/25 dark:bg-sky-500/20 dark:text-sky-200 dark:border-sky-400/30' },
    TASK:    { Icon: ClipboardList, label: 'Task',    bg: 'bg-sky-100/65 text-slate-800 border-sky-200/75 dark:bg-white/[0.07] dark:text-zinc-300 dark:border-white/15' },
    FEATURE: { Icon: Sparkles,      label: 'Feature', bg: 'bg-kyra-100/80 text-kyra-900 border-kyra-200/80 dark:bg-sky-400/15 dark:text-sky-300 dark:border-sky-400/25' },
    EPIC:    { Icon: Zap,           label: 'Epic',    bg: 'bg-sky-200/65 text-sky-950 border-sky-300/60 dark:bg-sky-500/20 dark:text-sky-200 dark:border-sky-400/30' },
    DOCS:    { Icon: FileText,      label: 'Docs',    bg: 'bg-sky-100/55 text-slate-700 border-sky-200/70 dark:bg-white/[0.06] dark:text-zinc-400 dark:border-white/10' }
  };

  const currentType = typeMeta[task.type] || typeMeta.TASK;
  const completedSubtasks = (task.subtasks || []).filter((s) => s.completed).length;
  const totalSubtasks = (task.subtasks || []).length;
  const latestCommit = (task.commits || [])[0];

  const getNextStatus = (current) => {
    switch (current) {
      case 'TODO': return 'IN_PROGRESS';
      case 'IN_PROGRESS': return 'REVIEW';
      case 'REVIEW': return 'DONE';
      default: return null;
    }
  };

  const nextStatus = getNextStatus(task.status);
  const body = CARD_CONTENT(
    task,
    currentType,
    priorityColors,
    completedSubtasks,
    totalSubtasks,
    latestCommit,
    nextStatus,
    onStatusChange,
    openCommitModalWithTask,
    setSelectedTask,
    linkedFilesCount,
    isConnecting,
    blockerCount
  );

  // Translucent frosted cavity placeholder while card is lifted in DragOverlay
  if (isDragging) {
    return (
      <div className="kanban-slot-placeholder relative rounded-xl p-3.5 mb-2.5 overflow-hidden transition-all duration-200">
        <div className="pointer-events-none opacity-0 select-none" aria-hidden="true">
          {body}
        </div>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1">
          <div className="h-1.5 w-10 rounded-full bg-kyra-500/35 dark:bg-sky-400/35 animate-pulse" />
          <span className="text-[10px] font-mono font-semibold text-kyra-800/75 dark:text-sky-300/80">
            {task.key}
          </span>
        </div>
      </div>
    );
  }

  return (
    <motion.div
      animate={controls}
      whileTap={!isOverlay ? { scale: 0.984 } : undefined}
      style={{ transformOrigin: 'center center' }}
      className="relative"
      onMouseEnter={() => {
        if (!isOverlay) onHoverTask?.(task.id);
      }}
      onMouseLeave={() => {
        if (!isOverlay) onHoverTask?.(null);
      }}
    >
      <TiltCard
        data-task-card-id={!isOverlay ? task.id : undefined}
        maxTilt={5}
        disabled={isOverlay || isWireDragging}
        onClick={() => {
          if (isOverlay) return;
          if (onToggleConnectionMode) {
            onToggleConnectionMode(task);
          } else {
            setSelectedTask(task);
          }
        }}
        onDoubleClick={(e) => {
          if (isOverlay) return;
          e.stopPropagation();
          setSelectedTask(task);
        }}
        className={`glass-card-surface group rounded-xl p-3.5 mb-2.5 ${
          isOverlay
            ? 'kanban-card-overlay cursor-grabbing select-none'
            : isConnecting
            ? 'ring-2 ring-cyan-400/75 shadow-[0_0_24px_rgba(34,211,238,0.28)] cursor-pointer'
            : 'cursor-grab active:cursor-grabbing'
        }`}
      >
        {isOverlay && (
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/90 dark:via-sky-300/60 to-transparent"
            aria-hidden="true"
          />
        )}
        {body}
      </TiltCard>

      {/* Right-edge Glowing Connection Origin Handle in Connection Mode */}
      {!isOverlay && isConnecting && (
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onStartWireDrag?.(task.id, e);
          }}
          className="absolute -right-2 top-1/2 -translate-y-1/2 z-20 flex h-4 w-4 items-center justify-center rounded-full border-2 border-white dark:border-zinc-900 bg-cyan-400 shadow-[0_0_14px_rgba(34,211,238,0.95)] hover:scale-125 transition-transform cursor-grab active:cursor-grabbing"
          title="Drag cyan connector curve to any file in Project Files"
        />
      )}
    </motion.div>
  );
}

// Memoised: dnd-kit re-renders every sortable wrapper during a drag; the card
// body only re-renders when its own props change.
export default memo(TaskCard);
