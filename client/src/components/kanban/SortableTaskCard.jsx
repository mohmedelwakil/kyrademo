import React, { memo } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { useProjectPermissions } from '../../features/auth/permissions';
import { motion, AnimatePresence } from 'framer-motion';
import TaskCard from './TaskCard';

const CARD_LAYOUT_SPRING = {
  type: 'spring',
  stiffness: 380,
  damping: 30,
  mass: 0.82,
};

function WaterDropRipples({ impactKey }) {
  return (
    <AnimatePresence>
      {impactKey > 0 && (
        <div
          key={`ripple-burst-${impactKey}`}
          className="pointer-events-none absolute inset-0 z-20 rounded-xl overflow-visible"
          aria-hidden="true"
        >
          {/* Soft radial splash aura */}
          <motion.span
            initial={{ opacity: 0.7, scale: 0.86 }}
            animate={{ opacity: 0, scale: 1.14 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
            className="absolute -inset-1.5 rounded-2xl bg-[radial-gradient(circle,rgba(56,189,248,0.28)_0%,rgba(46,120,210,0.08)_55%,transparent_75%)]"
          />
          {/* Primary meniscus ripple wave */}
          <motion.span
            initial={{ opacity: 0.8, scale: 0.94 }}
            animate={{ opacity: 0, scale: 1.09 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.58, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0 rounded-xl border-2 border-kyra-400/65 dark:border-sky-400/60"
          />
          {/* Secondary delayed echo wave */}
          <motion.span
            initial={{ opacity: 0.55, scale: 0.96 }}
            animate={{ opacity: 0, scale: 1.13 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.72, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0 rounded-xl border border-sky-300/75 dark:border-sky-300/50"
          />
        </div>
      )}
    </AnimatePresence>
  );
}

function SortableTaskCard({
  task,
  onStatusChange,
  impactKey = 0,
  settleKey = 0,
  isConnecting = false,
  linkedFilesCount = 0,
  blockerCount = 0,
  isWireDragging = false,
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
      transition={CARD_LAYOUT_SPRING}
      className="relative"
    >
      <WaterDropRipples impactKey={impactKey} />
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
          settleKey={settleKey}
          isConnecting={isConnecting}
          linkedFilesCount={linkedFilesCount}
          blockerCount={blockerCount}
          isWireDragging={isWireDragging}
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
