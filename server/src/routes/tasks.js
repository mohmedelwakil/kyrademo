import express from 'express';
import { z } from 'zod';
import prisma from '../prisma.js';
import { asyncHandler, validate, forbidden, notFound } from '../lib/http.js';
import { publicUser } from '../lib/selects.js';
import { commitRelations, serializeTask, serializeTasks } from '../lib/serialize.js';
import { can } from '../lib/roles.js';
import {
  zStatus,
  zType,
  zPriority,
  zStoryPoints,
  assertAssignableMember,
  nextTaskKey,
  zNullableDate
} from '../lib/taskRules.js';
import {
  requireProject,
  requirePermission,
  fromQuery,
  fromBody,
  fromTask,
  fromSubtask,
  canProgressTask
} from '../middleware/project.js';

const router = express.Router();

const taskInclude = {
  assignee: publicUser,
  subtasks: { orderBy: { createdAt: 'asc' } },
  commits: {
    select: { id: true, hash: true, message: true, createdAt: true, author: publicUser, ...commitRelations }
  },
  _count: { select: { comments: true } }
};

// ── Schemas ──────────────────────────────────────────────────────────────────
const listQuery = z.object({
  projectId: z.string().min(1),
  status: zStatus.optional(),
  priority: zPriority.optional(),
  assigneeId: z.string().min(1).optional(),
  search: z.string().trim().max(200).optional()
});

const createSchema = z.object({
  projectId: z.string().min(1),
  title: z.string().trim().min(1).max(200),
  description: z.string().max(20000).optional(),
  status: zStatus.default('TODO'),
  priority: zPriority.default('MEDIUM'),
  type: zType.default('FEATURE'),
  storyPoints: zStoryPoints.default(3),
  startDate: zNullableDate.optional(),
  dueDate: zNullableDate.optional(),
  assigneeId: z.string().min(1).nullable().optional(),
  subtasks: z
    .array(z.union([z.string().trim().min(1).max(200), z.object({ title: z.string().trim().min(1).max(200) })]))
    .max(50)
    .default([])
});

const updateSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().max(20000),
    status: zStatus,
    priority: zPriority,
    type: zType,
    storyPoints: zStoryPoints,
    startDate: zNullableDate,
    dueDate: zNullableDate,
    assigneeId: z.string().min(1).nullable(),
    order: z.coerce.number().int().min(0).max(1_000_000)
  })
  .partial();

const statusSchema = z.object({
  status: zStatus,
  order: z.coerce.number().int().min(0).max(1_000_000).optional()
});

// Fields a DEVELOPER may change on a task assigned to them.
const DEVELOPER_TASK_FIELDS = new Set(['status', 'order']);

const subtaskCreateSchema = z.object({ title: z.string().trim().min(1).max(200) });
const subtaskUpdateSchema = z.object({
  completed: z.boolean().optional(),
  title: z.string().trim().min(1).max(200).optional()
});
const commentSchema = z.object({ content: z.string().trim().min(1).max(10000) });

function emit(req, event, payload) {
  req.app.get('io')?.to(`project:${req.projectId}`).emit(event, payload);
}

/** Developers may manage subtasks only on their own tasks; admins on any. */
function assertCanEditSubtasks(req) {
  if (!can(req.membership.role, 'subtask:edit') || !canProgressTask(req)) {
    throw forbidden('Only the assignee or a project admin can manage subtasks on this task');
  }
}

// ── Routes ───────────────────────────────────────────────────────────────────

// List project tasks with filters (projectId required — no cross-project listing)
router.get(
  '/',
  requireProject(fromQuery('projectId')),
  validate(listQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { status, priority, assigneeId, search } = req.query;
    const where = { projectId: req.projectId };
    if (status) where.status = status;
    if (priority) where.priority = priority;
    if (assigneeId) where.assigneeId = assigneeId;
    if (search) {
      where.OR = [{ title: { contains: search } }, { description: { contains: search } }, { key: { contains: search } }];
    }

    const tasks = await prisma.task.findMany({
      where,
      orderBy: [{ order: 'asc' }, { createdAt: 'desc' }],
      include: taskInclude
    });
    res.json(serializeTasks(tasks));
  })
);

// Get single task by ID or Key
router.get(
  '/:id',
  requireProject(fromTask('id')),
  asyncHandler(async (req, res) => {
    const task = await prisma.task.findUnique({
      where: { id: req.task.id },
      include: {
        project: { select: { id: true, key: true, title: true } },
        assignee: publicUser,
        subtasks: { orderBy: { createdAt: 'asc' } },
        commits: { include: { author: publicUser, ...commitRelations }, orderBy: { createdAt: 'desc' } },
        comments: { include: { user: publicUser }, orderBy: { createdAt: 'asc' } }
      }
    });
    if (!task) throw notFound('Task not found');
    res.json(serializeTask(task));
  })
);

// Create task — Admin/Owner only
router.post(
  '/',
  requireProject(fromBody('projectId')),
  requirePermission('task:create'),
  validate(createSchema),
  asyncHandler(async (req, res) => {
    const { title, description, status, priority, type, storyPoints, startDate, dueDate, assigneeId, subtasks } = req.body;
    await assertAssignableMember(req.projectId, assigneeId);

    const task = await prisma.$transaction(async (tx) => {
      const project = await tx.project.findUnique({ where: { id: req.projectId }, select: { id: true, key: true } });
      return tx.task.create({
        data: {
          key: await nextTaskKey(tx, project),
          title,
          description: description || '',
          status,
          priority,
          type,
          storyPoints,
          startDate: startDate || null,
          dueDate: dueDate || null,
          projectId: req.projectId,
          assigneeId: assigneeId || null,
          subtasks: {
            create: subtasks.map((st) => ({ title: typeof st === 'string' ? st : st.title, completed: false }))
          }
        },
        include: taskInclude
      });
    });

    const payload = serializeTask(task);
    emit(req, 'task:created', payload);
    res.status(201).json(payload);
  })
);

// Update task — Admins: any field. Developers: only status/order on their own assigned task.
router.put(
  '/:id',
  requireProject(fromTask('id')),
  validate(updateSchema),
  asyncHandler(async (req, res) => {
    const fields = Object.keys(req.body);
    const isEditor = can(req.membership.role, 'task:edit');

    if (!isEditor) {
      const disallowed = fields.filter((f) => !DEVELOPER_TASK_FIELDS.has(f));
      if (disallowed.length > 0) {
        throw forbidden(
          `Only a Project Owner or Admin can change: ${disallowed.join(', ')}. Developers may only update progress on their own tasks.`
        );
      }
      if (!canProgressTask(req)) {
        throw forbidden('You can only update progress on tasks assigned to you');
      }
    }

    if ('assigneeId' in req.body) {
      if (!can(req.membership.role, 'task:assign')) throw forbidden('Only a Project Owner or Admin can assign work');
      await assertAssignableMember(req.projectId, req.body.assigneeId);
    }

    const updated = await prisma.task.update({
      where: { id: req.task.id },
      data: req.body,
      include: taskInclude
    });

    emit(req, 'task:updated', serializeTask(updated));
    res.json(serializeTask(updated));
  })
);

// Quick status change (Kanban drag-and-drop)
router.put(
  '/:id/status',
  requireProject(fromTask('id')),
  validate(statusSchema),
  asyncHandler(async (req, res) => {
    if (!canProgressTask(req)) {
      throw forbidden('You can only move tasks assigned to you');
    }
    const { status, order } = req.body;
    const updated = await prisma.task.update({
      where: { id: req.task.id },
      data: { status, ...(order !== undefined ? { order } : {}) },
      include: taskInclude
    });

    emit(req, 'task:status_changed', { taskId: updated.id, status, task: serializeTask(updated) });
    res.json(serializeTask(updated));
  })
);

// Delete task — Admin/Owner only
router.delete(
  '/:id',
  requireProject(fromTask('id')),
  requirePermission('task:delete'),
  asyncHandler(async (req, res) => {
    await prisma.task.delete({ where: { id: req.task.id } });
    emit(req, 'task:deleted', { taskId: req.task.id });
    res.json({ success: true, message: 'Task deleted' });
  })
);

// ── Subtasks ─────────────────────────────────────────────────────────────────
router.post(
  '/:id/subtasks',
  requireProject(fromTask('id')),
  validate(subtaskCreateSchema),
  asyncHandler(async (req, res) => {
    assertCanEditSubtasks(req);
    const subtask = await prisma.subtask.create({
      data: { taskId: req.task.id, title: req.body.title, completed: false }
    });
    emit(req, 'subtask:changed', { taskId: req.task.id, subtask });
    res.status(201).json(subtask);
  })
);

router.put(
  '/subtasks/:subtaskId',
  requireProject(fromSubtask('subtaskId')),
  validate(subtaskUpdateSchema),
  asyncHandler(async (req, res) => {
    assertCanEditSubtasks(req);
    const updated = await prisma.subtask.update({ where: { id: req.subtask.id }, data: req.body });
    emit(req, 'subtask:changed', { taskId: req.task.id, subtask: updated });
    res.json(updated);
  })
);

router.delete(
  '/subtasks/:subtaskId',
  requireProject(fromSubtask('subtaskId')),
  asyncHandler(async (req, res) => {
    assertCanEditSubtasks(req);
    await prisma.subtask.delete({ where: { id: req.subtask.id } });
    emit(req, 'subtask:deleted', { taskId: req.task.id, subtaskId: req.subtask.id });
    res.json({ success: true });
  })
);

// ── Comments (author = authenticated user) ───────────────────────────────────
router.post(
  '/:id/comments',
  requireProject(fromTask('id')),
  requirePermission('task:comment'),
  validate(commentSchema),
  asyncHandler(async (req, res) => {
    const comment = await prisma.taskComment.create({
      data: { taskId: req.task.id, content: req.body.content, userId: req.user.id },
      include: { user: publicUser }
    });
    emit(req, 'comment:created', { taskId: req.task.id, comment });
    res.status(201).json(comment);
  })
);

export default router;
