import React, { memo } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus } from 'lucide-react';
import SortableTaskCard from './SortableTaskCard';

const NO_BLOCKERS = {};

function KanbanColumn({
  col,
  tasks,
  totalPoints,
  isDragOver,
  splashKey = 0,
  impactEffect,
  settleEffect,
  connectingTaskId = null,
  taskFileLinks = {},
  openBlockers = NO_BLOCKERS,
  isWireDragging = false,
  onToggleConnectionMode,
  onStartWireDrag,
  onHoverTask,
  onStatusChange,
  onCreateTask,
}) {
  const { setNodeRef } = useDroppable({
    id: col.id,
    data: {
      type: 'Column',
      status: col.id,
    },
  });

  const taskIds = tasks.map((t) => t.id);

  return (
    <motion.div
      layout="position"
      animate={{ scale: isDragOver ? 1.01 : 1 }}
      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
      className={`glass-column relative flex flex-col rounded-2xl overflow-hidden transition-colors duration-200 ${
        isDragOver ? 'kanban-column-drop-active' : ''
      }`}
    >
      {/* Liquid surface splash wave on card drop */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl z-0" aria-hidden="true">
        <AnimatePresence>
          {splashKey > 0 && (
            <React.Fragment key={`col-splash-${splashKey}`}>
              <motion.div
                initial={{ opacity: 0.78, scale: 0.65 }}
                animate={{ opacity: 0, scale: 1.45 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
                className="absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(56,189,248,0.28)_0%,rgba(46,120,210,0.1)_46%,transparent_72%)]"
              />
              <motion.div
                initial={{ opacity: 0.65, scale: 0.52 }}
                animate={{ opacity: 0, scale: 1.3 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.72, ease: [0.16, 1, 0.3, 1] }}
                className="absolute inset-4 rounded-2xl border-2 border-kyra-400/50 dark:border-sky-400/45"
              />
            </React.Fragment>
          )}
        </AnimatePresence>
      </div>

      {/* Column Header */}
      <div className="glass-column-header relative z-10 flex items-center justify-between px-3.5 py-3 rounded-t-2xl">
        <div className="flex items-center gap-2">
          <h3 className="font-bold text-[11px] tracking-wider uppercase text-slate-800 dark:text-zinc-200">
            {col.title}
          </h3>
          <motion.span
            key={tasks.length}
            initial={{ scale: 1.18 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 500, damping: 22 }}
            className="glass-badge flex h-5 items-center justify-center rounded-full px-2 text-[10px] font-bold"
          >
            {tasks.length}
          </motion.span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] font-mono text-slate-600 dark:text-zinc-400 font-medium" title="Total Story Points">
            {totalPoints} pts
          </span>
          {onCreateTask && (
          <button
            onClick={onCreateTask}
            className="rounded-lg p-1 text-slate-600 dark:text-zinc-400 glass-hover hover:text-slate-900 dark:hover:text-white transition-all active:scale-90"
            title={`Add task to ${col.title}`}
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          )}
        </div>
      </div>

      {/* Scrollable Droppable Task List */}
      <motion.div
        ref={setNodeRef}
        layoutScroll
        className="relative z-10 flex-1 p-3 overflow-y-auto min-h-[300px]"
      >
        <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
          {tasks.length === 0 ? (
            <motion.div
              layout
              initial={{ opacity: 0.6, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: 'spring', stiffness: 360, damping: 26 }}
              className={`glass-subpanel flex h-36 flex-col items-center justify-center rounded-xl border-dashed p-4 text-center transition-colors ${
                isDragOver ? 'border-kyra-400/70 dark:border-sky-400/60' : ''
              }`}
            >
              <p className="text-xs text-slate-700 dark:text-zinc-300 font-medium">No tasks in {col.title}</p>
              <p className="text-[10px] text-slate-600 dark:text-zinc-400 mt-1">
                {isDragOver ? 'Release to drop here' : 'Drag cards here or click + to create'}
              </p>
            </motion.div>
          ) : (
            tasks.map((task) => (
              <SortableTaskCard
                key={task.id}
                task={task}
                onStatusChange={onStatusChange}
                impactKey={impactEffect?.taskId === task.id ? impactEffect.key : 0}
                settleKey={settleEffect?.taskId === task.id ? settleEffect.key : 0}
                isConnecting={connectingTaskId === task.id}
                linkedFilesCount={(taskFileLinks[task.id] || []).length}
                blockerCount={openBlockers[task.id] || 0}
                isWireDragging={isWireDragging}
                onToggleConnectionMode={onToggleConnectionMode}
                onStartWireDrag={onStartWireDrag}
                onHoverTask={onHoverTask}
              />
            ))
          )}
        </SortableContext>
      </motion.div>
    </motion.div>
  );
}

// Memoised: a change in one column (or a modal opening) leaves the others alone.
export default memo(KanbanColumn);
