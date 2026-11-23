/**
 * Kyra — commit routes.
 */
import express from 'express';
import { z } from 'zod';
import { asyncHandler, validate } from '../lib/http.js';
import * as commits from '../controllers/commitController.js';
import { zBranchName, DEFAULT_BRANCH } from '../lib/domain.js';
import { requireProject, requirePermission, fromQuery, fromBody, fromCommit } from '../middleware/project.js';

const router = express.Router();

const MAX_FILE_BYTES = 2 * 1024 * 1024;

const listQuery = z.object({
  projectId: z.string().min(1),
  taskId: z.string().min(1).optional(),
  branch: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(50)
});

const branchesQuery = z.object({ projectId: z.string().min(1) });

const createSchema = z.object({
  projectId: z.string().min(1),
  message: z.string().trim().min(1).max(5000),
  branch: zBranchName.default(DEFAULT_BRANCH),
  taskId: z.string().min(1).nullable().optional(),
  autoResolveTask: z.boolean().default(true),
  files: z
    .array(
      z.object({
        path: z.string().min(1).max(1024).optional(),
        name: z.string().max(255).optional(),
        content: z.string().max(MAX_FILE_BYTES).optional(),
        size: z.number().int().min(0).optional(),
        isDirectory: z.boolean().optional(),
        action: z.string().max(20).optional()
      })
    )
    .max(500)
    .default([])
});

router.get('/', requireProject(fromQuery('projectId')), validate(listQuery, 'query'), asyncHandler(commits.list));

// Declared before '/:id' so "branches" is not read as a commit reference.
router.get(
  '/branches',
  requireProject(fromQuery('projectId')),
  validate(branchesQuery, 'query'),
  asyncHandler(commits.listBranches)
);

router.get('/:id', requireProject(fromCommit('id')), asyncHandler(commits.detail));

router.post(
  '/',
  requireProject(fromBody('projectId')),
  requirePermission('commit:create'),
  validate(createSchema),
  asyncHandler(commits.create)
);

export default router;
