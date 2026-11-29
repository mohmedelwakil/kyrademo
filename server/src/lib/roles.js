/**
 * Kyra — Role & Permission Model (single source of truth)
 *
 * Project roles, highest to lowest:
 *   OWNER     — full authority, including managing other admins/owners
 *   ADMIN     — full project authority (members, sprints, work assignment, AI approval)
 *   DEVELOPER — works on own assigned tasks, commits, comments, subtasks, blockers
 *   VIEWER    — strictly read-only (boards, Control Tree, traceability, analytics)
 *
 * The permission list is returned to the client via GET /projects/:id/permissions
 * so the UI never re-implements this table.
 */

export const ROLES = Object.freeze({
  OWNER: 'OWNER',
  ADMIN: 'ADMIN',
  DEVELOPER: 'DEVELOPER',
  VIEWER: 'VIEWER'
});

export const ROLE_RANK = Object.freeze({ VIEWER: 0, DEVELOPER: 1, ADMIN: 2, OWNER: 3 });

export const ADMIN_ROLES = Object.freeze([ROLES.OWNER, ROLES.ADMIN]);
export const CONTRIBUTOR_ROLES = Object.freeze([ROLES.OWNER, ROLES.ADMIN, ROLES.DEVELOPER]);
export const ALL_ROLES = Object.freeze([ROLES.OWNER, ROLES.ADMIN, ROLES.DEVELOPER, ROLES.VIEWER]);

/**
 * Map a stored role onto the canonical enum.
 *
 * Since the Phase 2 migration ProjectMember.role holds canonical values, but this
 * still accepts the legacy free-text labels ("Lead", "QA", …) so that older
 * clients, fixtures and imported data keep working.
 *
 * IMPORTANT: the alias lists below must stay in step with the CASE expression in
 * prisma/migrations/20261123000000_phase2_domain_model/migration.sql.
 *
 * @param {string | null | undefined} raw
 * @returns {'OWNER'|'ADMIN'|'DEVELOPER'|'VIEWER'}
 */
export function normalizeRole(raw) {
  const r = String(raw || '').trim().toLowerCase();
  if (['owner', 'project owner', 'repo owner'].includes(r)) return ROLES.OWNER;
  if (['admin', 'maintainer', 'admin / maintainer', 'lead', 'project admin', 'tech lead', 'product owner'].includes(r)) return ROLES.ADMIN;
  if (['viewer', 'qa', 'qa engineer', 'supervisor', 'reviewer', 'read-only'].includes(r)) return ROLES.VIEWER;
  return ROLES.DEVELOPER;
}

export function isAdminRole(role) {
  return ADMIN_ROLES.includes(normalizeRole(role));
}

/** Permission → roles allowed. "own" permissions are further checked against the resource. */
export const PERMISSIONS = Object.freeze({
  'project:view': ALL_ROLES,
  'project:update': ADMIN_ROLES,
  'project:delete': ADMIN_ROLES,
  'members:view': ALL_ROLES,
  'members:manage': ADMIN_ROLES,
  'roles:manage': ADMIN_ROLES,
  'sprint:manage': ADMIN_ROLES,
  'task:create': ADMIN_ROLES,
  'task:edit': ADMIN_ROLES,
  'task:delete': ADMIN_ROLES,
  'task:assign': ADMIN_ROLES,
  'task:progress:any': ADMIN_ROLES,
  'task:progress:own': CONTRIBUTOR_ROLES,
  'task:comment': CONTRIBUTOR_ROLES,
  'subtask:edit': CONTRIBUTOR_ROLES,
  'task:link-files': CONTRIBUTOR_ROLES,
  'commit:create': CONTRIBUTOR_ROLES,
  'repo:write': CONTRIBUTOR_ROLES,
  'repo:replace': ADMIN_ROLES,
  // GitHub-style Repositories RBAC permissions:
  'repo:view': ALL_ROLES,
  'repo:pull': ALL_ROLES,
  'repo:push': CONTRIBUTOR_ROLES,
  'repo:edit': CONTRIBUTOR_ROLES,
  'pr:create': CONTRIBUTOR_ROLES,
  'pr:merge': ADMIN_ROLES,
  'repo:collaborators:manage': ADMIN_ROLES,
  'repo:settings:manage': ADMIN_ROLES,
  'repo:delete': Object.freeze([ROLES.OWNER]),
  'branch:create': CONTRIBUTOR_ROLES,
  'branch:merge-main': ADMIN_ROLES,
  'blocker:report': CONTRIBUTOR_ROLES,
  'chat:post': ALL_ROLES,
  'ai:use': CONTRIBUTOR_ROLES,
  'ai:approve': ADMIN_ROLES,
  'analytics:view': ALL_ROLES,
  // VS Code extension: contributors link their IDE; only the Owner rotates the code.
  'extension:connect': CONTRIBUTOR_ROLES,
  'extension:manage': Object.freeze([ROLES.OWNER])
});

/**
 * @param {string} role canonical or legacy role
 * @param {keyof typeof PERMISSIONS} permission
 */
export function can(role, permission) {
  const allowed = PERMISSIONS[permission];
  if (!allowed) throw new Error(`Unknown permission: ${permission}`);
  return allowed.includes(normalizeRole(role));
}

export function permissionsFor(role) {
  const canonical = normalizeRole(role);
  return Object.keys(PERMISSIONS).filter((p) => PERMISSIONS[p].includes(canonical));
}

/**
 * Human-readable label for a canonical role. Presentation only — the database
 * stores the canonical value (OWNER/ADMIN/DEVELOPER/VIEWER).
 */
export const ROLE_LABELS = Object.freeze({
  OWNER: 'Owner',
  ADMIN: 'Admin',
  DEVELOPER: 'Developer',
  VIEWER: 'Viewer'
});

/** Repository-centric role labels shown in the GitHub-style Repositories UI. */
export const REPO_ROLE_LABELS = Object.freeze({
  OWNER: 'Owner',
  ADMIN: 'Maintainer',
  DEVELOPER: 'Contributor',
  VIEWER: 'Viewer'
});

export const roleLabel = (role) => ROLE_LABELS[normalizeRole(role)];
export const repoRoleLabel = (role) => REPO_ROLE_LABELS[normalizeRole(role)];
