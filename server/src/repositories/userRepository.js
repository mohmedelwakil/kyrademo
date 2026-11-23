/**
 * Kyra — user persistence.
 */
import prisma from '../prisma.js';
import { publicUserSelect, selfUserSelect } from '../lib/selects.js';

export function findById(id, client = prisma) {
  return client.user.findUnique({ where: { id }, select: selfUserSelect });
}

export function findByEmail(email, client = prisma) {
  return client.user.findUnique({ where: { email } });
}

/** One query for many addresses — used when a project is created with invitees. */
export async function mapByEmails(emails, client = prisma) {
  if (emails.length === 0) return new Map();
  const users = await client.user.findMany({
    where: { email: { in: [...new Set(emails)] } },
    select: { id: true, name: true, email: true }
  });
  return new Map(users.map((u) => [u.email, u]));
}

export function create(data, client = prisma) {
  return client.user.create({ data, select: selfUserSelect });
}

export function update(id, data, client = prisma) {
  return client.user.update({ where: { id }, data, select: selfUserSelect });
}

export function remove(id, client = prisma) {
  return client.user.delete({ where: { id } });
}

export function profileWithStats(id, client = prisma) {
  return Promise.all([
    client.user.findUnique({
      where: { id },
      select: { ...selfUserSelect, skills: { select: { name: true, level: true } }, _count: { select: { tasks: true, commits: true } } }
    }),
    client.task.count({ where: { assigneeId: id, status: 'DONE' } })
  ]);
}

/** Everyone who shares at least one project with this user (plus the user). */
export async function listVisibleTo(userId, client = prisma) {
  const memberships = await client.projectMember.findMany({
    where: { userId, status: 'ACTIVE' },
    select: { projectId: true }
  });
  const projectIds = memberships.map((m) => m.projectId);
  return client.user.findMany({
    where: {
      OR: [{ id: userId }, { memberships: { some: { projectId: { in: projectIds }, status: 'ACTIVE' } } }]
    },
    orderBy: { createdAt: 'asc' },
    select: { ...publicUserSelect, specialization: true, _count: { select: { tasks: true, commits: true } } }
  });
}

/** Attach pending invitations addressed to an email once that account exists. */
export function claimInvitations(email, userId, client = prisma) {
  return client.projectMember.updateMany({
    where: { email, userId: null },
    data: { userId, status: 'ACTIVE', joinedAt: new Date(), inviteToken: null }
  });
}
