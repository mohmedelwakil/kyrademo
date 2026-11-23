/**
 * Kyra — repository file routes.
 */
import express from 'express';
import multer from 'multer';
import { z } from 'zod';
import { asyncHandler, validate } from '../lib/http.js';
import * as repo from '../controllers/repoController.js';
import { requireProject, requirePermission, fromParam } from '../middleware/project.js';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 100 } });

const MAX_CONTENT = 2 * 1024 * 1024;
const MAX_IMPORT_FILES = 250;

const pathQuery = z.object({ path: z.string().min(1).max(1024) });

const saveFileSchema = z.object({
  path: z.string().min(1).max(1024),
  content: z.string().max(MAX_CONTENT).default(''),
  isDirectory: z.boolean().default(false)
});

const importSchema = z.object({
  replace: z.boolean().default(false),
  files: z
    .array(
      z.object({
        path: z.string().min(1).max(1024),
        name: z.string().max(255).optional(),
        content: z.string().max(MAX_CONTENT).optional(),
        size: z.number().int().min(0).optional(),
        isDirectory: z.boolean().optional()
      })
    )
    .min(1)
    .max(MAX_IMPORT_FILES)
});

const member = requireProject(fromParam('projectId'));

router.get('/:projectId/files', member, asyncHandler(repo.list));
router.get('/:projectId/file', member, validate(pathQuery, 'query'), asyncHandler(repo.read));

router.post(
  '/:projectId/file',
  member,
  requirePermission('repo:write'),
  validate(saveFileSchema),
  asyncHandler(repo.save)
);

router.delete(
  '/:projectId/file',
  member,
  requirePermission('repo:write'),
  validate(pathQuery, 'query'),
  asyncHandler(repo.remove)
);

router.post(
  '/:projectId/upload',
  member,
  requirePermission('repo:write'),
  upload.array('files'),
  asyncHandler(repo.upload)
);

// `replace: true` additionally needs repo:replace — checked in the service.
router.post(
  '/:projectId/import',
  member,
  requirePermission('repo:write'),
  validate(importSchema),
  asyncHandler(repo.importWorkspace)
);

export default router;
