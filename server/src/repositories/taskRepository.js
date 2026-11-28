/**
 * Kyra — task persistence.
 *
 * Repositories own the Prisma queries and the projections that go with them.
 * They know nothing about HTTP, permissions or sockets. Every function accepts
 * an optional client so it can run inside a transaction.
 */
import prisma from '../prisma.js';
import { publicUser } from '../lib/selects.js';
import { commitRelations } from '../lib/serialize.js';

/** Everything the board needs for a card. */
export const taskInclude = {
  assignee: publicUser,
  subtasks: { orderBy: { createdAt: 'asc' } },
  commits: {
    select: { id: true, hash: true, message: true, createdAt: true, author: publicUser, ...commitRelations }
  },
  // The cyan wires on the board: which files this task is coupled to.
  fileLinks: { select: { id: true, path: true }, orderBy: { createdAt: 'asc' } },
  _count: { select: { comments: true } }
};

/** The detail view additionally needs full comments and commit authors. */
export const taskDetailInclude = {
  project: { select: { id: true, key: true, title: true } },
  assignee: publicUser,
  sprint: { select: { id: true, name: true, status: true } },
  subtasks: { orderBy: { createdAt: 'asc' } },
  commits: { include: { author: publicUser, ...commitRelations }, orderBy: { createdAt: 'desc' } },
  comments: { include: { user: publicUser }, orderBy: { createdAt: 'asc' } },
  fileLinks: { select: { id: true, path: true } }
};

export function listByProject(filters, client = prisma) {
  const { projectId, status, priority, assigneeId, sprintId, search } = filters;
  const where = { projectId };
  if (status) where.status = status;
  if (priority) where.priority = priority;
  if (assigneeId) where.assigneeId = assigneeId;
  if (sprintId !== undefined) where.sprintId = sprintId;
  if (search) {
    where.OR = ['title', 'description', 'key'].map((field) => ({ [field]: { contains: search, mode: 'insensitive' } }));
  }
  return client.task.findMany({ where, orderBy: [{ order: 'asc' }, { createdAt: 'desc' }], include: taskInclude });
}

export function findDetail(id, client = prisma) {
  return client.task.findUnique({ where: { id }, include: taskDetailInclude });
}

export function findInProject(idOrKey, projectId, client = prisma) {
  return client.task.findFirst({
    where: { projectId, OR: [{ id: idOrKey }, { key: String(idOrKey).toUpperCase() }] },
    select: { id: true, key: true, title: true, status: true, assigneeId: true, projectId: true }
  });
}

export function create(data, client = prisma) {
  return client.task.create({ data, include: taskInclude });
}

export function update(id, data, client = prisma) {
  return client.task.update({ where: { id }, data, include: taskInclude });
}

export function remove(id, client = prisma) {
  return client.task.delete({ where: { id } });
}

/**
 * Reserve `count` consecutive task keys (CAMPUS-118, CAMPUS-119, …).
 *
 * The previous implementation re-read every key in the project for each task it
 * created, which made a 30-task AI import quadratic. This scans once and hands
 * back the whole run.
 *
 * @returns {Promise<string[]>}
 */
export async function allocateKeys(project, count, client = prisma) {
  const rows = await client.task.findMany({ where: { projectId: project.id }, select: { key: true } });
  let max = 100;
  for (const { key } of rows) {
    const n = parseInt(key.split('-').pop(), 10);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return Array.from({ length: count }, (_, i) => `${project.key}-${max + 1 + i}`);
}

export function countByStatus(projectIds, status, client = prisma) {
  return client.task.groupBy({
    by: ['projectId'],
    where: { projectId: { in: projectIds }, status },
    _count: { _all: true }
  });
}

export function isActiveMember(projectId, userId, client = prisma) {
  return client.projectMember.findFirst({ where: { projectId, userId, status: 'ACTIVE' }, select: { id: true } });
}
