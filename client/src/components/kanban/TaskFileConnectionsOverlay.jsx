import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Link2, Plus } from 'lucide-react';

function buildSplitCubicBezier(hx, hy, tx, ty) {
  const delta = Math.max(46, Math.abs(tx - hx) * 0.52);
  return `M ${hx} ${hy} C ${hx + delta} ${hy}, ${tx - delta} ${ty}, ${tx} ${ty}`;
}

const escape = (value) => (typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(value) : value);

/** Centre of a file's port (or its row), relative to the workspace. */
function portCenter(container, wsRect, filePath) {
  const el =
    container.querySelector(`[data-file-port="${escape(filePath)}"]`) ||
    container.querySelector(`[data-file-path="${escape(filePath)}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2 - wsRect.left, y: r.top + r.height / 2 - wsRect.top };
}

/** The file row under (or magnetically near) the pointer. */
function nearestSnapFile(container, clientX, clientY) {
  let bestPath = null;
  let bestDist = Infinity;
  container.querySelectorAll('[data-file-path]').forEach((row) => {
    const rect = row.getBoundingClientRect();
    // Generous capture corridor over the file row and its left port dot
    if (clientX >= rect.left - 36 && clientX <= rect.right + 16 && clientY >= rect.top - 12 && clientY <= rect.bottom + 12) {
      const dist = Math.abs(clientY - (rect.top + rect.height / 2));
      if (dist < bestDist) {
        bestDist = dist;
        bestPath = row.getAttribute('data-file-path');
      }
    }
  });
  return bestPath;
}

const sameGeometry = (a, b) =>
  a.origin?.x === b.origin?.x &&
  a.origin?.y === b.origin?.y &&
  a.targets.length === b.targets.length &&
  a.targets.every((t, i) => t.filePath === b.targets[i].filePath && t.x === b.targets[i].x && t.y === b.targets[i].y);

const EMPTY = { origin: null, targets: [] };

/**
 * Glowing cyan wires from a task card to the files it is coupled to.
 *
 * Performance model:
 *  - Geometry is measured in one requestAnimationFrame, scheduled by a
 *    ResizeObserver on the workspace, captured scroll events from any column or
 *    the file tree, re-renders, and an explicit remeasure() from the parent.
 *    State is only set when a coordinate actually moved.
 *  - While a wire is being dragged, the live curve and the plug follow the
 *    pointer through direct DOM writes, once per frame. React re-renders only
 *    when the snap target changes — previously every pixel of pointer movement
 *    re-rendered the entire board.
 *  - Hover is owned here too, so hovering cards no longer re-renders the board.
 *
 * Imperative handle: { setHoveredTask(id|null), remeasure() }.
 */
const TaskFileConnectionsOverlay = forwardRef(function TaskFileConnectionsOverlay(
  { workspaceRef, connectingTaskId = null, taskFileLinks, wireDrag = null, onSnapChange, onWireDrop, onStartWireDrag },
  ref
) {
  const [hoveredTaskId, setHoveredTaskId] = useState(null);
  const [geometry, setGeometry] = useState(EMPTY);
  const [snapped, setSnapped] = useState(null); // { path, x, y } while dragging over a file

  const activeTaskId =
    connectingTaskId || (hoveredTaskId && taskFileLinks[hoveredTaskId]?.length ? hoveredTaskId : null);
  const connectedFilePaths = activeTaskId ? taskFileLinks[activeTaskId] || [] : [];
  const isDragging = Boolean(wireDrag);
  const isConnectionMode = Boolean(connectingTaskId && activeTaskId === connectingTaskId);

  // Latest values for the rAF callbacks, which must not be recreated per render.
  const latest = useRef({});
  latest.current = { activeTaskId, connectedFilePaths, onSnapChange, onWireDrop, wireDrag };

  const measureRaf = useRef(0);
  const measure = useCallback(() => {
    measureRaf.current = 0;
    const container = workspaceRef.current;
    const { activeTaskId: taskId, connectedFilePaths: paths } = latest.current;
    const cardEl = taskId && container?.querySelector(`[data-task-card-id="${escape(taskId)}"]`);
    if (!cardEl) {
      setGeometry((prev) => (prev.origin ? EMPTY : prev));
      return;
    }
    const wsRect = container.getBoundingClientRect();
    const cardRect = cardEl.getBoundingClientRect();
    const next = {
      origin: { x: cardRect.right - wsRect.left - 1, y: cardRect.top + cardRect.height / 2 - wsRect.top },
      targets: paths.map((filePath) => ({ filePath, ...portCenter(container, wsRect, filePath) })).filter((t) => t.x !== undefined)
    };
    setGeometry((prev) => (sameGeometry(prev, next) ? prev : next));
  }, [workspaceRef]);

  const scheduleMeasure = useCallback(() => {
    if (!measureRaf.current) measureRaf.current = requestAnimationFrame(measure);
  }, [measure]);

  useImperativeHandle(ref, () => ({ setHoveredTask: setHoveredTaskId, remeasure: scheduleMeasure }), [scheduleMeasure]);

  // Re-measure after every render: renders follow card moves, link changes and
  // panel toggles. Converges because geometry is only set when it changed.
  useLayoutEffect(() => {
    scheduleMeasure();
  });

  useEffect(() => {
    const container = workspaceRef.current;
    if (!container) return undefined;
    const observer = new ResizeObserver(scheduleMeasure);
    observer.observe(container);
    // Scroll does not bubble, but it does capture: one listener covers every column and the tree.
    container.addEventListener('scroll', scheduleMeasure, { capture: true, passive: true });
    return () => {
      observer.disconnect();
      container.removeEventListener('scroll', scheduleMeasure, { capture: true });
      cancelAnimationFrame(measureRaf.current);
      measureRaf.current = 0;
    };
  }, [workspaceRef, scheduleMeasure]);

  // ── Live wire drag ────────────────────────────────────────────────────────
  const liveGlowRef = useRef(null);
  const liveCoreRef = useRef(null);
  const plugRef = useRef(null);
  const dragPoint = useRef(null); // last pointer position, workspace-relative
  const hubRef = useRef(null);

  useEffect(() => {
    if (!wireDrag) return undefined;
    const container = workspaceRef.current;
    if (!container) return undefined;

    let pointer = { x: wireDrag.clientX, y: wireDrag.clientY };
    let frame = 0;
    let lastSnapPath = null;

    const paint = () => {
      frame = 0;
      const wsRect = container.getBoundingClientRect();
      const snapPath = nearestSnapFile(container, pointer.x, pointer.y);
      const snapPoint = snapPath ? portCenter(container, wsRect, snapPath) : null;
      const end = snapPoint || { x: pointer.x - wsRect.left, y: pointer.y - wsRect.top };
      dragPoint.current = end;

      // Direct writes: the wire follows the pointer without a React render.
      const hub = hubRef.current;
      if (hub) {
        const d = buildSplitCubicBezier(hub.x, hub.y, end.x, end.y);
        liveGlowRef.current?.setAttribute('d', d);
        liveCoreRef.current?.setAttribute('d', d);
      }
      if (plugRef.current) plugRef.current.style.transform = `translate(${end.x}px, ${end.y}px) translate(-50%, -50%)`;

      if (snapPath !== lastSnapPath) {
        lastSnapPath = snapPath;
        setSnapped(snapPath ? { path: snapPath, ...snapPoint } : null);
        latest.current.onSnapChange?.(snapPath);
      }
    };

    const onMove = (e) => {
      pointer = { x: e.clientX, y: e.clientY };
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const onUp = () => {
      cancelAnimationFrame(frame);
      const { wireDrag: drag, onWireDrop: drop } = latest.current;
      dragPoint.current = null;
      setSnapped(null);
      drop?.(drag?.taskId, lastSnapPath);
    };

    paint();
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [wireDrag, workspaceRef]);

  const { origin, targets } = geometry;
  if (!activeTaskId || !origin) {
    hubRef.current = null;
    return null;
  }

  const hub = { x: origin.x + 26, y: origin.y };
  hubRef.current = hub;
  const hasConnections = targets.length > 0;
  const showLiveWire = isConnectionMode && (!hasConnections || isDragging);

  // Idle: a short stub off the hub. Dragging: wherever the pointer last was
  // (kept in a ref so a mid-drag render does not snap the wire back).
  const end = isDragging ? (snapped || dragPoint.current || { x: hub.x + 36, y: hub.y }) : { x: hub.x + 36, y: hub.y };
  const liveCurvePath = buildSplitCubicBezier(hub.x, hub.y, end.x, end.y);
  const plugTransform = `translate(${end.x}px, ${end.y}px) translate(-50%, -50%)`;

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

        {/* Shared luminous trunk from the card's right edge into the splitter hub */}
        <path
          d={`M ${origin.x} ${origin.y} L ${hub.x} ${hub.y}`}
          fill="none"
          stroke="rgba(34, 211, 238, 0.36)"
          strokeWidth={7}
          strokeLinecap="round"
          filter="url(#kyraCyanGlow)"
        />
        <path d={`M ${origin.x} ${origin.y} L ${hub.x} ${hub.y}`} fill="none" stroke="url(#kyraCyanStroke)" strokeWidth={2.5} strokeLinecap="round" />
        {hasConnections && <path d={`M ${origin.x} ${origin.y} L ${hub.x} ${hub.y}`} className="wire-pulse" fill="none" />}

        <circle cx={origin.x} cy={origin.y} r={5} fill="#ecfeff" stroke="#22d3ee" strokeWidth={2.5} filter="url(#kyraCyanGlow)" />

        {/* One branch per coupled file */}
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
              {/* Energy pulse: unfiltered, so the dash animation repaints only this thin stroke. */}
              <path d={branchPath} className="wire-pulse" fill="none" />
              <circle cx={target.x} cy={target.y} r={5.5} fill="#ecfeff" stroke="#22d3ee" strokeWidth={2.5} filter="url(#kyraCyanGlow)" />
            </g>
          );
        })}

        {/* Splitter hub */}
        <circle cx={hub.x} cy={hub.y} r={targets.length >= 2 ? 6 : 4.2} fill="#a5f3fc" stroke="#22d3ee" strokeWidth={2} filter="url(#kyraCyanGlow)" />

        {/* Live draggable curve */}
        {showLiveWire && (
          <>
            <path
              ref={liveGlowRef}
              d={liveCurvePath}
              fill="none"
              stroke="rgba(34, 211, 238, 0.38)"
              strokeWidth={isDragging ? 8 : 6.5}
              strokeLinecap="round"
              filter="url(#kyraCyanGlow)"
            />
            <path
              ref={liveCoreRef}
              d={liveCurvePath}
              fill="none"
              stroke="url(#kyraCyanStroke)"
              strokeWidth={2.5}
              strokeDasharray={isDragging && !snapped ? '6 4' : undefined}
              strokeLinecap="round"
            />
          </>
        )}
      </svg>

      {/* Split / add pill at the hub */}
      {isConnectionMode && hasConnections && !isDragging && (
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onStartWireDrag?.(e);
          }}
          style={{ left: 0, top: 0, transform: `translate(${hub.x}px, ${hub.y + 18}px) translate(-50%, 0)` }}
          className="pointer-events-auto absolute flex items-center gap-1 rounded-full border border-cyan-300/80 bg-white/90 dark:bg-zinc-900/90 px-2 py-0.5 text-[10px] font-mono font-bold text-kyra-900 dark:text-cyan-200 shadow-[0_0_16px_rgba(34,211,238,0.45)] cursor-grab active:cursor-grabbing backdrop-blur-md"
          title="Drag from here to split and connect another file"
        >
          <Plus className="h-3 w-3 text-cyan-600 dark:text-cyan-300" />
          <span>{targets.length >= 2 ? `${targets.length} paths • Add` : 'Split / Add File'}</span>
        </button>
      )}

      {/* Draggable plug at the wire's end (positioned with transform, not left/top) */}
      {showLiveWire && (
        <button
          ref={plugRef}
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onStartWireDrag?.(e);
          }}
          style={{ left: 0, top: 0, transform: plugTransform }}
          className={`pointer-events-auto absolute flex items-center gap-1.5 rounded-full border select-none ${
            isDragging
              ? snapped
                ? 'h-8 w-8 justify-center border-white bg-cyan-400 text-slate-950 shadow-[0_0_24px_rgba(34,211,238,0.95)] cursor-grabbing'
                : 'h-7 w-7 justify-center border-cyan-100 bg-cyan-400/90 text-slate-950 shadow-[0_0_20px_rgba(34,211,238,0.85)] cursor-grabbing'
              : 'px-2.5 py-1 border-cyan-300/85 bg-white/90 dark:bg-zinc-900/90 text-kyra-900 dark:text-cyan-200 shadow-[0_0_18px_rgba(34,211,238,0.52)] cursor-grab backdrop-blur-md'
          }`}
          title="Drag glowing cyan wire to snap onto any file in Project Files"
        >
          <span className="h-2.5 w-2.5 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.95)] shrink-0" />
          {!isDragging && (
            <span className="text-[10px] font-mono font-bold whitespace-nowrap flex items-center gap-1">
              <Link2 className="h-3 w-3 text-cyan-600 dark:text-cyan-300" />
              Drag to File
            </span>
          )}
        </button>
      )}
    </div>
  );
});

export default TaskFileConnectionsOverlay;
