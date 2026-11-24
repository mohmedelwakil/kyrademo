import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { api } from '../../api';
import { socket } from '../../socket';
import { useProjectActions, useWorkspace } from '../../context/ProjectContext';

// Notices whose entityId may be a task (blockers point at their task when they have one).
const TASK_NOTICES = new Set(['TASK_ASSIGNED', 'BLOCKER_REPORTED', 'BLOCKER_RESOLVED']);

const timeAgo = (iso) => {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso)) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};

/** The signed-in user's notifications: stored server-side, pushed live over the socket. */
export default function NotificationBell() {
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, right: 0 });
  const btnRef = useRef(null);
  const panelRef = useRef(null);
  const { activeProject } = useWorkspace();
  const { setSelectedTask } = useProjectActions();

  const load = useCallback(async () => {
    try {
      const data = await api.getNotifications();
      setItems(data.items);
      setUnread(data.unread);
    } catch {
      /* the bell stays empty; nothing else depends on it */
    }
  }, []);

  useEffect(() => {
    load();
    const onNotice = (notice) => {
      // Older servers pushed notices without an id; refetch to get the stored copy.
      if (!notice?.id) return load();
      setItems((prev) => [notice, ...prev.filter((n) => n.id !== notice.id)].slice(0, 50));
      setUnread((n) => n + 1);
    };
    socket.on('notification', onNotice);
    socket.on('connect', load);
    return () => {
      socket.off('notification', onNotice);
      socket.off('connect', load);
    };
  }, [load]);

  useEffect(() => {
    if (!isOpen) return undefined;
    // Keyboard users land in the panel (it is portalled to the end of <body>).
    requestAnimationFrame(() => (panelRef.current?.querySelector('button') ?? panelRef.current)?.focus());
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      setIsOpen(false);
      btnRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen]);

  const toggle = () => {
    const rect = btnRef.current?.getBoundingClientRect();
    if (rect) setPos({ top: rect.bottom + 10, right: Math.max(12, window.innerWidth - rect.right) });
    setIsOpen((o) => !o);
  };

  const markRead = async (ids) => {
    const now = new Date().toISOString();
    const hit = (n) => !n.readAt && (!ids || ids.includes(n.id));
    // Optimistic, rolled back if the server refuses.
    const prevItems = items;
    const prevUnread = unread;
    setItems((list) => list.map((n) => (hit(n) ? { ...n, readAt: now } : n)));
    setUnread((n) => Math.max(0, n - (ids ? items.filter(hit).length : n)));
    try {
      await api.markNotificationsRead(ids);
    } catch {
      setItems(prevItems);
      setUnread(prevUnread);
    }
  };

  // Looked up on click rather than read from the board, so the bell does not
  // re-render on every board change. Only tasks in the open project are shown.
  const open = async (n) => {
    if (!n.readAt) markRead([n.id]);
    if (!n.entityId || !TASK_NOTICES.has(n.type) || n.projectId !== activeProject?.id) return;
    try {
      setSelectedTask(await api.getTask(n.entityId));
      setIsOpen(false);
    } catch {
      /* not a task (e.g. a project-level blocker) or no longer there: nothing to open */
    }
  };

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        className={`relative flex h-8 w-8 items-center justify-center rounded-xl transition-all duration-200 ${
          isOpen ? 'glass-active' : 'glass-control text-slate-800 dark:text-zinc-200'
        }`}
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
      >
        <Bell className="h-3.5 w-3.5" />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 min-w-[1.1rem] rounded-full bg-kyra-700 dark:bg-cyan-700 px-1 text-center text-[10px] font-bold leading-[1.1rem] text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {isOpen &&
        createPortal(
          <>
            <div className="fixed inset-0 z-[9000]" onClick={() => setIsOpen(false)} />
            <div
              ref={panelRef}
              tabIndex={-1}
              role="dialog"
              aria-label="Notifications"
              style={{ top: pos.top, right: pos.right, transformOrigin: 'top right' }}
              className="glass-dropdown fixed z-[99999] flex max-h-[70vh] w-80 flex-col p-2 animate-spring-pop"
            >
              <div className="mb-1 flex items-center justify-between border-b glass-divider px-2.5 pb-2 pt-1">
                <span className="text-xs font-bold text-slate-900 dark:text-zinc-100">Notifications</span>
                {unread > 0 && (
                  <button
                    type="button"
                    onClick={() => markRead()}
                    className="flex items-center gap-1 rounded-lg px-1.5 py-1 text-[11px] font-semibold text-kyra-700 dark:text-cyan-300 glass-hover"
                  >
                    <CheckCheck className="h-3 w-3" />
                    Mark all read
                  </button>
                )}
              </div>
              <div className="overflow-y-auto space-y-0.5">
                {items.length === 0 ? (
                  <p className="px-2.5 py-6 text-center text-xs text-slate-600 dark:text-zinc-400">
                    You are all caught up. Assignments, blockers and merge requests appear here.
                  </p>
                ) : (
                  items.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => open(n)}
                      className="flex w-full items-start gap-2 rounded-xl px-2.5 py-2 text-left glass-hover border border-transparent"
                    >
                      <span
                        className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${n.readAt ? 'bg-transparent' : 'bg-kyra-700 dark:bg-cyan-300'}`}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1">
                        <span className={`block text-xs ${n.readAt ? 'text-slate-700 dark:text-zinc-300' : 'font-semibold text-slate-900 dark:text-zinc-100'}`}>
                          {n.title}
                        </span>
                        {n.body && <span className="mt-0.5 block text-[11px] text-slate-600 dark:text-zinc-400 line-clamp-2">{n.body}</span>}
                        <span className="mt-0.5 block text-[10px] text-slate-600 dark:text-zinc-400">
                          {n.actor?.name ? `${n.actor.name} · ` : ''}
                          {timeAgo(n.createdAt)}
                          {!n.readAt && <span className="sr-only"> (unread)</span>}
                        </span>
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          </>,
          document.body
        )}
    </>
  );
}
