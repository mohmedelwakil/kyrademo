/**
 * Kyra — Task domain constants & helpers shared by task, commit and AI routes.
 */
import { z } from 'zod';
import prisma from '../prisma.js';
import { badRequest } from './http.js';

export const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'REVIEW', 'DONE'];
export const TASK_TYPES = ['FEATURE', 'STORY', 'BUG', 'TASK', 'DOCS', 'EPIC'];
export const TASK_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];
export const STORY_POINTS = [0, 1, 2, 3, 5, 8, 13, 21];

/** Snap any number onto the Fibonacci story-point scale. */
export function snapStoryPoints(value, fallback = 3) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  // Ties round UP (4 → 5): under-estimating is the costlier mistake.
  return STORY_POINTS.reduce((best, p) => (Math.abs(p - n) <= Math.abs(best - n) ? p : best), STORY_POINTS[0]);
}

const upper = (values) =>
  z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(z.enum(values));

export const zStatus = upper(TASK_STATUSES);
export const zType = upper(TASK_TYPES);
export const zPriority = upper(TASK_PRIORITIES);
export const zStoryPoints = z.coerce.number().refine((n) => STORY_POINTS.includes(n), {
  message: `Story points must be one of ${STORY_POINTS.join(', ')}`
});

/** Throws 400 unless `userId` is an ACTIVE member of the project. */
export async function assertAssignableMember(projectId, userId) {
  if (!userId) return;
  const member = await prisma.projectMember.findFirst({
    where: { projectId, userId, status: 'ACTIVE' },
    select: { id: true }
  });
  if (!member) throw badRequest('Assignee must be an active member of this project');
}

/**
 * Next task key (e.g. CAMPUS-118). Uses the highest existing suffix rather than
 * count(), which produced duplicate keys after deletions.
 */
export async function nextTaskKey(tx, project) {
  const keys = await tx.task.findMany({ where: { projectId: project.id }, select: { key: true } });
  const max = keys.reduce((m, { key }) => {
    const n = parseInt(key.split('-').pop(), 10);
    return Number.isFinite(n) && n > m ? n : m;
  }, 100);
  return `${project.key}-${max + 1}`;
}

/** Date input that accepts ISO strings/timestamps, and treats '' / null as null. */
export const zNullableDate = z.preprocess(
  (v) => (v === '' || v === undefined ? (v === '' ? null : undefined) : v),
  z.coerce.date().nullable()
);
