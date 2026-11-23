/**
 * Kyra — commit and branch persistence.
 */
import prisma from '../prisma.js';
import { publicUser } from '../lib/selects.js';
import { commitRelations } from '../lib/serialize.js';

const taskSummary = { select: { id: true, key: true, title: true, status: true, assigneeId: true } };
const fullCommit = { author: publicUser, task: taskSummary, ...commitRelations };

export function list({ projectId, taskId, branch, limit }, client = prisma) {
  return client.commit.findMany({
    where: { projectId, ...(taskId ? { taskId } : {}), ...(branch ? { branch: { name: branch } } : {}) },
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: fullCommit
  });
}

export function findDetail(id, client = prisma) {
  return client.commit.findUnique({
    where: { id },
    include: { ...fullCommit, project: { select: { id: true, key: true, title: true } } }
  });
}

export function findByIdOrHash(ref, client = prisma) {
  return client.commit.findFirst({
    where: { OR: [{ id: ref }, { hash: ref }] },
    select: { id: true, projectId: true }
  });
}

export function hashExists(hash, client = prisma) {
  return client.commit.findUnique({ where: { hash }, select: { id: true } });
}

export function create(data, client = prisma) {
  return client.commit.create({ data, include: fullCommit });
}

export function listBranches(projectId, client = prisma) {
  return client.branch.findMany({
    where: { projectId },
    orderBy: [{ isProtected: 'desc' }, { createdAt: 'asc' }],
    include: {
      baseBranch: { select: { name: true } },
      forkPoint: { select: { hash: true } },
      createdBy: publicUser,
      _count: { select: { commits: true } }
    }
  });
}
