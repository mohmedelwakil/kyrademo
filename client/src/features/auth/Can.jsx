import React from 'react';
import { Lock } from 'lucide-react';
import { useProjectPermissions } from './permissions';

/**
 * Permission guard.
 *
 *   <Can perform="task:create"><button>New task</button></Can>              // hidden when denied
 *   <Can perform="members:manage" fallback={<span>Admins only</span>}>…</Can>
 *   <Can perform="task:assign" mode="disable">{(allowed) => <select disabled={!allowed} />}</Can>
 *
 * UI guards are a convenience — the API enforces every permission independently.
 */
export function Can({ perform, task, mode = 'hide', fallback = null, children }) {
  const perms = useProjectPermissions();
  let allowed;
  if (perform === 'task:progress') allowed = perms.canProgressTask(task);
  else if (perform === 'subtask:edit') allowed = perms.canEditSubtasks(task);
  else allowed = perms.can(perform);

  if (typeof children === 'function') return children(allowed, perms);
  if (allowed) return children;
  if (mode === 'disable') {
    return (
      <span className="kyra-locked" title="Only a Project Owner or Admin can do this" aria-disabled="true">
        {children}
      </span>
    );
  }
  return fallback;
}

/** Small, non-intrusive inline badge for disabled admin-only controls. */
export function AdminOnlyHint({ label = 'Admins only', className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border border-slate-300/60 bg-white/40 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-zinc-400 ${className}`}
      title="Only a Project Owner or Admin can do this"
    >
      <Lock className="h-3 w-3" aria-hidden="true" />
      {label}
    </span>
  );
}

export default Can;
