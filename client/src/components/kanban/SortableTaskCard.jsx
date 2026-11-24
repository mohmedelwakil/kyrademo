import React, { memo } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { useProjectPermissions } from '../../features/auth/permissions';
import { motion } from 'framer-motion';
import { SPRING } from '../../lib/motion';
import TaskCard from './TaskCard';

function SortableTaskCard({
  task,
  onStatusChange,
  isConnecting = false,
  linkedFilesCount = 0,
  blockerCount = 0,
  onToggleConnectionMode,
  onStartWireDrag,
  onHoverTask,
}) {
  const { canProgressTask } = useProjectPermissions();
  const canMove = canProgressTask(task);
  const {
    attributes,
    listeners,
    setNodeRef,
    isDragging,
  } = useSortable({
    id: task.id,
    data: {
      type: 'Task',
      task,
    },
    // Only the assignee (or a project admin) can move a card between columns.
    disabled: !canMove,
  });

  return (
    <motion.div
      layout="position"
      transition={SPRING}
      className="relative"
    >
      <div
        ref={setNodeRef}
        {...attributes}
        {...listeners}
        className="touch-none focus:outline-none"
      >
        <TaskCard
          task={task}
          onStatusChange={canMove ? onStatusChange : undefined}
          isDragging={isDragging}
          isConnecting={isConnecting}
          linkedFilesCount={linkedFilesCount}
          blockerCount={blockerCount}
          onToggleConnectionMode={onToggleConnectionMode}
          onStartWireDrag={onStartWireDrag}
          onHoverTask={onHoverTask}
        />
      </div>
    </motion.div>
  );
}

// Memoised: tasks keep their object identity when unchanged, so only the
// cards that actually changed re-render.
export default memo(SortableTaskCard);
