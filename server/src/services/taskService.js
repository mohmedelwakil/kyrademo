/**
 * Kyra — task domain rules.
 *
 * Services receive an `actor` ({ user, membership }) rather than an Express
 * request, so the rules can be read, reused and tested without HTTP. Route
 * middleware has already proved the actor is an active member of the project;
 * what is decided here is what that member may do to this particular task.
 */
import prisma from '../prisma.js';
import * as tasks from '../repositories/taskRepository.js';
import { can } from '../lib/roles.js';
import { forbidden, badRequest, notFound } from '../lib/http.js';
import { serializeTask, serializeTasks } from '../lib/serialize.js';
import { realtime } from '../realtime/bus.js';
import { notify } from './notificationService.js';
import { snapStoryPoints } from '../lib/taskRules.js';
import { sanitizeRepoPath } from '../lib/paths.js';

/** Fields a DEVELOPER may change, and only on a task assigned to them. */
const DEVELOPER_FIELDS = new Set(['status', 'order']);

/** True when the actor may move this task along the board. */
export function canProgress(actor, task) {
  if (can(actor.membership.role, 'task:progress:any')) return true;
  return can(actor.membership.role, 'task:progress:own') && Boolean(task?.assigneeId) && task.assigneeId === actor.user.id;
}

function assertCanProgress(actor, task, action = 'move') {
  if (!canProgress(actor, task)) {
    throw forbidden(`You can only ${action} tasks assigned to you`);
  }
}

/** A task may only be assigned to an active member of its own project. */
async function assertAssignable(projectId, userId, client = prisma) {
  if (!userId) return;
  if (!(await tasks.isActiveMember(projectId, userId, client))) {
    throw badRequest('Assignee must be an active member of this project');
  }
}

export async function list(projectId, filters) {
  return serializeTasks(await tasks.listByProject({ ...filters, projectId }));
}

export async function detail(taskId) {
  const task = await tasks.findDetail(taskId);
  if (!task) throw notFound('Task not found');
  return serializeTask(task);
}

export async function create(actor, projectId, input) {
  const { title, description, status, priority, type, storyPoints, startDate, dueDate, assigneeId, subtasks } = input;
  await assertAssignable(projectId, assigneeId);

  const task = await prisma.$transaction(async (tx) => {
    const project = await tx.project.findUnique({ where: { id: projectId }, select: { id: true, key: true } });
    const [key] = await tasks.allocateKeys(project, 1, tx);
    return tasks.create(
      {
        key,
        title,
        description: description || '',
        status,
        priority,
        type,
        storyPoints,
        startDate: startDate || null,
        dueDate: dueDate || null,
        projectId,
        assigneeId: assigneeId || null,
        subtasks: { create: subtasks.map((st) => ({ title: typeof st === 'string' ? st : st.title, completed: false })) }
      },
      tx
    );
  });

  const payload = serializeTask(task);
  realtime().toProject(projectId, 'task:created', payload);
  if (task.assigneeId && task.assigneeId !== actor.user.id) {
    await notify([task.assigneeId], {
      type: 'TASK_ASSIGNED',
      title: `You were assigned ${task.key}`,
      body: task.title,
      entityId: task.id,
      projectId
    }, actor.user.id);
  }
  return payload;
}

/**
 * Apply a partial update.
 *
 * Admins may change anything. Developers may change only progress fields, and
 * only on their own task — enforced here rather than in the route so the rule
 * cannot be bypassed by a different entry point.
 */
export async function update(actor, task, changes) {
  const fields = Object.keys(changes);
  if (fields.length === 0) return serializeTask(await tasks.findDetail(task.id));

  if (!can(actor.membership.role, 'task:edit')) {
    const disallowed = fields.filter((f) => !DEVELOPER_FIELDS.has(f));
    if (disallowed.length > 0) {
      throw forbidden(
        `Only a Project Owner or Admin can change: ${disallowed.join(', ')}. Developers may only update progress on their own tasks.`
      );
    }
    assertCanProgress(actor, task, 'update');
  }

  if ('assigneeId' in changes) {
    if (!can(actor.membership.role, 'task:assign')) throw forbidden('Only a Project Owner or Admin can assign work');
    await assertAssignable(task.projectId, changes.assigneeId);
  }
  if ('storyPoints' in changes) changes.storyPoints = snapStoryPoints(changes.storyPoints);
  if (changes.sprintId) {
    const sprint = await prisma.sprint.findFirst({ where: { id: changes.sprintId, projectId: task.projectId }, select: { status: true } });
    if (!sprint) throw badRequest('Sprint is not part of this project');
    if (sprint.status === 'COMPLETED') throw badRequest('Tasks cannot be added to a completed sprint');
  }

  const updated = await tasks.update(task.id, changes, prisma);
  const payload = serializeTask(updated);

  // Deltas rather than the whole task: subscribers already hold the record and
  // only need what changed. The full object still rides along for clients that
  // have not seen this task before.
  realtime().toProject(task.projectId, 'task:updated', {
    taskId: updated.id,
    changes: pickChanged(changes, updated),
    task: payload
  });

  if ('assigneeId' in changes && updated.assigneeId && updated.assigneeId !== actor.user.id) {
    await notify([updated.assigneeId], {
      type: 'TASK_ASSIGNED',
      title: `You were assigned ${updated.key}`,
      body: updated.title,
      entityId: updated.id,
      projectId: task.projectId
    }, actor.user.id);
  }
  return payload;
}

/** Resolve the stored values for the fields that were actually submitted. */
function pickChanged(changes, updated) {
  const out = {};
  for (const key of Object.keys(changes)) out[key] = updated[key];
  return out;
}

/** Board drag-and-drop: the hot path, so the broadcast stays small. */
export async function changeStatus(actor, task, { status, order }) {
  assertCanProgress(actor, task);
  const data = { status, ...(order !== undefined ? { order } : {}) };
  const updated = await tasks.update(task.id, data, prisma);
  const payload = serializeTask(updated);

  realtime().toProject(task.projectId, 'task:status_changed', {
    taskId: updated.id,
    status: updated.status,
    order: updated.order,
    task: payload
  });
  return payload;
}

export async function remove(actor, task) {
  await tasks.remove(task.id);
  realtime().toProject(task.projectId, 'task:deleted', { taskId: task.id });
}

// ── Subtasks ─────────────────────────────────────────────────────────────────

function assertCanEditSubtasks(actor, task) {
  if (!can(actor.membership.role, 'subtask:edit') || !canProgress(actor, task)) {
    throw forbidden('Only the assignee or a project admin can manage subtasks on this task');
  }
}

export async function addSubtask(actor, task, title) {
  assertCanEditSubtasks(actor, task);
  const subtask = await prisma.subtask.create({ data: { taskId: task.id, title, completed: false } });
  realtime().toProject(task.projectId, 'subtask:changed', { taskId: task.id, subtask });
  return subtask;
}

export async function updateSubtask(actor, task, subtaskId, changes) {
  assertCanEditSubtasks(actor, task);
  const subtask = await prisma.subtask.update({ where: { id: subtaskId }, data: changes });
  realtime().toProject(task.projectId, 'subtask:changed', { taskId: task.id, subtask });
  return subtask;
}

export async function removeSubtask(actor, task, subtaskId) {
  assertCanEditSubtasks(actor, task);
  await prisma.subtask.delete({ where: { id: subtaskId } });
  realtime().toProject(task.projectId, 'subtask:deleted', { taskId: task.id, subtaskId });
}

// ── Comments ─────────────────────────────────────────────────────────────────

export async function addComment(actor, task, content) {
  const comment = await prisma.taskComment.create({
    data: { taskId: task.id, content, userId: actor.user.id },
    include: { user: { select: { id: true, name: true, avatar: true, role: true } } }
  });
  realtime().toProject(task.projectId, 'comment:created', { taskId: task.id, comment });
  return comment;
}

// ── Task ↔ file coupling (the board's cyan wires) ───────────────────────────
// Previously kept in each browser's localStorage, so teammates never saw them.
// The same rule as progress applies: admins on any task, developers on their own.

async function publishFileLinks(task) {
  const fileLinks = await prisma.taskFileLink.findMany({
    where: { taskId: task.id },
    select: { id: true, path: true },
    orderBy: { createdAt: 'asc' }
  });
  realtime().toProject(task.projectId, 'task:updated', { taskId: task.id, changes: { fileLinks } });
  return { taskId: task.id, fileLinks };
}

export async function linkFile(actor, task, rawPath) {
  assertCanProgress(actor, task, 'link files to');
  const path = sanitizeRepoPath(rawPath);
  await prisma.taskFileLink.upsert({
    where: { taskId_path: { taskId: task.id, path } },
    update: {},
    create: { projectId: task.projectId, taskId: task.id, path, createdById: actor.user.id }
  });
  return publishFileLinks(task);
}

export async function unlinkFile(actor, task, rawPath) {
  assertCanProgress(actor, task, 'unlink files from');
  await prisma.taskFileLink.deleteMany({ where: { taskId: task.id, path: sanitizeRepoPath(rawPath) } });
  return publishFileLinks(task);
}

// ── Moving tasks forward from version-control events ────────────────────────

const STATUS_ORDER = ['TODO', 'IN_PROGRESS', 'REVIEW', 'DONE'];

/**
 * Move a task forward to `status`, never backwards.
 *
 * The check is in the UPDATE's WHERE clause rather than a read-then-write, so
 * two commits landing at once cannot regress a task or apply the same move
 * twice. Returns the task if it moved, null if it was already there or beyond.
 */
export async function advanceTask(tx, taskId, status) {
  const earlier = STATUS_ORDER.slice(0, STATUS_ORDER.indexOf(status));
  const { count } = await tx.task.updateMany({ where: { id: taskId, status: { in: earlier } }, data: { status } });
  return count ? tx.task.findUnique({ where: { id: taskId }, include: tasks.taskInclude }) : null;
}

/** One broadcast per task that actually moved; none for no-ops. */
export function publishAdvanced(projectId, movedTasks, extra = {}) {
  for (const task of movedTasks) {
    realtime().toProject(projectId, 'task:status_changed', {
      taskId: task.id,
      status: task.status,
      order: task.order,
      task: serializeTask(task),
      ...extra
    });
  }
}
