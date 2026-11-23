/**
 * Kyra — blockers.
 *
 * Anyone who contributes can raise a blocker (on a task or the project). The
 * project's admins and the task's assignee are notified; the reporter, the
 * assignee or an admin can resolve it.
 */
import prisma from '../prisma.js';
import { can } from '../lib/roles.js';
import { badRequest, conflict, forbidden } from '../lib/http.js';
import { publicUser } from '../lib/selects.js';
import { realtime } from '../realtime/bus.js';
import { notify, projectAdmins } from './notificationService.js';

const include = {
  reportedBy: publicUser,
  resolvedBy: publicUser,
  task: { select: { id: true, key: true, title: true, assigneeId: true } }
};

export function list(projectId, { status } = {}) {
  return prisma.blocker.findMany({
    where: { projectId, ...(status ? { status } : {}) },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    include
  });
}

export async function report(actor, projectId, { taskId, title, description, severity }) {
  if (taskId) {
    const task = await prisma.task.findFirst({ where: { id: taskId, projectId }, select: { id: true } });
    if (!task) throw badRequest('Task is not part of this project');
  }
  const blocker = await prisma.blocker.create({
    data: { projectId, taskId: taskId || null, title, description: description || null, severity, reportedById: actor.user.id },
    include
  });
  realtime().toProject(projectId, 'blocker:upserted', blocker);

  await notify(
    [...(await projectAdmins(projectId)), blocker.task?.assigneeId],
    {
      type: 'BLOCKER_REPORTED',
      title: `${severity === 'CRITICAL' ? 'Critical blocker' : 'Blocker'}${blocker.task ? ` on ${blocker.task.key}` : ''}: ${title}`,
      body: `${actor.user.name} is blocked.${description ? ` ${description.slice(0, 200)}` : ''}`,
      entityId: blocker.taskId || blocker.id,
      projectId
    },
    actor.user.id
  );
  return blocker;
}

export async function resolve(actor, blocker) {
  const assigneeId = blocker.taskId
    ? (await prisma.task.findUnique({ where: { id: blocker.taskId }, select: { assigneeId: true } }))?.assigneeId
    : null;
  const mayResolve =
    blocker.reportedById === actor.user.id || assigneeId === actor.user.id || can(actor.membership.role, 'task:edit');
  if (!mayResolve) throw forbidden('Only the reporter, the task assignee or an admin can resolve this blocker');

  // Conditional update so two people resolving at once cannot both "win".
  const { count } = await prisma.blocker.updateMany({
    where: { id: blocker.id, status: { not: 'RESOLVED' } },
    data: { status: 'RESOLVED', resolvedById: actor.user.id, resolvedAt: new Date() }
  });
  if (!count) throw conflict('This blocker is already resolved');

  const updated = await prisma.blocker.findUnique({ where: { id: blocker.id }, include });
  realtime().toProject(blocker.projectId, 'blocker:upserted', updated);
  await notify(
    [blocker.reportedById],
    {
      type: 'BLOCKER_RESOLVED',
      title: `Blocker resolved: ${blocker.title}`,
      body: `${actor.user.name} marked it resolved.`,
      entityId: blocker.taskId || blocker.id,
      projectId: blocker.projectId
    },
    actor.user.id
  );
  return updated;
}
