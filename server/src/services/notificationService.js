/**
 * Kyra — notifications.
 *
 * Every notification is stored, then pushed to the recipient's open sockets,
 * so nothing is lost when someone is offline or reloads.
 */
import prisma from '../prisma.js';
import { realtime } from '../realtime/bus.js';
import { publicUser } from '../lib/selects.js';
import { ADMIN_ROLES } from '../lib/roles.js';

const select = {
  id: true,
  projectId: true,
  type: true,
  title: true,
  body: true,
  entityId: true,
  readAt: true,
  createdAt: true,
  actor: publicUser
};

/**
 * @param {string[]} userIds recipients (the actor and duplicates are dropped)
 * @param {{ type: string, title: string, body?: string, entityId?: string, projectId?: string }} notice
 * @param {string} [actorId]
 */
export async function notify(userIds, notice, actorId = null) {
  const recipients = [...new Set(userIds.filter((id) => id && id !== actorId))];
  if (!recipients.length) return;
  const rows = await prisma.notification.createManyAndReturn({
    data: recipients.map((userId) => ({ ...notice, userId, actorId })),
    select: { ...select, userId: true }
  });
  for (const { userId, ...row } of rows) realtime().toUser(userId, 'notification', row);
}

/** Active Owners/Admins of a project — the people blockers and merge requests go to. */
export async function projectAdmins(projectId) {
  const admins = await prisma.projectMember.findMany({
    where: { projectId, status: 'ACTIVE', role: { in: [...ADMIN_ROLES] }, userId: { not: null } },
    select: { userId: true }
  });
  return admins.map((m) => m.userId);
}

export async function listForUser(userId) {
  const [items, unread] = await Promise.all([
    prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 50, select }),
    prisma.notification.count({ where: { userId, readAt: null } })
  ]);
  return { items, unread };
}

/** Mark the given ids (or everything, when ids is omitted) read — only the caller's own. */
export async function markRead(userId, ids) {
  const { count } = await prisma.notification.updateMany({
    where: { userId, readAt: null, ...(ids ? { id: { in: ids } } : {}) },
    data: { readAt: new Date() }
  });
  return { updated: count };
}
