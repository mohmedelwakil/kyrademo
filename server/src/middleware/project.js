/**
 * Kyra — Project-scoped authorization.
 *
 * Every project-scoped route resolves the target project from the REQUEST
 * RESOURCE (params, or the task/commit/subtask it touches) — never from a
 * client-supplied role or user id — then loads the caller's membership.
 *
 *   router.put('/:id', requireAuth, requireProject(fromTask('id')), requirePermission('task:edit'), handler)
 *
 * Sets: req.projectId, req.membership ({ id, role (canonical), rawRole }), and
 * optionally req.task / req.commit when resolved through those resources.
 */
import prisma from '../prisma.js';
import { normalizeRole, can } from '../lib/roles.js';
import { badRequest, forbidden, notFound } from '../lib/http.js';
import { normalizeConnectionCode } from '../lib/connectionCode.js';

/** Load the caller's ACTIVE membership in a project (or null). */
export async function findMembership(projectId, userId) {
  if (!projectId || !userId) return null;
  const member = await prisma.projectMember.findFirst({
    where: { projectId, userId, status: 'ACTIVE' },
    select: { id: true, role: true, userId: true, projectId: true }
  });
  if (!member) return null;
  return { ...member, rawRole: member.role, role: normalizeRole(member.role) };
}

// ── Project resolvers ──────────────────────────────────────────────────────
// Each returns { projectId, ...cachedResources } or throws 400/404.

export const fromParam = (name = 'id') => async (req) => {
  const projectId = req.params[name];
  if (!projectId) throw badRequest(`Missing project id parameter "${name}"`);
  return { projectId };
};

export const fromBody = (name = 'projectId') => async (req) => {
  const projectId = req.body?.[name];
  if (!projectId || typeof projectId !== 'string') throw badRequest(`${name} is required`);
  return { projectId };
};

export const fromQuery = (name = 'projectId') => async (req) => {
  const projectId = req.query?.[name];
  if (!projectId || typeof projectId !== 'string') throw badRequest(`${name} query parameter is required`);
  return { projectId };
};

export const fromTask = (param = 'id') => async (req) => {
  const ref = req.params[param];
  const task = await prisma.task.findFirst({
    where: { OR: [{ id: ref }, { key: String(ref).toUpperCase() }] },
    select: { id: true, key: true, projectId: true, assigneeId: true, status: true }
  });
  if (!task) throw notFound('Task not found');
  return { projectId: task.projectId, task };
};

export const fromSubtask = (param = 'subtaskId') => async (req) => {
  const subtask = await prisma.subtask.findUnique({
    where: { id: req.params[param] },
    select: { id: true, task: { select: { id: true, projectId: true, assigneeId: true } } }
  });
  if (!subtask) throw notFound('Subtask not found');
  return { projectId: subtask.task.projectId, task: subtask.task, subtask };
};

export const fromCommit = (param = 'id') => async (req) => {
  const ref = req.params[param];
  const commit = await prisma.commit.findFirst({
    where: { OR: [{ id: ref }, { hash: ref }] },
    select: { id: true, projectId: true }
  });
  if (!commit) throw notFound('Commit not found');
  return { projectId: commit.projectId, commit };
};

export const fromBranch = (param = 'id') => async (req) => {
  const branch = await prisma.branch.findUnique({ where: { id: req.params[param] }, select: { id: true, projectId: true } });
  if (!branch) throw notFound('Branch not found');
  return { projectId: branch.projectId, branch };
};

export const fromBlocker = (param = 'id') => async (req) => {
  const blocker = await prisma.blocker.findUnique({ where: { id: req.params[param] } });
  if (!blocker) throw notFound('Blocker not found');
  return { projectId: blocker.projectId, blocker };
};

export const fromSprint = (param = 'id') => async (req) => {
  const sprint = await prisma.sprint.findUnique({ where: { id: req.params[param] } });
  if (!sprint) throw notFound('Sprint not found');
  return { projectId: sprint.projectId, sprint };
};

/**
 * Resolve a project from the VS Code extension's connection code in the body.
 * An unknown code is a 404, exactly like a project the caller is not in.
 */
export const fromConnectionCode = (name = 'connectionCode') => async (req) => {
  const code = normalizeConnectionCode(req.body?.[name]);
  if (!code) throw badRequest('connectionCode must look like KYRA-XXXX-XXXX');
  const project = await prisma.project.findUnique({ where: { connectionCode: code }, select: { id: true } });
  if (!project) throw notFound('Project not found');
  return { projectId: project.id };
};

/**
 * Require the authenticated user to be an ACTIVE member of the resolved project.
 * Returns 404 (not 403) for non-members so project existence is not disclosed.
 */
export const requireProject = (resolver) => async (req, res, next) => {
  try {
    const resolved = await resolver(req);
    const membership = await findMembership(resolved.projectId, req.user.id);
    if (!membership) throw notFound('Project not found');

    req.projectId = resolved.projectId;
    req.membership = membership;
    // What services receive instead of the Express request.
    req.actor = { user: req.user, membership };
    // The resolved resource (req.task, req.branch, req.blocker, …) for the handler.
    const { projectId: _ignored, ...resources } = resolved;
    Object.assign(req, resources);
    next();
  } catch (err) {
    next(err);
  }
};

/** Require one of the given canonical roles (use after requireProject). */
export const requireProjectRole = (roles) => (req, res, next) => {
  if (!req.membership) return next(forbidden());
  if (!roles.includes(req.membership.role)) {
    return next(forbidden(`Forbidden: requires role ${roles.join(' or ')}`));
  }
  next();
};

/** Require a named permission from lib/roles.js (use after requireProject). */
export const requirePermission = (permission) => (req, res, next) => {
  if (!req.membership || !can(req.membership.role, permission)) {
    return next(forbidden(`Forbidden: your project role cannot perform "${permission}"`));
  }
  next();
};

/** True when the caller may act on req.task as its assignee or as an admin. */
export function canProgressTask(req) {
  if (can(req.membership.role, 'task:progress:any')) return true;
  return (
    can(req.membership.role, 'task:progress:own') &&
    Boolean(req.task?.assigneeId) &&
    req.task.assigneeId === req.user.id
  );
}
