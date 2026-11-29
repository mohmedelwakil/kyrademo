/**
 * Kyra — GitHub-style Repositories routes (mounted at /api/repositories).
 *
 * Every repository-scoped route resolves membership via `requireProject` and
 * enforces strict RBAC permissions via `requirePermission`:
 *   - Owner:       full control + delete repository + rotate extension sync code
 *   - Maintainer:  edit, push/pull, review/merge PRs, invite/manage collaborators
 *   - Contributor: pull, push, edit files, create branches, open Pull Requests
 *   - Viewer:      read files/README, view PRs & activity, pull code (no writes)
 */
import express from 'express';
import { z } from 'zod';
import { asyncHandler, validate } from '../lib/http.js';
import { normalizeRole } from '../lib/roles.js';
import { zBranchName, DEFAULT_BRANCH } from '../lib/domain.js';
import { requireProject, requirePermission, fromParam } from '../middleware/project.js';
import * as repositories from '../controllers/repositoryController.js';

const router = express.Router();

const MAX_CONTENT = 2 * 1024 * 1024;

const roleInput = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .transform((r) => normalizeRole(r));

const listQuerySchema = z.object({
  filter: z.enum(['all', 'owned', 'shared', 'invited']).optional(),
  search: z.string().trim().max(120).optional()
});

const createRepoSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Repository name is required')
    .max(100)
    .regex(/^[A-Za-z0-9._ -]+$/, 'Repository name may contain letters, digits, spaces, ".", "_" and "-"'),
  title: z.string().trim().max(120).optional(),
  description: z.string().trim().max(2000).optional(),
  visibility: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(z.enum(['PUBLIC', 'PRIVATE']))
    .default('PUBLIC'),
  initializeWithReadme: z.boolean().default(true),
  gitignoreTemplate: z.enum(['None', 'Node', 'Python', 'General']).default('None')
});

const updateRepoSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .regex(/^[A-Za-z0-9._ -]+$/),
    title: z.string().trim().min(1).max(120),
    description: z.string().trim().max(2000),
    visibility: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .pipe(z.enum(['PUBLIC', 'PRIVATE']))
  })
  .partial();

const branchQuerySchema = z.object({
  branch: zBranchName.optional()
});

const fileQuerySchema = z.object({
  path: z.string().trim().min(1).max(1024),
  branch: zBranchName.optional()
});

const saveFileSchema = z.object({
  path: z.string().trim().min(1).max(1024),
  content: z.string().max(MAX_CONTENT).default(''),
  isDirectory: z.boolean().default(false),
  branch: zBranchName.default(DEFAULT_BRANCH),
  commitMessage: z.string().trim().max(300).optional()
});

const createBranchSchema = z.object({
  name: zBranchName,
  fromCommitHash: z.string().trim().min(4).max(64).optional()
});

const pullSchema = z.object({
  branch: zBranchName.default(DEFAULT_BRANCH)
});

const pushFileItem = z.object({
  path: z.string().trim().min(1).max(1024),
  name: z.string().trim().max(255).optional(),
  content: z.string().max(MAX_CONTENT).default(''),
  action: z.enum(['CREATED', 'UPDATED', 'MODIFIED']).optional()
});

const pushSchema = z.object({
  branch: zBranchName.default(DEFAULT_BRANCH),
  message: z.string().trim().min(1).max(500).optional(),
  files: z.array(pushFileItem).min(1).max(250)
});

const syncActionSchema = z.object({
  action: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(z.enum(['PULL', 'PUSH'])),
  branch: zBranchName.default(DEFAULT_BRANCH),
  message: z.string().trim().max(500).optional(),
  files: z.array(pushFileItem).max(250).optional(),
  source: z.enum(['WEB', 'VS_CODE', 'CLI']).optional()
});

const prListQuerySchema = z.object({
  status: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(z.enum(['ALL', 'OPEN', 'MERGED', 'CLOSED']))
    .optional()
});

const createPrSchema = z.object({
  title: z.string().trim().min(1, 'Pull request title is required').max(200),
  description: z.string().trim().max(10000).optional(),
  sourceBranch: zBranchName,
  targetBranch: zBranchName.default(DEFAULT_BRANCH)
});

const mergePrSchema = z.object({
  resolutions: z
    .record(z.string().max(1024), z.union([z.enum(['branch', 'main']), z.object({ content: z.string().max(1_000_000) })]))
    .default({})
});

const activityQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
  action: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(z.enum(['ALL', 'PUSH', 'PULL', 'SYNC', 'CLONE']))
    .optional()
});

const inviteCollaboratorSchema = z
  .object({
    identifier: z.string().trim().min(1).max(160).optional(),
    email: z.string().trim().toLowerCase().email().optional(),
    username: z.string().trim().min(1).max(120).optional(),
    userId: z.string().trim().min(1).max(64).optional(),
    role: roleInput.default('DEVELOPER'),
    directAdd: z.boolean().default(false)
  })
  .refine((v) => Boolean(v.identifier || v.email || v.username || v.userId), {
    message: 'Provide an email address or username to invite'
  });

const updateCollaboratorSchema = z.object({
  role: roleInput
});

const member = requireProject(fromParam('id'));

// ── My Repositories & Invitations ────────────────────────────────────────────
router.get('/', validate(listQuerySchema, 'query'), asyncHandler(repositories.list));
router.post('/', validate(createRepoSchema), asyncHandler(repositories.create));
router.post('/:id/accept-invite', asyncHandler(repositories.acceptInvite));
router.post('/:id/decline-invite', asyncHandler(repositories.declineInvite));

// ── Repository Details & Settings ────────────────────────────────────────────
router.get(
  '/:id',
  member,
  requirePermission('repo:view'),
  validate(branchQuerySchema, 'query'),
  asyncHandler(repositories.detail)
);

router.patch(
  '/:id',
  member,
  requirePermission('repo:settings:manage'),
  validate(updateRepoSchema),
  asyncHandler(repositories.update)
);

router.delete(
  '/:id',
  member,
  requirePermission('repo:delete'),
  asyncHandler(repositories.remove)
);

// ── Code / Files & Branches ──────────────────────────────────────────────────
router.get(
  '/:id/files',
  member,
  requirePermission('repo:view'),
  validate(branchQuerySchema, 'query'),
  asyncHandler(repositories.listFiles)
);

router.get(
  '/:id/file',
  member,
  requirePermission('repo:view'),
  validate(fileQuerySchema, 'query'),
  asyncHandler(repositories.readFile)
);

router.post(
  '/:id/file',
  member,
  requirePermission('repo:edit'),
  validate(saveFileSchema),
  asyncHandler(repositories.saveFile)
);

router.delete(
  '/:id/file',
  member,
  requirePermission('repo:edit'),
  validate(fileQuerySchema, 'query'),
  asyncHandler(repositories.removeFile)
);

router.post(
  '/:id/branches',
  member,
  requirePermission('branch:create'),
  validate(createBranchSchema),
  asyncHandler(repositories.createBranch)
);

// ── Push / Pull & Extension Sync Controls ────────────────────────────────────
router.post(
  '/:id/pull',
  member,
  requirePermission('repo:pull'),
  validate(pullSchema),
  asyncHandler(repositories.pull)
);

router.post(
  '/:id/push',
  member,
  requirePermission('repo:push'),
  validate(pushSchema),
  asyncHandler(repositories.push)
);

router.post(
  '/:id/sync-action',
  member,
  validate(syncActionSchema),
  asyncHandler(repositories.syncAction)
);

router.post(
  '/:id/regenerate-code',
  member,
  requirePermission('extension:manage'),
  asyncHandler(repositories.regenerateSyncCode)
);

// ── Pull Requests & Activity Log ─────────────────────────────────────────────
router.get(
  '/:id/pull-requests',
  member,
  requirePermission('repo:view'),
  validate(prListQuerySchema, 'query'),
  asyncHandler(repositories.listPullRequests)
);

router.get(
  '/:id/pull-requests/:prId',
  member,
  requirePermission('repo:view'),
  asyncHandler(repositories.getPullRequest)
);

router.post(
  '/:id/pull-requests',
  member,
  requirePermission('pr:create'),
  validate(createPrSchema),
  asyncHandler(repositories.createPullRequest)
);

router.post(
  '/:id/pull-requests/:prId/merge',
  member,
  requirePermission('pr:merge'),
  validate(mergePrSchema),
  asyncHandler(repositories.mergePullRequest)
);

router.post(
  '/:id/pull-requests/:prId/close',
  member,
  requirePermission('repo:view'),
  asyncHandler(repositories.closePullRequest)
);

router.get(
  '/:id/activity',
  member,
  requirePermission('repo:view'),
  validate(activityQuerySchema, 'query'),
  asyncHandler(repositories.listActivity)
);

// ── Collaborators & Access Management ────────────────────────────────────────
router.get(
  '/:id/collaborators',
  member,
  requirePermission('repo:view'),
  asyncHandler(repositories.listCollaborators)
);

router.post(
  '/:id/collaborators',
  member,
  requirePermission('repo:collaborators:manage'),
  validate(inviteCollaboratorSchema),
  asyncHandler(repositories.inviteCollaborator)
);

router.patch(
  '/:id/collaborators/:memberId',
  member,
  requirePermission('repo:collaborators:manage'),
  validate(updateCollaboratorSchema),
  asyncHandler(repositories.updateCollaboratorRole)
);

router.delete(
  '/:id/collaborators/:memberId',
  member,
  requirePermission('repo:collaborators:manage'),
  asyncHandler(repositories.removeCollaborator)
);

export default router;
