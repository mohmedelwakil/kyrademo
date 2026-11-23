/**
 * Kyra — user directory.
 *
 * Only users who share a project with the caller are visible, and only their
 * public fields. The former unauthenticated POST /users (which created
 * password-less accounts) was removed in Phase 1.
 */
import express from 'express';
import { asyncHandler } from '../lib/http.js';
import * as users from '../repositories/userRepository.js';

const router = express.Router();

router.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json(await users.listVisibleTo(req.user.id));
  })
);

export default router;
