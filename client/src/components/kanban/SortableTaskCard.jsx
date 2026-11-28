import React, { memo } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useProjectPermissions } from '../../features/auth/permissions';
import TaskCard from './TaskCard';

const SORTABLE_TRANSITION = {
  duration: 200,
  easing: 'cubic-bezier(0.2, 0, 0, 1)',
};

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
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    data: {
      type: 'Task',
      task,
    },
    transition: SORTABLE_TRANSITION,
    // Only the assignee (or a project admin) can move a card between columns.
    disabled: !canMove,
  });

  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className="relative touch-none focus:outline-none will-change-transform"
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
  );
}

// Memoised: tasks keep their object identity when unchanged, so only the
// cards that actually changed re-render.
export default memo(SortableTaskCard);
