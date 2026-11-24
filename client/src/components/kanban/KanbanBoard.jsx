import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { useProjectPermissions } from '../../features/auth/permissions';
import confetti from 'canvas-confetti';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  MeasuringStrategy,
  pointerWithin,
  closestCenter,
  closestCorners,
  defaultDropAnimationSideEffects,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import {
  LayoutGroup,
  AnimatePresence,
} from 'framer-motion';
import {
  Plus,
  Search,
  Sparkles,
  Link2,
  FolderTree,
  X,
} from 'lucide-react';
import KanbanColumn from './KanbanColumn';
import DragOverlayCard, { DRAG_LIFT } from './DragOverlayCard';
import ProjectFilesTree from './ProjectFilesTree';
import TaskFileConnectionsOverlay from './TaskFileConnectionsOverlay';
import { useBoard, useWorkspace, useProjectActions } from '../../context/ProjectContext';
import { api } from '../../api';

const COLUMNS = [
  {
    id: 'TODO',
    title: 'To Do',
    description: 'Planned deliverables & requirements',
  },
  {
    id: 'IN_PROGRESS',
    title: 'In Progress',
    description: 'Active coding & development',
  },
  {
    id: 'REVIEW',
    title: 'Review & QA',
    description: 'Pull requests, testing & demo',
  },
  {
    id: 'DONE',
    title: 'Done / Shipped',
    description: 'Committed deliverables & closed',
  }
];

const COLUMN_IDS = new Set(COLUMNS.map((c) => c.id));

// Drop: the held card glides into its slot and sheds its lift on the way.
// One ease-out move, no squash or bounce; the overlay's scale is undone so the
// card lands at exactly the size of the one it hands over to.
const DROP_ANIMATION = {
  duration: 220,
  easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
  keyframes: ({ transform }) => [
    { transform: `translate3d(${transform.initial.x}px, ${transform.initial.y}px, 0) scale(1)` },
    { transform: `translate3d(${transform.final.x}px, ${transform.final.y}px, 0) scale(${1 / DRAG_LIFT})` }
  ],
  sideEffects: defaultDropAnimationSideEffects({ styles: { active: { opacity: '0' } } })
};

export default function KanbanBoard() {
  const { tasks, repoFiles, taskFileLinks, filters, blockers } = useBoard();
  // taskId -> open blocker count, for the card badge.
  const openBlockers = useMemo(() => {
    const counts = {};
    for (const b of blockers) if (b.taskId && b.status !== 'RESOLVED') counts[b.taskId] = (counts[b.taskId] || 0) + 1;
    return counts;
  }, [blockers]);
  const { users, connectedWorkspace } = useWorkspace();
  const {
    setTasks,
    connectTaskToFile,
    disconnectTaskFromFile,
    toggleTaskFileLink,
    setFilters,
    setSelectedTask,
    setIsCreateTaskModalOpen,
    setIsAiGeneratorOpen,
    refreshProjectData
  } = useProjectActions();
  const { can, canProgressTask } = useProjectPermissions();
  const canCreateTask = can('task:create');
  const canLinkFiles = can('task:link-files');

  const [activeTaskId, setActiveTaskId] = useState(null);
  const [overColumnId, setOverColumnId] = useState(null);

  // Task-to-file coupling. Pointer position and hover live in the overlay, so
  // only the rare transitions (drag start/end, snap target) re-render the board.
  const [isFilesPanelOpen, setIsFilesPanelOpen] = useState(true);
  const [connectingTaskId, setConnectingTaskId] = useState(null);
  const [wireDrag, setWireDrag] = useState(null); // { taskId, clientX, clientY } while dragging a wire
  const [snappedFilePath, setSnappedFilePath] = useState(null);

  const overlayRef = useRef(null);
  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  const connectingRef = useRef(connectingTaskId);
  connectingRef.current = connectingTaskId;

  const boardWorkspaceRef = useRef(null);
  const dragStartStatusRef = useRef(null);
  const dragStartSnapshotRef = useRef(null);
  const swapLockRef = useRef({ pair: '', time: 0 });

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Stable entry points into the overlay; calling them never re-renders the board.
  const hoverTask = useCallback((taskId) => overlayRef.current?.setHoveredTask(taskId), []);
  const remeasureWires = useCallback(() => overlayRef.current?.remeasure(), []);

  // Escape exits Connection Mode cleanly
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && connectingTaskId) {
        setConnectingTaskId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [connectingTaskId]);

  // The overlay tracks the pointer; the board only hears about the drop.
  // (The old code connected the file from inside a state updater, which React
  // may call twice.)
  const handleWireDrop = useCallback(
    (taskId, filePath) => {
      if (taskId && filePath) connectTaskToFile(taskId, filePath);
      setWireDrag(null);
      setSnappedFilePath(null);
    },
    [connectTaskToFile]
  );

  const triggerCelebration = () => {
    const enabled = localStorage.getItem('kyra_confetti') === 'true';
    if (enabled) {
      confetti({
        disableForReducedMotion: true,
        particleCount: 50,
        spread: 70,
        origin: { y: 0.7 },
        colors: ['#1c4c8e', '#2e78d2', '#4e9af0', '#84bbf6', '#bae6fd']
      });
    }
  };

  // Stable (reads tasks through a ref) so memoised cards keep their props.
  const handleStatusChange = useCallback(async (taskId, newStatus) => {
    const target = tasksRef.current.find((t) => t.id === taskId);
    if (!target || !canProgressTask(target)) return;
    try {
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, status: newStatus } : t))
      );


      if (newStatus === 'DONE') {
        triggerCelebration();
      }

      await api.updateTaskStatus(taskId, newStatus);
    } catch (err) {
      console.error('Failed to change task status:', err);
      refreshProjectData();
    }
  }, [canProgressTask, setTasks, refreshProjectData]);

  // Clicking a card enters connection mode only where the user may link files
  // (admins: any task; developers: their own). Otherwise it opens the details,
  // instead of offering wires the server would refuse.
  const handleToggleConnectionMode = useCallback((task) => {
    if (!task) return;
    if (!canLinkFiles || !canProgressTask(task)) {
      setSelectedTask(task);
      return;
    }
    setConnectingTaskId((prev) => {
      const next = prev === task.id ? null : task.id;
      if (next) setIsFilesPanelOpen(true);
      return next;
    });
  }, [canLinkFiles, canProgressTask, setSelectedTask]);

  const handleStartWireDrag = useCallback((taskIdOrEvent, maybeEvent) => {
    const e = typeof taskIdOrEvent === 'string' ? maybeEvent : taskIdOrEvent;
    const targetTaskId = typeof taskIdOrEvent === 'string' ? taskIdOrEvent : connectingRef.current;
    if (!targetTaskId || !e) return;

    setIsFilesPanelOpen(true);
    setConnectingTaskId(targetTaskId);
    setWireDrag({ taskId: targetTaskId, clientX: e.clientX, clientY: e.clientY });
  }, []);

  const openCreateTask = useCallback(() => setIsCreateTaskModalOpen(true), [setIsCreateTaskModalOpen]);

  const findTaskColumn = useCallback(
    (id, currentTasks = tasks) => {
      if (COLUMN_IDS.has(id)) return id;
      const found = currentTasks.find((t) => t.id === id);
      return found ? (COLUMN_IDS.has(found.status) ? found.status : 'TODO') : null;
    },
    [tasks]
  );

  // Multi-container collision detection supporting empty columns and open bottom drop zones
  const kanbanCollisionDetection = useCallback(
    (args) => {
      const pointerHits = pointerWithin(args);
      if (pointerHits.length > 0) {
        const cardHit = pointerHits.find((hit) => !COLUMN_IDS.has(hit.id));
        if (cardHit) {
          return [cardHit];
        }

        const columnHit = pointerHits.find((hit) => COLUMN_IDS.has(hit.id));
        if (columnHit) {
          const columnContainers = args.droppableContainers.filter((container) => {
            const data = container.data?.current;
            return data?.type === 'Task' && data?.task?.status === columnHit.id;
          });

          if (columnContainers.length > 0) {
            const lastContainer = columnContainers[columnContainers.length - 1];
            const lastRect = args.droppableRects.get(lastContainer.id);
            if (lastRect && args.pointerCoordinates && args.pointerCoordinates.y > lastRect.bottom) {
              return [columnHit];
            }

            const nearest = closestCenter({
              ...args,
              droppableContainers: columnContainers,
            });
            if (nearest.length > 0) return nearest;
          }
          return [columnHit];
        }
      }

      return closestCorners(args);
    },
    []
  );

  const handleDragStart = (event) => {
    const { active } = event;
    const task = tasks.find((t) => t.id === active.id);
    if (!task) return;

    dragStartSnapshotRef.current = tasks;
    dragStartStatusRef.current = COLUMN_IDS.has(task.status) ? task.status : 'TODO';
    swapLockRef.current = { pair: '', time: 0 };

    setActiveTaskId(active.id);
    setOverColumnId(dragStartStatusRef.current);
  };

  const handleDragOver = (event) => {
    const { active, over } = event;
    if (!over) return;

    const activeId = active.id;
    const overId = over.id;
    const targetColumn = findTaskColumn(overId);
    if (!targetColumn) return;

    if (overColumnId !== targetColumn) {
      setOverColumnId(targetColumn);
    }

    if (activeId === overId) return;

    const activeColumn = findTaskColumn(activeId);
    if (!activeColumn) return;

    const isCrossColumn = activeColumn !== targetColumn;
    if (!isCrossColumn && !COLUMN_IDS.has(overId)) {
      const pairKey = [activeId, overId].sort().join(':');
      const now = Date.now();
      if (swapLockRef.current.pair === pairKey && now - swapLockRef.current.time < 340) {
        return;
      }
      swapLockRef.current = { pair: pairKey, time: now };
    }

    setTasks((prev) => {
      const activeIdx = prev.findIndex((t) => t.id === activeId);
      if (activeIdx === -1) return prev;

      if (COLUMN_IDS.has(overId)) {
        if (prev[activeIdx].status === targetColumn) return prev;
        const updated = [...prev];
        const [moved] = updated.splice(activeIdx, 1);
        updated.push({ ...moved, status: targetColumn });
        return updated;
      }

      const overIdx = prev.findIndex((t) => t.id === overId);
      if (overIdx === -1) return prev;

      const updated = prev.map((t, idx) =>
        idx === activeIdx && t.status !== targetColumn ? { ...t, status: targetColumn } : t
      );

      if (activeIdx === overIdx) return updated;
      if (isCrossColumn) {
        swapLockRef.current = {
          pair: [activeId, overId].sort().join(':'),
          time: Date.now(),
        };
      }
      return arrayMove(updated, activeIdx, overIdx);
    });
  };

  const handleDragEnd = async (event) => {
    const { active, over } = event;
    const initialStatus = dragStartStatusRef.current;

    dragStartStatusRef.current = null;
    dragStartSnapshotRef.current = null;
    swapLockRef.current = { pair: '', time: 0 };

    const resolvedColumn = (over && findTaskColumn(over.id)) || findTaskColumn(active.id) || initialStatus;

    setActiveTaskId(null);
    setOverColumnId(null);

    if (!active?.id || !resolvedColumn) return;
    const draggedTask = tasks.find((t) => t.id === active.id);
    if (draggedTask && !canProgressTask(draggedTask)) {
      refreshProjectData(); // discard any optimistic column move
      return;
    }

    setTasks((prev) =>
      prev.map((t) => (t.id === active.id && t.status !== resolvedColumn ? { ...t, status: resolvedColumn } : t))
    );


    if (initialStatus && initialStatus !== resolvedColumn) {
      if (resolvedColumn === 'DONE') {
        triggerCelebration();
      }
      try {
        await api.updateTaskStatus(active.id, resolvedColumn);
      } catch (err) {
        console.error('Failed to change task status:', err);
        refreshProjectData();
      }
    }
  };

  const handleDragCancel = () => {
    if (dragStartSnapshotRef.current) {
      setTasks(dragStartSnapshotRef.current);
    }
    dragStartStatusRef.current = null;
    dragStartSnapshotRef.current = null;
    swapLockRef.current = { pair: '', time: 0 };
    setActiveTaskId(null);
    setOverColumnId(null);
  };

  const activeTask = useMemo(
    () => (activeTaskId ? tasks.find((t) => t.id === activeTaskId) || null : null),
    [activeTaskId, tasks]
  );

  const connectingTask = useMemo(
    () => (connectingTaskId ? tasks.find((t) => t.id === connectingTaskId) || null : null),
    [connectingTaskId, tasks]
  );

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (filters.search) {
        const query = filters.search.toLowerCase();
        const matchTitle = t.title?.toLowerCase().includes(query);
        const matchDesc = t.description?.toLowerCase().includes(query);
        const matchKey = t.key?.toLowerCase().includes(query);
        if (!matchTitle && !matchDesc && !matchKey) return false;
      }

      if (filters.priority !== 'ALL' && t.priority !== filters.priority) {
        return false;
      }

      if (filters.assigneeId !== 'ALL' && t.assigneeId !== filters.assigneeId) {
        return false;
      }

      if (filters.type !== 'ALL' && t.type !== filters.type) {
        return false;
      }

      return true;
    });
  }, [tasks, filters]);

  const tasksByColumn = useMemo(() => {
    const map = { TODO: [], IN_PROGRESS: [], REVIEW: [], DONE: [] };
    filteredTasks.forEach((task) => {
      if (map[task.status]) {
        map[task.status].push(task);
      } else {
        map.TODO.push(task);
      }
    });
    return map;
  }, [filteredTasks]);

  return (
    <div className="flex h-full flex-col p-4 sm:p-5 space-y-3.5 overflow-hidden">
      {/* Top Workspace Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="glass-badge rounded-lg px-2.5 py-1 text-[11px] font-mono font-bold tracking-wider uppercase">
            WORKSPACE / SPRINT 04
          </span>
          {connectedWorkspace && (
            <span className="glass-subpanel rounded-lg px-2.5 py-1 text-[11px] font-mono text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.85)]" />
              {connectedWorkspace.name}
            </span>
          )}
        </div>

        {/* Active Connection Mode Banner */}
        <div className="flex items-center gap-2">
          {connectingTask && (
            <div className="flex items-center gap-2 rounded-xl border border-cyan-400/55 bg-cyan-400/15 px-3 py-1 text-[11px] font-medium text-slate-900 dark:text-cyan-100 shadow-[0_0_18px_rgba(34,211,238,0.22)]">
              <Link2 className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" />
              <span>
                Connection Mode: <strong className="font-mono">{connectingTask.key}</strong> ({(taskFileLinks[connectingTask.id] || []).length} linked)
              </span>
              <button
                type="button"
                onClick={() => setConnectingTaskId(null)}
                className="ml-1 rounded-md bg-white/50 dark:bg-white/10 p-0.5 hover:bg-white/80 dark:hover:bg-white/20 transition-colors"
                title="Exit connection mode (Esc)"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}

          {!isFilesPanelOpen && (
            <button
              type="button"
              onClick={() => setIsFilesPanelOpen(true)}
              className="glass-control flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
            >
              <FolderTree className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" />
              <span>Project Files</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter & Actions Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-600 dark:text-zinc-400" />
            <input
              type="text"
              placeholder="Search tasks, keys (#CAMPUS-101)..."
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              className="app-input w-full rounded-xl py-2 pl-9 pr-3 text-xs"
            />
          </div>

          <select
            value={filters.priority}
            onChange={(e) => setFilters({ ...filters, priority: e.target.value })}
            className="glass-control rounded-xl px-3 py-2 text-xs font-medium focus:outline-none"
          >
            <option value="ALL">All Priorities</option>
            <option value="URGENT">Urgent</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>

          <select
            value={filters.assigneeId}
            onChange={(e) => setFilters({ ...filters, assigneeId: e.target.value })}
            className="glass-control rounded-xl px-3 py-2 text-xs font-medium focus:outline-none max-w-[150px] truncate"
          >
            <option value="ALL">All Assignees</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>

          <select
            value={filters.type}
            onChange={(e) => setFilters({ ...filters, type: e.target.value })}
            className="glass-control rounded-xl px-3 py-2 text-xs font-medium focus:outline-none"
          >
            <option value="ALL">All Issue Types</option>
            <option value="STORY">Story</option>
            <option value="BUG">Bug</option>
            <option value="TASK">Task</option>
            <option value="FEATURE">Feature</option>
            <option value="EPIC">Epic</option>
            <option value="DOCS">Docs</option>
          </select>

          {(filters.search || filters.priority !== 'ALL' || filters.assigneeId !== 'ALL' || filters.type !== 'ALL') && (
            <button
              onClick={() => setFilters({ search: '', priority: 'ALL', assigneeId: 'ALL', type: 'ALL' })}
              className="glass-control rounded-xl px-3 py-2 text-xs font-medium"
            >
              Reset
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsAiGeneratorOpen(true)}
            className="glass-control flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
          >
            <Sparkles className="h-3.5 w-3.5 text-kyra-600 dark:text-sky-400" />
            <span className="hidden sm:inline">AI Task breakdown</span>
            <span className="sm:hidden">AI Tasks</span>
          </button>

          {canCreateTask && (
          <button
            onClick={() => setIsCreateTaskModalOpen(true)}
            className="app-btn-primary rounded-xl px-3.5 py-2 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Task</span>
          </button>
          )}
        </div>
      </div>

      {/* Main Workspace: Kanban Columns + Right PROJECT FILES Tree + Cyan SVG Coupling Overlay */}
      <div
        ref={boardWorkspaceRef}
        className="relative flex flex-1 gap-3.5 overflow-hidden"
      >
        <DndContext
          sensors={sensors}
          collisionDetection={kanbanCollisionDetection}
          measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
          onDragCancel={handleDragCancel}
        >
          <LayoutGroup id="kyra-kanban-board">
            {/* Columns keep a readable minimum width; the board scrolls sideways rather than crushing cards. */}
            <div className="grid flex-1 grid-cols-1 md:grid-cols-2 xl:grid-cols-[repeat(4,minmax(14rem,1fr))] gap-3.5 overflow-y-auto xl:overflow-x-auto pb-2">
              {COLUMNS.map((col) => {
                const columnTasks = tasksByColumn[col.id] || [];
                const totalPoints = columnTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);

                return (
                  <KanbanColumn
                    key={col.id}
                    col={col}
                    tasks={columnTasks}
                    totalPoints={totalPoints}
                    isDragOver={overColumnId === col.id && activeTaskId !== null}
                    connectingTaskId={connectingTaskId}
                    taskFileLinks={taskFileLinks}
                    openBlockers={openBlockers}
                    onToggleConnectionMode={handleToggleConnectionMode}
                    onStartWireDrag={handleStartWireDrag}
                    onHoverTask={hoverTask}
                    onStatusChange={handleStatusChange}
                    onCreateTask={canCreateTask ? openCreateTask : undefined}
                  />
                );
              })}
            </div>
          </LayoutGroup>

          <DragOverlay dropAnimation={DROP_ANIMATION} zIndex={9999}>
            <DragOverlayCard task={activeTask} />
          </DragOverlay>
        </DndContext>

        {/* Right-Hand PROJECT FILES Tree */}
        <AnimatePresence>
          {isFilesPanelOpen && (
            <ProjectFilesTree
              repoFiles={repoFiles}
              tasks={tasks}
              connectedWorkspace={connectedWorkspace}
              taskFileLinks={taskFileLinks}
              connectingTaskId={connectingTaskId}
              snappedFilePath={snappedFilePath}
              isWireDragging={Boolean(wireDrag)}
              onToggleFileLink={toggleTaskFileLink}
              onDisconnectFile={disconnectTaskFromFile}
              onCollapse={() => setIsFilesPanelOpen(false)}
              onTreeLayoutChange={remeasureWires}
            />
          )}
        </AnimatePresence>

        {/* Cyan Bézier wires from the connecting/hovered card to its files */}
        {isFilesPanelOpen && (
          <TaskFileConnectionsOverlay
            ref={overlayRef}
            workspaceRef={boardWorkspaceRef}
            connectingTaskId={connectingTaskId}
            taskFileLinks={taskFileLinks}
            wireDrag={wireDrag}
            onSnapChange={setSnappedFilePath}
            onWireDrop={handleWireDrop}
            onStartWireDrag={handleStartWireDrag}
          />
        )}
      </div>
    </div>
  );
}
