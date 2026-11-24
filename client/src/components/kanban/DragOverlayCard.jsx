import React from 'react';
import { motion } from 'framer-motion';
import { SPRING } from '../../lib/motion';
import TaskCard from './TaskCard';

/** Lift applied while a card is held. The drop animation (KanbanBoard) undoes it. */
export const DRAG_LIFT = 1.02;

/**
 * The card under the pointer while dragging: a small lift and a deeper shadow
 * (.kanban-card-overlay), so it reads as picked up without moving on its own.
 */
export default function DragOverlayCard({ task }) {
  if (!task) return null;
  return (
    <motion.div initial={{ scale: 1 }} animate={{ scale: DRAG_LIFT }} transition={SPRING} className="will-change-transform">
      <TaskCard task={task} isOverlay />
    </motion.div>
  );
}
