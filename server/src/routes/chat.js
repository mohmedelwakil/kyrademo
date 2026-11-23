import express from 'express';
import { z } from 'zod';
import prisma from '../prisma.js';
import { asyncHandler, validate } from '../lib/http.js';
import { publicUser } from '../lib/selects.js';
import { requireProject, fromParam, requirePermission } from '../middleware/project.js';

const router = express.Router();

const listQuery = z.object({
  limit: z.coerce.number().int().min(1).max(500).default(100)
});

const postSchema = z.object({
  message: z.string().trim().min(1).max(4000)
});

// Get chat messages for a project (most recent `limit`, returned oldest → newest)
router.get(
  '/:projectId',
  requireProject(fromParam('projectId')),
  validate(listQuery, 'query'),
  asyncHandler(async (req, res) => {
    const messages = await prisma.chatMessage.findMany({
      where: { projectId: req.projectId },
      orderBy: { createdAt: 'desc' },
      take: req.query.limit,
      include: { user: publicUser }
    });
    res.json(messages.reverse());
  })
);

// Post a chat message — author is always the authenticated user
router.post(
  '/:projectId',
  requireProject(fromParam('projectId')),
  requirePermission('chat:post'),
  validate(postSchema),
  asyncHandler(async (req, res) => {
    const createdMessage = await prisma.chatMessage.create({
      data: {
        projectId: req.projectId,
        userId: req.user.id,
        message: req.body.message
      },
      include: { user: publicUser }
    });

    req.app.get('io')?.to(`project:${req.projectId}`).emit('chat:message', createdMessage);
    res.status(201).json(createdMessage);
  })
);

export default router;
