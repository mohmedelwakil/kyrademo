/**
 * Kyra — branch routes.
 *
 *   POST /api/branches                     fork a branch       (contributors)
 *   POST /api/branches/:id/request-merge   ask admins to merge (contributors)
 *   POST /api/branches/:id/merge           merge into main     (Owners/Admins)
 *
 * Listing lives at GET /api/commits/branches alongside the commit history.
 */
import express from 'express';
import { z } from 'zod';
import { asyncHandler, validate } from '../lib/http.js';
import { zBranchName } from '../lib/domain.js';
import * as branchService from '../services/branchService.js';
import { requireProject, requirePermission, fromBody, fromBranch } from '../middleware/project.js';

const router = express.Router();

const createSchema = z.object({
  projectId: z.string().min(1),
  name: zBranchName,
  fromCommitHash: z.string().trim().min(4).max(64).optional()
});

const mergeSchema = z.object({
  // path -> which version wins for a file changed on both sides
  resolutions: z
    .record(z.string().max(1024), z.union([z.enum(['branch', 'main']), z.object({ content: z.string().max(1_000_000) })]))
    .default({})
});

router.post(
  '/',
  requireProject(fromBody('projectId')),
  requirePermission('branch:create'),
  validate(createSchema),
  asyncHandler(async (req, res) => {
    res.status(201).json(await branchService.createBranch(req.actor, req.projectId, req.body));
  })
);

router.post(
  '/:id/request-merge',
  requireProject(fromBranch('id')),
  requirePermission('branch:create'),
  asyncHandler(async (req, res) => {
    res.json(await branchService.requestMerge(req.actor, req.branch.id));
  })
);

router.post(
  '/:id/merge',
  requireProject(fromBranch('id')),
  requirePermission('branch:merge-main'),
  validate(mergeSchema),
  asyncHandler(async (req, res) => {
    res.json(await branchService.merge(req.actor, req.branch.id, req.body));
  })
);

export default router;
