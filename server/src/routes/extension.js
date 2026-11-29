/**
 * Kyra — VS Code extension endpoints (mounted at /api/extension, behind requireAuth).
 *
 * Every call sends { connectionCode } in the body plus the developer's Kyra JWT
 * as `Authorization: Bearer …`. Identity comes from the JWT only; a userId in
 * the body is ignored, as everywhere else in the API.
 */
import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { config } from '../config/index.js';
import { asyncHandler, validate } from '../lib/http.js';
import { zBranchName, DEFAULT_BRANCH } from '../lib/domain.js';
import { requireProject, requirePermission, fromConnectionCode } from '../middleware/project.js';
import * as extension from '../services/extensionService.js';

const router = express.Router();

// Codes are 40-bit and need a member's JWT anyway; this just stops guessing loops.
const codeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.isProduction ? 60 : 1000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many connection attempts. Please try again in a few minutes.' }
});

const codeBody = z.object({ connectionCode: z.string().trim().min(8).max(40) }).passthrough();
const byCode = [codeLimiter, validate(codeBody), requireProject(fromConnectionCode())];

const pullBody = z.object({
  connectionCode: z.string().trim().min(8).max(40),
  branch: zBranchName.default(DEFAULT_BRANCH)
});

const pushBody = z.object({
  connectionCode: z.string().trim().min(8).max(40),
  branch: zBranchName.default(DEFAULT_BRANCH),
  message: z.string().trim().min(1).max(500).optional(),
  files: z
    .array(
      z.object({
        path: z.string().trim().min(1).max(1024),
        name: z.string().trim().max(255).optional(),
        content: z.string().max(2 * 1024 * 1024).default(''),
        action: z.enum(['CREATED', 'UPDATED', 'MODIFIED']).optional()
      })
    )
    .min(1)
    .max(250)
});

router.post(
  '/connect',
  ...byCode,
  requirePermission('extension:connect'),
  asyncHandler(async (req, res) => res.json(await extension.connect(req.actor, req.projectId)))
);

router.post(
  '/heartbeat',
  ...byCode,
  requirePermission('extension:connect'),
  asyncHandler(async (req, res) => res.json(await extension.heartbeat(req.actor, req.projectId)))
);

// Any member may call it; the service allows only the linked developer or the Owner.
router.post(
  '/disconnect',
  ...byCode,
  asyncHandler(async (req, res) => res.json(await extension.disconnect(req.actor, req.projectId)))
);

// Pull latest files & README (all repository members, including read-only Viewers).
router.post(
  '/pull',
  codeLimiter,
  validate(pullBody),
  requireProject(fromConnectionCode()),
  requirePermission('repo:pull'),
  asyncHandler(async (req, res) => res.json(await extension.pull(req.actor, req.projectId, req.body)))
);

// Push committed file changes from VS Code (Owner, Maintainer, Contributor).
router.post(
  '/push',
  codeLimiter,
  validate(pushBody),
  requireProject(fromConnectionCode()),
  requirePermission('repo:push'),
  asyncHandler(async (req, res) => res.status(201).json(await extension.push(req.actor, req.projectId, req.body)))
);

export default router;
