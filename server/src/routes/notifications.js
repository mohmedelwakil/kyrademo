/**
 * Kyra — the caller's own notifications.
 *
 *   GET  /api/notifications          latest 50 + unread count
 *   POST /api/notifications/read     { ids?: string[] } — omit ids to mark all read
 */
import express from 'express';
import { z } from 'zod';
import { asyncHandler, validate } from '../lib/http.js';
import * as notifications from '../services/notificationService.js';

const router = express.Router();

router.get(
  '/',
  asyncHandler(async (req, res) => res.json(await notifications.listForUser(req.user.id)))
);

router.post(
  '/read',
  validate(z.object({ ids: z.array(z.string().min(1)).max(200).optional() })),
  asyncHandler(async (req, res) => res.json(await notifications.markRead(req.user.id, req.body.ids)))
);

export default router;
