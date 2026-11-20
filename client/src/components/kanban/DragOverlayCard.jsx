import React from 'react';
import { motion } from 'framer-motion';
import TaskCard from './TaskCard';

export default function DragOverlayCard({
  task,
  rotateX,
  rotateY,
  rotateZ,
  isDark = false,
}) {
  if (!task) return null;

  return (
    <div className="relative" style={{ perspective: 1100 }}>
      {/* Ambient lifted shadow cushion beneath floating glass */}
      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1.03 }}
        transition={{ type: 'spring', stiffness: 360, damping: 24 }}
        className={`pointer-events-none absolute inset-x-3 -bottom-3 h-7 rounded-full blur-xl ${
          isDark
            ? 'bg-sky-500/25 shadow-[0_18px_40px_rgba(0,0,0,0.85)]'
            : 'bg-kyra-700/25'
        }`}
        aria-hidden="true"
      />

      {/* Physical 3D elevated glass card with velocity-based sway & tilt */}
      <motion.div
        initial={{ scale: 1 }}
        animate={{ scale: 1.055 }}
        transition={{ type: 'spring', stiffness: 420, damping: 24, mass: 0.7 }}
        style={{
          transformPerspective: 1100,
          transformStyle: 'preserve-3d',
          rotateX,
          rotateY,
          rotateZ,
        }}
        className="will-change-transform"
      >
        <TaskCard task={task} isOverlay />
      </motion.div>
    </div>
  );
}
