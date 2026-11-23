/**
 * Kyra — authentication routes.
 *
 * The former POST /auth/demo-login issued a valid token for any email with no
 * password, which was an account takeover. It was removed in Phase 1; demo
 * personas sign in with their seeded credentials like anyone else.
 */
import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { config } from '../config/index.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, validate } from '../lib/http.js';
import * as authService from '../services/authService.js';

const router = express.Router();

/** Brute-force protection on the credential endpoints. */
const credentialLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.isProduction ? 20 : 200,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again in a few minutes.' }
});

const email = z.string().trim().toLowerCase().email().max(254);
const optionalText = (max) => z.string().trim().max(max).optional();

const registerSchema = z.object({
  name: z.string().trim().min(1).max(80),
  email,
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  // Technical job title, e.g. "Frontend Engineer" — not a project role.
  role: optionalText(80),
  organization: optionalText(120),
  avatar: z.string().trim().url().max(2048).optional(),
  bio: optionalText(500)
});

const loginSchema = z.object({ email, password: z.string().min(1).max(128) });

const profileSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    role: z.string().trim().max(80),
    avatar: z.string().trim().url().max(2048),
    bio: z.string().trim().max(500),
    organization: z.string().trim().max(120),
    specialization: z.string().trim().max(120),
    experienceYears: z.coerce.number().int().min(0).max(70),
    availability: z.coerce.number().int().min(0).max(100)
  })
  .partial();

router.post(
  '/register',
  credentialLimiter,
  validate(registerSchema),
  asyncHandler(async (req, res) => {
    res.status(201).json(await authService.register(req.body));
  })
);

router.post(
  '/login',
  credentialLimiter,
  validate(loginSchema),
  asyncHandler(async (req, res) => {
    res.json(await authService.login(req.body.email, req.body.password));
  })
);

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json(await authService.profile(req.user.id));
  })
);

/** Own profile only. Project roles are not editable here. */
router.put(
  '/profile',
  requireAuth,
  validate(profileSchema),
  asyncHandler(async (req, res) => {
    res.json(await authService.updateProfile(req.user.id, req.body));
  })
);

router.delete(
  '/profile',
  requireAuth,
  asyncHandler(async (req, res) => {
    await authService.deleteAccount(req.user.id);
    res.json({ message: 'Profile deleted successfully' });
  })
);

export default router;
