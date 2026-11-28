import React from 'react';
import TaskCard from './TaskCard';

/** Lift applied while a card is held. The drop animation (KanbanBoard) undoes it. */
export const DRAG_LIFT = 1.02;

/**
 * The card under the pointer while dragging: instant 1:1 pickup with a subtle
 * lift and deeper shadow (.kanban-card-overlay), no spring lag.
 */
export default function DragOverlayCard({ task }) {
  if (!task) return null;
  return (
    <div style={{ transform: `scale(${DRAG_LIFT})` }} className="will-change-transform">
      <TaskCard task={task} isOverlay />
    </div>
  );
}
