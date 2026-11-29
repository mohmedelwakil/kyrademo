/**
 * Kyra — client-side permission helpers.
 *
 * The permission list comes from the server (GET /projects/:id/permissions,
 * built from server/src/lib/roles.js). The UI only HIDES or DISABLES controls;
 * every action is still enforced by the API.
 */
import { useCallback, useMemo } from 'react';
import { useWorkspace } from '../../context/ProjectContext';

export const ROLE_LABELS = Object.freeze({
  OWNER: 'Owner',
  ADMIN: 'Admin',
  DEVELOPER: 'Developer',
  VIEWER: 'Viewer'
});

export const REPO_ROLE_LABELS = Object.freeze({
  OWNER: 'Owner',
  ADMIN: 'Maintainer',
  DEVELOPER: 'Contributor',
  VIEWER: 'Viewer'
});

/** Roles an actor may assign from the role dropdown. */
export function assignableRoles(actorRole) {
  return actorRole === 'OWNER' ? ['OWNER', 'ADMIN', 'DEVELOPER', 'VIEWER'] : ['ADMIN', 'DEVELOPER', 'VIEWER'];
}

/** Mirrors server lib/roles.js normalizeRole for legacy labels ("Lead", "QA", "Maintainer", "Contributor"). */
export function normalizeRole(raw) {
  const r = String(raw || '').trim().toLowerCase();
  if (r === 'owner' || r === 'project owner' || r === 'repo owner') return 'OWNER';
  if (['admin', 'maintainer', 'admin / maintainer', 'lead', 'project admin', 'tech lead', 'product owner'].includes(r)) {
    return 'ADMIN';
  }
  if (['viewer', 'qa', 'qa engineer', 'supervisor', 'reviewer', 'read-only'].includes(r)) return 'VIEWER';
  return 'DEVELOPER';
}

/**
 * @returns {{
 *   role: string|null, loading: boolean, isAdmin: boolean, isViewer: boolean,
 *   can: (permission: string) => boolean,
 *   canProgressTask: (task: { assigneeId?: string|null }) => boolean,
 *   canEditSubtasks: (task: { assigneeId?: string|null }) => boolean
 * }}
 */
export function useProjectPermissions() {
  // Reads only the workspace slice, so every task card using this hook is not
  // re-rendered by board, UI or modal changes.
  const { projectPermissions, activeUser } = useWorkspace();
  const set = useMemo(() => new Set(projectPermissions?.permissions || []), [projectPermissions]);
  const role = projectPermissions?.role || null;
  const userId = activeUser?.id;

  const can = useCallback((permission) => set.has(permission), [set]);

  const canProgressTask = useCallback(
    (task) => set.has('task:progress:any') || (set.has('task:progress:own') && Boolean(task?.assigneeId) && task.assigneeId === userId),
    [set, userId]
  );

  return useMemo(
    () => ({
      role,
      loading: Boolean(projectPermissions?.loading),
      isAdmin: role === 'OWNER' || role === 'ADMIN',
      isViewer: role === 'VIEWER',
      can,
      canProgressTask,
      canEditSubtasks: (task) => set.has('subtask:edit') && canProgressTask(task)
    }),
    [role, projectPermissions?.loading, can, canProgressTask, set]
  );
}
