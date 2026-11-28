/**
 * Kyra — project routes.
 */
import express from 'express';
import { z } from 'zod';
import { asyncHandler, validate } from '../lib/http.js';
import * as projects from '../controllers/projectController.js';
import { normalizeRole } from '../lib/roles.js';
import { zNullableDate } from '../lib/taskRules.js';
import { requireProject, requirePermission, fromParam } from '../middleware/project.js';
import * as rebalance from '../services/rebalanceService.js';
import * as extension from '../services/extensionService.js';

const router = express.Router();

/** Accepts canonical roles and legacy labels; always stores the canonical one. */
const roleInput = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .transform((r) => normalizeRole(r));

const createSchema = z.object({
  title: z.string().trim().min(1).max(120),
  key: z.string().trim().min(2).max(12),
  description: z.string().trim().max(5000).optional(),
  category: z.string().trim().max(80).optional(),
  repoName: z.string().trim().max(120).optional(),
  startDate: zNullableDate.optional(),
  endDate: zNullableDate.optional(),
  members: z
    .array(
      z.object({
        email: z.string().trim().toLowerCase().email(),
        name: z.string().trim().max(80).optional(),
        role: roleInput.optional()
      })
    )
    .max(50)
    .optional()
});

const updateSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    description: z.string().trim().max(5000),
    category: z.string().trim().max(80),
    startDate: zNullableDate,
    endDate: zNullableDate
  })
  .partial();

const addMemberSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().optional(),
    userId: z.string().trim().min(1).max(64).optional(),
    name: z.string().trim().max(80).optional(),
    role: roleInput.optional()
  })
  .refine((v) => v.email || v.userId, { message: 'email or userId is required' });

const updateMemberSchema = z.object({ role: roleInput });

const member = requireProject(fromParam('id'));

// ── Projects ─────────────────────────────────────────────────────────────────
router.get('/', asyncHandler(projects.list));
router.post('/', validate(createSchema), asyncHandler(projects.create));

router.get('/:id', member, asyncHandler(projects.detail));
router.get('/:id/permissions', member, asyncHandler(projects.permissions));
router.get('/:id/timeline', member, asyncHandler(projects.timeline));
router.get('/:id/activity', member, asyncHandler(projects.activity));

router.put('/:id', member, requirePermission('project:update'), validate(updateSchema), asyncHandler(projects.update));
router.delete('/:id', member, requirePermission('project:delete'), asyncHandler(projects.remove));

// VS Code extension: rotate the connection code (the old one stops working at once).
router.post(
  '/:id/regenerate-code',
  member,
  requirePermission('extension:manage'),
  asyncHandler(async (req, res) => res.json(await extension.regenerateCode(req.projectId)))
);

// ── Members & invitations ────────────────────────────────────────────────────
router.get('/:id/members', member, asyncHandler(projects.listMembers));

router.post(
  '/:id/members',
  member,
  requirePermission('members:manage'),
  validate(addMemberSchema),
  asyncHandler(projects.addMember)
);

router.patch(
  '/:id/members/:memberId',
  member,
  requirePermission('roles:manage'),
  validate(updateMemberSchema),
  asyncHandler(projects.changeMemberRole)
);

router.delete(
  '/:id/members/:memberId',
  member,
  requirePermission('members:manage'),
  asyncHandler(projects.removeMember)
);

router.post(
  '/:id/members/:memberId/resend',
  member,
  requirePermission('members:manage'),
  asyncHandler(projects.resendInvite)
);

// Workload rebalancing: a suggestion first, then only the moves an admin kept.
const rebalanceSchema = z.object({
  moves: z
    .array(z.object({ taskId: z.string().min(1), fromUserId: z.string().min(1).nullable(), toUserId: z.string().min(1) }))
    .min(1)
    .max(50)
});
router.get('/:id/rebalance', member, requirePermission('task:assign'), asyncHandler(async (req, res) => res.json(await rebalance.suggest(req.projectId))));
router.post(
  '/:id/rebalance',
  member,
  requirePermission('task:assign'),
  validate(rebalanceSchema),
  asyncHandler(async (req, res) => res.json(await rebalance.apply(req.actor, req.projectId, req.body.moves)))
);

export default router;
