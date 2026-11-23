/**
 * Kyra — task routes.
 *
 * Wiring only: resolve the project, check the permission, validate the input,
 * hand off to the controller. Field-level rules (what a Developer may change on
 * their own task) live in services/taskService.js.
 */
import express from 'express';
import { z } from 'zod';
import { asyncHandler, validate } from '../lib/http.js';
import * as tasks from '../controllers/taskController.js';
import { zStatus, zType, zPriority, zStoryPoints, zNullableDate } from '../lib/taskRules.js';
import {
  requireProject,
  requirePermission,
  fromQuery,
  fromBody,
  fromTask,
  fromSubtask
} from '../middleware/project.js';

const router = express.Router();

const listQuery = z.object({
  projectId: z.string().min(1),
  status: zStatus.optional(),
  priority: zPriority.optional(),
  assigneeId: z.string().min(1).optional(),
  search: z.string().trim().max(200).optional()
});

const subtaskTitle = z.union([
  z.string().trim().min(1).max(200),
  z.object({ title: z.string().trim().min(1).max(200) })
]);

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
  subtasks: z.array(subtaskTitle).max(50).default([])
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
    sprintId: z.string().min(1).nullable(),
    order: z.coerce.number().int().min(0).max(1_000_000)
  })
  .partial();

const statusSchema = z.object({
  status: zStatus,
  order: z.coerce.number().int().min(0).max(1_000_000).optional()
});

const subtaskCreateSchema = z.object({ title: z.string().trim().min(1).max(200) });
const subtaskUpdateSchema = z
  .object({ completed: z.boolean(), title: z.string().trim().min(1).max(200) })
  .partial();
const commentSchema = z.object({ content: z.string().trim().min(1).max(10000) });

// ── Board ────────────────────────────────────────────────────────────────────
router.get('/', requireProject(fromQuery('projectId')), validate(listQuery, 'query'), asyncHandler(tasks.list));

router.post(
  '/',
  requireProject(fromBody('projectId')),
  requirePermission('task:create'),
  validate(createSchema),
  asyncHandler(tasks.create)
);

router.get('/:id', requireProject(fromTask('id')), asyncHandler(tasks.detail));

router.put('/:id', requireProject(fromTask('id')), validate(updateSchema), asyncHandler(tasks.update));

router.put('/:id/status', requireProject(fromTask('id')), validate(statusSchema), asyncHandler(tasks.changeStatus));

router.delete('/:id', requireProject(fromTask('id')), requirePermission('task:delete'), asyncHandler(tasks.remove));

// ── Subtasks ─────────────────────────────────────────────────────────────────
router.post(
  '/:id/subtasks',
  requireProject(fromTask('id')),
  validate(subtaskCreateSchema),
  asyncHandler(tasks.addSubtask)
);
router.put(
  '/subtasks/:subtaskId',
  requireProject(fromSubtask('subtaskId')),
  validate(subtaskUpdateSchema),
  asyncHandler(tasks.updateSubtask)
);
router.delete('/subtasks/:subtaskId', requireProject(fromSubtask('subtaskId')), asyncHandler(tasks.removeSubtask));

// ── File links (task ↔ file coupling) ────────────────────────────────────────
const linkPath = z.object({ path: z.string().min(1).max(1024) });

router.post(
  '/:id/file-links',
  requireProject(fromTask('id')),
  requirePermission('task:link-files'),
  validate(linkPath),
  asyncHandler(tasks.linkFile)
);
router.delete(
  '/:id/file-links',
  requireProject(fromTask('id')),
  requirePermission('task:link-files'),
  validate(linkPath, 'query'),
  asyncHandler(tasks.unlinkFile)
);

// ── Comments ─────────────────────────────────────────────────────────────────
router.post(
  '/:id/comments',
  requireProject(fromTask('id')),
  requirePermission('task:comment'),
  validate(commentSchema),
  asyncHandler(tasks.addComment)
);

export default router;
