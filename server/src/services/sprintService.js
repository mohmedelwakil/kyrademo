/**
 * Kyra — sprints.
 *
 * Lifecycle: PLANNED → ACTIVE → COMPLETED, with at most one ACTIVE sprint per
 * project. Completing a sprint carries its unfinished tasks to a planned sprint
 * (or back to the backlog); finished tasks stay with the sprint they shipped in.
 */
import prisma from '../prisma.js';
import { badRequest, conflict } from '../lib/http.js';
import { realtime } from '../realtime/bus.js';
import { notify } from './notificationService.js';

export function list(projectId) {
  return prisma.sprint.findMany({ where: { projectId }, orderBy: [{ order: 'asc' }, { createdAt: 'asc' }] });
}

function publish(sprint) {
  realtime().toProject(sprint.projectId, 'sprint:upserted', sprint);
  return sprint;
}

async function tellTeam(actor, sprint, title) {
  const members = await prisma.projectMember.findMany({
    where: { projectId: sprint.projectId, status: 'ACTIVE', userId: { not: null } },
    select: { userId: true }
  });
  await notify(
    members.map((m) => m.userId),
    { type: 'SPRINT_CHANGED', title, body: sprint.goal || undefined, entityId: sprint.id, projectId: sprint.projectId },
    actor.user.id
  );
}

export async function create(actor, projectId, { name, goal, startDate, endDate }) {
  const last = await prisma.sprint.findFirst({ where: { projectId }, orderBy: { order: 'desc' }, select: { order: true } });
  const sprint = await prisma.sprint.create({
    data: { projectId, name, goal: goal || null, startDate: startDate ?? null, endDate: endDate ?? null, order: (last?.order ?? -1) + 1 }
  });
  return publish(sprint);
}

export async function update(actor, sprint, changes) {
  if (sprint.status === 'COMPLETED') throw conflict('A completed sprint cannot be edited');
  return publish(await prisma.sprint.update({ where: { id: sprint.id }, data: changes }));
}

export async function start(actor, sprint) {
  // Serializable: on Postgres two admins starting different sprints at once would
  // otherwise both pass the "no active sprint" check. One is aborted (P2034) instead.
  const started = await prisma
    .$transaction(async (tx) => {
    const active = await tx.sprint.findFirst({ where: { projectId: sprint.projectId, status: 'ACTIVE' }, select: { name: true } });
    if (active) throw conflict(`"${active.name}" is still active. Complete it before starting another sprint.`);
    const { count } = await tx.sprint.updateMany({
      where: { id: sprint.id, status: 'PLANNED' },
      data: { status: 'ACTIVE', startDate: sprint.startDate ?? new Date() }
    });
    if (!count) throw conflict('Only a planned sprint can be started');
    return tx.sprint.findUnique({ where: { id: sprint.id } });
    }, { isolationLevel: 'Serializable' })
    .catch((err) => {
      if (err.code === 'P2034') throw conflict('Another sprint was started at the same time. Refresh and try again.');
      throw err;
    });
  publish(started);
  await tellTeam(actor, started, `Sprint started: ${started.name}`);
  return started;
}

/** @param {{ carryOverTo?: string|null }} options planned sprint for unfinished work; null = backlog */
export async function complete(actor, sprint, { carryOverTo = null } = {}) {
  if (carryOverTo) {
    const target = await prisma.sprint.findFirst({
      where: { id: carryOverTo, projectId: sprint.projectId, status: 'PLANNED' },
      select: { id: true }
    });
    if (!target) throw badRequest('Unfinished work can only move to a planned sprint in this project');
  }

  const result = await prisma.$transaction(async (tx) => {
    const { count } = await tx.sprint.updateMany({
      where: { id: sprint.id, status: 'ACTIVE' },
      data: { status: 'COMPLETED', completedAt: new Date() }
    });
    if (!count) throw conflict('Only the active sprint can be completed');
    const unfinished = await tx.task.findMany({ where: { sprintId: sprint.id, status: { not: 'DONE' } }, select: { id: true } });
    const taskIds = unfinished.map((t) => t.id);
    if (taskIds.length) await tx.task.updateMany({ where: { id: { in: taskIds } }, data: { sprintId: carryOverTo } });
    return { sprint: await tx.sprint.findUnique({ where: { id: sprint.id } }), taskIds };
  });

  publish(result.sprint);
  if (result.taskIds.length) {
    realtime().toProject(sprint.projectId, 'tasks:sprint_moved', { taskIds: result.taskIds, sprintId: carryOverTo });
  }
  await tellTeam(actor, result.sprint, `Sprint completed: ${result.sprint.name}`);
  return { sprint: result.sprint, carriedOver: result.taskIds.length, carryOverTo };
}

export async function remove(actor, sprint) {
  if (sprint.status !== 'PLANNED') throw conflict('Only a planned sprint can be deleted');
  // Its tasks return to the backlog (Task.sprintId is ON DELETE SET NULL).
  const taskIds = (await prisma.task.findMany({ where: { sprintId: sprint.id }, select: { id: true } })).map((t) => t.id);
  await prisma.sprint.delete({ where: { id: sprint.id } });
  realtime().toProject(sprint.projectId, 'sprint:deleted', { id: sprint.id });
  if (taskIds.length) realtime().toProject(sprint.projectId, 'tasks:sprint_moved', { taskIds, sprintId: null });
  return { deleted: true };
}
