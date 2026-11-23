/**
 * Kyra — sprint routes. Reading is open to members; changes need sprint:manage.
 *
 *   GET    /api/sprints?projectId=
 *   POST   /api/sprints                 create
 *   PATCH  /api/sprints/:id             rename / goal / dates
 *   POST   /api/sprints/:id/start
 *   POST   /api/sprints/:id/complete    { carryOverTo: plannedSprintId | null }
 *   DELETE /api/sprints/:id             planned sprints only
 */
import express from 'express';
import { z } from 'zod';
import { asyncHandler, validate } from '../lib/http.js';
import { zNullableDate } from '../lib/taskRules.js';
import * as sprints from '../services/sprintService.js';
import { requireProject, requirePermission, fromBody, fromQuery, fromSprint } from '../middleware/project.js';

const router = express.Router();

const fields = {
  name: z.string().trim().min(1).max(80),
  goal: z.string().trim().max(500).nullable(),
  startDate: zNullableDate,
  endDate: zNullableDate
};
const createSchema = z.object({ projectId: z.string().min(1), ...fields, goal: fields.goal.optional() }).partial({ startDate: true, endDate: true });
const updateSchema = z.object(fields).partial();
const completeSchema = z.object({ carryOverTo: z.string().min(1).nullable().default(null) });

const manage = (resolver) => [requireProject(resolver), requirePermission('sprint:manage')];

router.get(
  '/',
  requireProject(fromQuery('projectId')),
  asyncHandler(async (req, res) => res.json(await sprints.list(req.projectId)))
);

router.post(
  '/',
  validate(createSchema),
  ...manage(fromBody('projectId')),
  asyncHandler(async (req, res) => res.status(201).json(await sprints.create(req.actor, req.projectId, req.body)))
);

router.patch(
  '/:id',
  validate(updateSchema),
  ...manage(fromSprint('id')),
  asyncHandler(async (req, res) => res.json(await sprints.update(req.actor, req.sprint, req.body)))
);

router.post(
  '/:id/start',
  ...manage(fromSprint('id')),
  asyncHandler(async (req, res) => res.json(await sprints.start(req.actor, req.sprint)))
);

router.post(
  '/:id/complete',
  validate(completeSchema),
  ...manage(fromSprint('id')),
  asyncHandler(async (req, res) => res.json(await sprints.complete(req.actor, req.sprint, req.body)))
);

router.delete(
  '/:id',
  ...manage(fromSprint('id')),
  asyncHandler(async (req, res) => res.json(await sprints.remove(req.actor, req.sprint)))
);

export default router;
