/**
 * Kyra — project and membership persistence.
 */
import prisma from '../prisma.js';
import { publicUser, memberUserSelect } from '../lib/selects.js';
import { commitRelations } from '../lib/serialize.js';
import { taskInclude } from './taskRepository.js';

const taskSummary = { select: { id: true, key: true, title: true, status: true } };

export function listForUser(userId, client = prisma) {
  return client.project.findMany({
    where: { members: { some: { userId, status: 'ACTIVE' } } },
    orderBy: { updatedAt: 'desc' },
    include: {
      _count: { select: { tasks: true, commits: true, files: true } },
      members: { where: { userId }, select: { role: true } },
      connectedUser: publicUser
    }
  });
}

export function findDetail(projectId, client = prisma) {
  return client.project.findUnique({
    where: { id: projectId },
    include: {
      tasks: { include: taskInclude, orderBy: { order: 'asc' } },
      commits: {
        include: { author: publicUser, task: taskSummary, ...commitRelations },
        orderBy: { createdAt: 'desc' },
        take: 10
      },
      sprints: { orderBy: { order: 'asc' } },
      files: { select: { id: true, path: true, name: true, isDirectory: true, size: true, updatedAt: true } }
    }
  });
}

export function findSummary(projectId, client = prisma) {
  return client.project.findUnique({ where: { id: projectId }, select: { id: true, key: true, title: true } });
}

export function findByKey(key, client = prisma) {
  return client.project.findUnique({ where: { key }, select: { id: true } });
}

export function create(data, client = prisma) {
  return client.project.create({ data });
}

export function update(projectId, data, client = prisma) {
  return client.project.update({ where: { id: projectId }, data });
}

export function remove(projectId, client = prisma) {
  return client.project.delete({ where: { id: projectId } });
}

export function countCommits(projectId, client = prisma) {
  return client.commit.count({ where: { projectId } });
}

// ── Members ──────────────────────────────────────────────────────────────────

export function listMembers(projectId, client = prisma) {
  return client.projectMember.findMany({
    where: { projectId },
    include: { user: { select: memberUserSelect } },
    orderBy: { invitedAt: 'asc' }
  });
}

export function findMember(memberId, projectId, client = prisma) {
  return client.projectMember.findFirst({ where: { id: memberId, projectId } });
}

export function findMemberByEmail(projectId, email, client = prisma) {
  return client.projectMember.findUnique({ where: { projectId_email: { projectId, email } } });
}

export function findExistingMember(projectId, { email, userId }, client = prisma) {
  return client.projectMember.findFirst({
    where: { projectId, OR: [{ email }, ...(userId ? [{ userId }] : [])] }
  });
}

export function createMember(data, client = prisma) {
  return client.projectMember.create({ data, include: { user: { select: memberUserSelect } } });
}

export function updateMember(memberId, data, client = prisma) {
  return client.projectMember.update({
    where: { id: memberId },
    data,
    include: { user: { select: memberUserSelect } }
  });
}

export function removeMember(memberId, client = prisma) {
  return client.projectMember.delete({ where: { id: memberId } });
}

export function listMemberRoles(projectId, client = prisma) {
  return client.projectMember.findMany({
    where: { projectId, status: 'ACTIVE' },
    select: { id: true, role: true }
  });
}

/** Upsert several invited members at once (used when a project is created). */
export function upsertMember(projectId, email, data, client = prisma) {
  return client.projectMember.upsert({
    where: { projectId_email: { projectId, email } },
    update: {},
    create: { projectId, email, ...data }
  });
}

// ── Reporting ────────────────────────────────────────────────────────────────

export function timelineTasks(projectId, client = prisma) {
  return client.task.findMany({
    where: { projectId },
    include: {
      assignee: publicUser,
      subtasks: { select: { completed: true } },
      _count: { select: { commits: true } }
    },
    orderBy: [{ startDate: 'asc' }, { createdAt: 'asc' }]
  });
}

export function activitySources(projectId, client = prisma) {
  return Promise.all([
    client.commit.findMany({
      where: { projectId },
      include: { author: publicUser, task: taskSummary, ...commitRelations },
      orderBy: { createdAt: 'desc' },
      take: 30
    }),
    client.task.findMany({
      where: { projectId },
      include: { assignee: publicUser },
      orderBy: { updatedAt: 'desc' },
      take: 30
    }),
    client.taskComment.findMany({
      where: { task: { projectId } },
      include: { user: publicUser, task: taskSummary },
      orderBy: { createdAt: 'desc' },
      take: 20
    })
  ]);
}
