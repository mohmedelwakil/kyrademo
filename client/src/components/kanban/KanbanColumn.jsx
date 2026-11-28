import React, { memo } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Plus } from 'lucide-react';
import SortableTaskCard from './SortableTaskCard';

const NO_BLOCKERS = {};

function KanbanColumn({
  col,
  tasks,
  totalPoints,
  isDragOver,
  connectingTaskId = null,
  taskFileLinks = {},
  openBlockers = NO_BLOCKERS,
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
    <div
      className={`glass-column relative flex flex-col rounded-2xl overflow-hidden transition-colors duration-150 ${
        isDragOver ? 'kanban-column-drop-active' : ''
      }`}
    >
      {/* Column Header */}
      <div className="glass-column-header relative z-10 flex items-center justify-between px-3.5 py-3 rounded-t-2xl">
        <div className="flex items-center gap-2">
          <h3 className="font-bold text-[11px] tracking-wider uppercase text-slate-800 dark:text-zinc-200">
            {col.title}
          </h3>
          <span className="glass-badge flex h-5 items-center justify-center rounded-full px-2 text-[10px] font-bold tabular-nums">
            {tasks.length}
          </span>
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
      <div
        ref={setNodeRef}
        className="relative z-10 flex-1 p-3 overflow-y-auto min-h-[300px]"
      >
        <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
          {tasks.length === 0 ? (
            <div
              className={`glass-subpanel flex h-36 flex-col items-center justify-center rounded-xl border-dashed p-4 text-center transition-colors ${
                isDragOver ? 'border-kyra-400/70 dark:border-sky-400/60' : ''
              }`}
            >
              <p className="text-xs text-slate-700 dark:text-zinc-300 font-medium">No tasks in {col.title}</p>
              <p className="text-[10px] text-slate-600 dark:text-zinc-400 mt-1">
                {isDragOver ? 'Release to drop here' : 'Drag cards here or click + to create'}
              </p>
            </div>
          ) : (
            tasks.map((task) => (
              <SortableTaskCard
                key={task.id}
                task={task}
                onStatusChange={onStatusChange}
                isConnecting={connectingTaskId === task.id}
                linkedFilesCount={(taskFileLinks[task.id] || []).length}
                blockerCount={openBlockers[task.id] || 0}
                onToggleConnectionMode={onToggleConnectionMode}
                onStartWireDrag={onStartWireDrag}
                onHoverTask={onHoverTask}
              />
            ))
          )}
        </SortableContext>
      </div>
    </div>
  );
}

// Memoised: a change in one column (or a modal opening) leaves the others alone.
export default memo(KanbanColumn);
