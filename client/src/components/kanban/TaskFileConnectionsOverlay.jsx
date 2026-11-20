import React, { useLayoutEffect, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Link2, Plus } from 'lucide-react';

function buildSplitCubicBezier(hx, hy, tx, ty) {
  const delta = Math.max(46, Math.abs(tx - hx) * 0.52);
  return `M ${hx} ${hy} C ${hx + delta} ${hy}, ${tx - delta} ${ty}, ${tx} ${ty}`;
}

export default function TaskFileConnectionsOverlay({
  workspaceRef,
  activeTaskId = null,
  isConnectionMode = false,
  connectedFilePaths = [],
  wireDragState,
  onStartWireDrag,
  layoutTick = 0,
}) {
  const [coords, setCoords] = useState({
    origin: null,
    hub: null,
    targets: [],
    snappedPoint: null,
  });

  const measureGeometry = useCallback(() => {
    const container = workspaceRef?.current;
    if (!container || !activeTaskId) {
      setCoords({ origin: null, hub: null, targets: [], snappedPoint: null });
      return;
    }

    const wsRect = container.getBoundingClientRect();
    const escapedTaskId = typeof CSS !== 'undefined' && CSS.escape
      ? CSS.escape(activeTaskId)
      : activeTaskId;
    const cardEl = container.querySelector(`[data-task-card-id="${escapedTaskId}"]`);

    if (!cardEl) {
      setCoords({ origin: null, hub: null, targets: [], snappedPoint: null });
      return;
    }

    const cardRect = cardEl.getBoundingClientRect();
    const origin = {
      x: cardRect.right - wsRect.left - 1,
      y: cardRect.top + cardRect.height / 2 - wsRect.top,
    };
    const hub = {
      x: origin.x + 26,
      y: origin.y,
    };

    const targets = [];
    let snappedPoint = null;

    connectedFilePaths.forEach((filePath) => {
      const escapedPath = typeof CSS !== 'undefined' && CSS.escape
        ? CSS.escape(filePath)
        : filePath;
      const portEl =
        container.querySelector(`[data-file-port="${escapedPath}"]`) ||
        container.querySelector(`[data-file-path="${escapedPath}"]`);

      if (portEl) {
        const pRect = portEl.getBoundingClientRect();
        targets.push({
          filePath,
          x: pRect.left + pRect.width / 2 - wsRect.left,
          y: pRect.top + pRect.height / 2 - wsRect.top,
        });
      }
    });

    if (wireDragState?.isDragging && wireDragState?.snappedFilePath) {
      const escapedSnap = typeof CSS !== 'undefined' && CSS.escape
        ? CSS.escape(wireDragState.snappedFilePath)
        : wireDragState.snappedFilePath;
      const snapEl =
        container.querySelector(`[data-file-port="${escapedSnap}"]`) ||
        container.querySelector(`[data-file-path="${escapedSnap}"]`);
      if (snapEl) {
        const sRect = snapEl.getBoundingClientRect();
        snappedPoint = {
          x: sRect.left + sRect.width / 2 - wsRect.left,
          y: sRect.top + sRect.height / 2 - wsRect.top,
        };
      }
    }

    setCoords({ origin, hub, targets, snappedPoint });
  }, [workspaceRef, activeTaskId, connectedFilePaths, wireDragState?.isDragging, wireDragState?.snappedFilePath]);

  useLayoutEffect(() => {
    let rafId = requestAnimationFrame(measureGeometry);
    const onResize = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(measureGeometry);
    };
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
    };
  }, [measureGeometry, layoutTick]);

  if (!activeTaskId || !coords.origin || !coords.hub) {
    return null;
  }

  const { origin, hub, targets, snappedPoint } = coords;
  const hasConnections = targets.length > 0;
  const showFloatingIdleWire = isConnectionMode && (!hasConnections || wireDragState?.isDragging);

  const liveEndX = wireDragState?.isDragging
    ? snappedPoint
      ? snappedPoint.x
      : wireDragState.cursorX
    : hub.x + 36;
  const liveEndY = wireDragState?.isDragging
    ? snappedPoint
      ? snappedPoint.y
      : wireDragState.cursorY
    : hub.y;

  const liveCurvePath = buildSplitCubicBezier(hub.x, hub.y, liveEndX, liveEndY);

  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-visible" aria-hidden="true">
      <svg className="h-full w-full overflow-visible">
        <defs>
          <filter id="kyraCyanGlow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <linearGradient id="kyraCyanStroke" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#ecfeff" />
            <stop offset="45%" stopColor="#67e8f9" />
            <stop offset="100%" stopColor="#22d3ee" />
          </linearGradient>
        </defs>

        {/* Shared luminous cyan trunk from Task Card right edge into Splitter Hub */}
        <path
          d={`M ${origin.x} ${origin.y} L ${hub.x} ${hub.y}`}
          fill="none"
          stroke="rgba(34, 211, 238, 0.36)"
          strokeWidth={7}
          strokeLinecap="round"
          filter="url(#kyraCyanGlow)"
        />
        <path
          d={`M ${origin.x} ${origin.y} L ${hub.x} ${hub.y}`}
          fill="none"
          stroke="url(#kyraCyanStroke)"
          strokeWidth={2.5}
          strokeLinecap="round"
        />

        {/* White-cored glowing origin node on Card edge */}
        <circle
          cx={origin.x}
          cy={origin.y}
          r={5}
          fill="#ecfeff"
          stroke="#22d3ee"
          strokeWidth={2.5}
          filter="url(#kyraCyanGlow)"
        />

        {/* Split Glowing Cyan Bezier Branches connecting simultaneously to 1..N coupled files */}
        {targets.map((target) => {
          const branchPath = buildSplitCubicBezier(hub.x, hub.y, target.x, target.y);
          return (
            <g key={target.filePath}>
              <motion.path
                d={branchPath}
                fill="none"
                stroke="rgba(103, 232, 249, 0.36)"
                strokeWidth={7.5}
                strokeLinecap="round"
                filter="url(#kyraCyanGlow)"
                initial={{ pathLength: 0.25, opacity: 0.45 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
              />
              <motion.path
                d={branchPath}
                fill="none"
                stroke="url(#kyraCyanStroke)"
                strokeWidth={2.5}
                strokeLinecap="round"
                initial={{ pathLength: 0.25 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
              />
              {/* Target white-cored glowing file anchor dot */}
              <circle
                cx={target.x}
                cy={target.y}
                r={5.5}
                fill="#ecfeff"
                stroke="#22d3ee"
                strokeWidth={2.5}
                filter="url(#kyraCyanGlow)"
              />
            </g>
          );
        })}

        {/* Splitter Junction Hub */}
        <circle
          cx={hub.x}
          cy={hub.y}
          r={targets.length >= 2 ? 6 : 4.2}
          fill="#a5f3fc"
          stroke="#22d3ee"
          strokeWidth={2}
          filter="url(#kyraCyanGlow)"
        />

        {/* Live Draggable Cyan Curve */}
        {showFloatingIdleWire && (
          <>
            <path
              d={liveCurvePath}
              fill="none"
              stroke="rgba(34, 211, 238, 0.38)"
              strokeWidth={wireDragState?.isDragging ? 8 : 6.5}
              strokeLinecap="round"
              filter="url(#kyraCyanGlow)"
            />
            <path
              d={liveCurvePath}
              fill="none"
              stroke="url(#kyraCyanStroke)"
              strokeWidth={2.5}
              strokeDasharray={wireDragState?.isDragging && !snappedPoint ? '6 4' : undefined}
              strokeLinecap="round"
            />
          </>
        )}
      </svg>

      {/* Multi-path split count pill & drag trigger directly at Splitter Hub */}
      {isConnectionMode && hasConnections && !wireDragState?.isDragging && (
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onStartWireDrag?.(e);
          }}
          style={{
            left: hub.x,
            top: hub.y + 18,
            transform: 'translate(-50%, 0)',
          }}
          className="pointer-events-auto absolute flex items-center gap-1 rounded-full border border-cyan-300/80 bg-white/90 dark:bg-zinc-900/90 px-2 py-0.5 text-[10px] font-mono font-bold text-kyra-900 dark:text-cyan-200 shadow-[0_0_16px_rgba(34,211,238,0.45)] hover:scale-105 cursor-grab active:cursor-grabbing backdrop-blur-md"
          title="Drag from here to split and connect another file"
        >
          <Plus className="h-3 w-3 text-cyan-600 dark:text-cyan-300" />
          <span>{targets.length >= 2 ? `${targets.length} paths • Add` : 'Split / Add File'}</span>
        </button>
      )}

      {/* Draggable Glowing Cyan Plug Orb (initial wire or active drag) */}
      {showFloatingIdleWire && (
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onStartWireDrag?.(e);
          }}
          style={{
            left: liveEndX,
            top: liveEndY,
            transform: 'translate(-50%, -50%)',
          }}
          className={`pointer-events-auto absolute flex items-center gap-1.5 rounded-full border transition-transform duration-150 select-none ${
            wireDragState?.isDragging
              ? snappedPoint
                ? 'h-8 w-8 justify-center border-white bg-cyan-400 text-slate-950 scale-115 shadow-[0_0_24px_rgba(34,211,238,0.95)] cursor-grabbing'
                : 'h-7 w-7 justify-center border-cyan-100 bg-cyan-400/90 text-slate-950 scale-110 shadow-[0_0_20px_rgba(34,211,238,0.85)] cursor-grabbing'
              : 'px-2.5 py-1 border-cyan-300/85 bg-white/90 dark:bg-zinc-900/90 text-kyra-900 dark:text-cyan-200 shadow-[0_0_18px_rgba(34,211,238,0.52)] hover:scale-105 cursor-grab backdrop-blur-md'
          }`}
          title="Drag glowing cyan wire to snap onto any file in Project Files"
        >
          <span className="h-2.5 w-2.5 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.95)] shrink-0" />
          {!wireDragState?.isDragging && (
            <span className="text-[10px] font-mono font-bold whitespace-nowrap flex items-center gap-1">
              <Link2 className="h-3 w-3 text-cyan-600 dark:text-cyan-300" />
              Drag to File
            </span>
          )}
        </button>
      )}
    </div>
  );
}
