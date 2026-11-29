/**
 * Kyra — domain vocabularies for the Phase 2 models.
 *
 * Prisma cannot express enums on SQLite, so these lists are the authority for
 * the corresponding String columns and are enforced by Zod at the API boundary.
 */
import { z } from 'zod';

export const SPRINT_STATUSES = ['PLANNED', 'ACTIVE', 'COMPLETED'];
export const BRANCH_STATUSES = ['ACTIVE', 'MERGE_REQUESTED', 'MERGED', 'ARCHIVED'];
export const BLOCKER_SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
export const BLOCKER_STATUSES = ['OPEN', 'ACKNOWLEDGED', 'RESOLVED'];
export const REPO_VISIBILITIES = ['PUBLIC', 'PRIVATE'];
export const PULL_REQUEST_STATUSES = ['OPEN', 'MERGED', 'CLOSED'];
export const SYNC_ACTION_TYPES = ['PUSH', 'PULL', 'SYNC', 'CLONE'];

export const NOTIFICATION_TYPES = [
  'BLOCKER_REPORTED',
  'BLOCKER_RESOLVED',
  'TASK_ASSIGNED',
  'ROLE_CHANGED',
  'MENTIONED',
  'AI_SUGGESTION',
  'SPRINT_CHANGED',
  'REPO_INVITED',
  'PR_OPENED',
  'PR_MERGED',
  'PR_CLOSED'
];

export const DEFAULT_BRANCH = 'main';

const upper = (values) =>
  z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(z.enum(values));

export const zSprintStatus = upper(SPRINT_STATUSES);
export const zBlockerSeverity = upper(BLOCKER_SEVERITIES);
export const zBlockerStatus = upper(BLOCKER_STATUSES);

/**
 * Git-like branch name. Rejects the shapes that would make a ref ambiguous or
 * let a name escape its project namespace.
 */
export const zBranchName = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[A-Za-z0-9._/-]+$/, 'Branch names may contain letters, digits, ".", "_", "-" and "/"')
  .refine((b) => !b.includes('..'), 'Branch names may not contain ".."')
  .refine((b) => !b.startsWith('/') && !b.endsWith('/'), 'Branch names may not start or end with "/"')
  .refine((b) => !b.startsWith('-'), 'Branch names may not start with "-"')
  .refine((b) => !b.endsWith('.lock'), 'Branch names may not end with ".lock"');

/** A skill a developer claims, with a 1–5 mastery level. */
export const zSkill = z.object({
  name: z.string().trim().min(1).max(60),
  level: z.coerce.number().int().min(1).max(5).default(3)
});
