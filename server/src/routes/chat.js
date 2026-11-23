/**
 * Kyra — team chat routes.
 */
import express from 'express';
import { z } from 'zod';
import { asyncHandler, validate } from '../lib/http.js';
import * as chatService from '../services/chatService.js';
import { requireProject, requirePermission, fromParam } from '../middleware/project.js';

const router = express.Router();

const listQuery = z.object({ limit: z.coerce.number().int().min(1).max(500).default(100) });
const postSchema = z.object({ message: z.string().trim().min(1).max(4000) });

const member = requireProject(fromParam('projectId'));

router.get(
  '/:projectId',
  member,
  validate(listQuery, 'query'),
  asyncHandler(async (req, res) => {
    res.json(await chatService.list(req.projectId, req.query.limit));
  })
);

router.post(
  '/:projectId',
  member,
  requirePermission('chat:post'),
  validate(postSchema),
  asyncHandler(async (req, res) => {
    res.status(201).json(await chatService.post(req.actor, req.projectId, req.body.message));
  })
);

export default router;
