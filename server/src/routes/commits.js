import express from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import prisma from '../prisma.js';
import { asyncHandler, validate, badRequest } from '../lib/http.js';
import { publicUser } from '../lib/selects.js';
import { can } from '../lib/roles.js';
import { sanitizeRepoPath, basename } from '../lib/paths.js';
import { requireProject, requirePermission, fromQuery, fromBody, fromCommit } from '../middleware/project.js';

const router = express.Router();

const taskSummary = { select: { id: true, key: true, title: true, status: true, assigneeId: true } };
const MAX_FILE_BYTES = 2 * 1024 * 1024;

const listQuery = z.object({
  projectId: z.string().min(1),
  taskId: z.string().min(1).optional(),
  branch: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(50)
});

const branchName = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[A-Za-z0-9._/-]+$/, 'Branch names may contain letters, digits, ".", "_", "-" and "/"')
  .refine((b) => !b.includes('..') && !b.startsWith('/') && !b.endsWith('/'), 'Invalid branch name');

const createSchema = z.object({
  projectId: z.string().min(1),
  message: z.string().trim().min(1).max(5000),
  branch: branchName.default('main'),
  taskId: z.string().min(1).nullable().optional(),
  autoResolveTask: z.boolean().default(true),
  files: z
    .array(
      z.object({
        path: z.string().min(1).max(1024).optional(),
        name: z.string().max(255).optional(),
        content: z.string().max(MAX_FILE_BYTES).optional(),
        size: z.number().int().min(0).optional(),
        isDirectory: z.boolean().optional(),
        action: z.string().max(20).optional()
      })
    )
    .max(500)
    .default([])
});

async function uniqueShortHash(tx) {
  for (let i = 0; i < 5; i++) {
    const hash = crypto.randomBytes(4).toString('hex').slice(0, 7);
    if (!(await tx.commit.findUnique({ where: { hash }, select: { id: true } }))) return hash;
  }
  return crypto.randomBytes(6).toString('hex');
}

// List commits for a project (optionally one task / branch)
router.get(
  '/',
  requireProject(fromQuery('projectId')),
  validate(listQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { taskId, branch, limit } = req.query;
    const commits = await prisma.commit.findMany({
      where: { projectId: req.projectId, ...(taskId ? { taskId } : {}), ...(branch ? { branch } : {}) },
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: { author: publicUser, task: taskSummary }
    });
    res.json(commits);
  })
);

// Get single commit by id or hash
router.get(
  '/:id',
  requireProject(fromCommit('id')),
  asyncHandler(async (req, res) => {
    const commit = await prisma.commit.findUnique({
      where: { id: req.commit.id },
      include: {
        author: publicUser,
        project: { select: { id: true, key: true, title: true } },
        task: taskSummary
      }
    });
    res.json(commit);
  })
);

// Create a commit and (optionally) auto-resolve its linked task.
// Author is always the authenticated user. Task auto-resolution only happens when
// the author may progress that task (its assignee, or a project admin).
router.post(
  '/',
  requireProject(fromBody('projectId')),
  requirePermission('commit:create'),
  validate(createSchema),
  asyncHandler(async (req, res) => {
    const { message, branch, files, autoResolveTask } = req.body;
    const projectId = req.projectId;
    let { taskId } = req.body;

    // Resolve the linked task — must belong to THIS project.
    let task = null;
    if (taskId) {
      task = await prisma.task.findFirst({ where: { id: taskId, projectId }, select: taskSummary.select });
      if (!task) throw badRequest('Linked task does not belong to this project');
    } else {
      const match = message.match(/#([A-Za-z0-9]+-\d+)/);
      if (match) {
        task = await prisma.task.findFirst({
          where: { key: match[1].toUpperCase(), projectId },
          select: taskSummary.select
        });
      }
    }
    taskId = task?.id ?? null;

    // Normalize file paths (POSIX, no traversal) up front so bad input fails before any write.
    const normalizedFiles = files
      .filter((f) => f.path || f.name)
      .map((f) => {
        const path = sanitizeRepoPath(f.path || f.name);
        return { ...f, path, name: f.name || basename(path) };
      });

    const mayResolve =
      Boolean(task) &&
      autoResolveTask &&
      (can(req.membership.role, 'task:progress:any') || task.assigneeId === req.user.id);

    const result = await prisma.$transaction(async (tx) => {
      const existingFiles = normalizedFiles.length
        ? await tx.repoFile.findMany({
            where: { projectId, path: { in: normalizedFiles.map((f) => f.path) } },
            select: { id: true, path: true, content: true }
          })
        : [];
      const existingByPath = new Map(existingFiles.map((f) => [f.path, f]));

      const detailedFiles = normalizedFiles.map((file) => {
        const size = file.content ? Buffer.byteLength(file.content, 'utf8') : file.size || 0;
        const inferred = existingByPath.has(file.path) ? 'UPDATED' : 'CREATED';
        const requested = (file.action || '').toUpperCase();
        const action = ['CREATED', 'UPDATED', 'MODIFIED'].includes(requested) ? requested : inferred;
        return { path: file.path, name: file.name, action, size };
      });

      const hash = await uniqueShortHash(tx);
      const commit = await tx.commit.create({
        data: {
          hash,
          message,
          branch,
          projectId,
          authorId: req.user.id,
          taskId,
          filesChanged: detailedFiles.length || 1,
          diffSummary: JSON.stringify({
            filesCount: detailedFiles.length || 1,
            fileList: detailedFiles.map((f) => f.path),
            detailedFiles,
            branch,
            timestamp: new Date().toISOString()
          })
        },
        include: { author: publicUser, task: taskSummary }
      });

      for (const file of normalizedFiles) {
        const size = file.content ? Buffer.byteLength(file.content, 'utf8') : file.size || 0;
        const existing = existingByPath.get(file.path);
        if (existing) {
          await tx.repoFile.update({
            where: { id: existing.id },
            data: {
              content: file.content !== undefined ? file.content : existing.content,
              size,
              lastCommitHash: hash,
              updatedAt: new Date()
            }
          });
        } else {
          await tx.repoFile.create({
            data: {
              projectId,
              path: file.path,
              name: file.name,
              isDirectory: Boolean(file.isDirectory),
              content: file.content || '',
              size,
              lastCommitHash: hash
            }
          });
        }
      }

      let updatedTask = null;
      if (mayResolve) {
        updatedTask = await tx.task.update({
          where: { id: taskId },
          data: { status: 'DONE' },
          include: { assignee: publicUser, subtasks: true }
        });
        await tx.taskComment.create({
          data: {
            taskId,
            userId: req.user.id,
            content: `🚀 **Auto-Resolved via Commit \`${hash}\`**:\n> ${message}\n\n*Code deliverables committed & task moved to Done.*`
          }
        });
      }

      return { commit, updatedTask };
    }, { timeout: 20000 });

    const io = req.app.get('io');
    io?.to(`project:${projectId}`).emit('commit:created', result.commit);
    if (result.updatedTask) {
      io?.to(`project:${projectId}`).emit('task:status_changed', {
        taskId: result.updatedTask.id,
        status: 'DONE',
        task: result.updatedTask,
        linkedCommit: result.commit
      });
    }

    res.status(201).json({
      commit: result.commit,
      taskResolved: Boolean(result.updatedTask),
      updatedTask: result.updatedTask,
      ...(task && autoResolveTask && !mayResolve
        ? { taskResolveSkipped: 'Only the task assignee or a project admin can auto-resolve this task' }
        : {})
    });
  })
);

export default router;
