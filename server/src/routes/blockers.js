/**
 * Kyra — blocker routes.
 *
 *   GET  /api/blockers?projectId=&status=   list          (members)
 *   POST /api/blockers                      report        (contributors)
 *   POST /api/blockers/:id/resolve          resolve       (reporter, assignee or admin)
 */
import express from 'express';
import { z } from 'zod';
import { asyncHandler, validate } from '../lib/http.js';
import { zBlockerSeverity, zBlockerStatus } from '../lib/domain.js';
import * as blockers from '../services/blockerService.js';
import { requireProject, requirePermission, fromBody, fromQuery, fromBlocker } from '../middleware/project.js';

const router = express.Router();

const listQuery = z.object({ projectId: z.string().min(1), status: zBlockerStatus.optional() });
const reportSchema = z.object({
  projectId: z.string().min(1),
  taskId: z.string().min(1).nullable().optional(),
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().max(5000).optional(),
  severity: zBlockerSeverity.default('MEDIUM')
});

router.get(
  '/',
  validate(listQuery, 'query'),
  requireProject(fromQuery('projectId')),
  asyncHandler(async (req, res) => {
    res.json(await blockers.list(req.projectId, { status: req.query.status }));
  })
);

router.post(
  '/',
  validate(reportSchema),
  requireProject(fromBody('projectId')),
  requirePermission('blocker:report'),
  asyncHandler(async (req, res) => {
    res.status(201).json(await blockers.report(req.actor, req.projectId, req.body));
  })
);

router.post(
  '/:id/resolve',
  requireProject(fromBlocker('id')),
  requirePermission('blocker:report'),
  asyncHandler(async (req, res) => {
    res.json(await blockers.resolve(req.actor, req.blocker));
  })
);

export default router;
