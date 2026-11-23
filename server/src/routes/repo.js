import express from 'express';
import multer from 'multer';
import { z } from 'zod';
import prisma from '../prisma.js';
import { asyncHandler, validate, badRequest, notFound, forbidden } from '../lib/http.js';
import { can } from '../lib/roles.js';
import { sanitizeRepoPath, basename } from '../lib/paths.js';
import { requireProject, requirePermission, fromParam } from '../middleware/project.js';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 100 } });

const MAX_CONTENT = 2 * 1024 * 1024;
const MAX_IMPORT_FILES = 250;

const pathQuery = z.object({ path: z.string().min(1).max(1024) });

const saveFileSchema = z.object({
  path: z.string().min(1).max(1024),
  content: z.string().max(MAX_CONTENT).default(''),
  isDirectory: z.boolean().default(false)
});

const importSchema = z.object({
  replace: z.boolean().default(false),
  files: z
    .array(
      z.object({
        path: z.string().min(1).max(1024),
        name: z.string().max(255).optional(),
        content: z.string().max(MAX_CONTENT).optional(),
        size: z.number().int().min(0).optional(),
        isDirectory: z.boolean().optional()
      })
    )
    .min(1)
    .max(MAX_IMPORT_FILES)
});

const member = requireProject(fromParam('projectId'));

/** Insert or update one repo file by (projectId, path). */
async function upsertRepoFile(tx, projectId, { path, name, content, size, isDirectory }) {
  const existing = await tx.repoFile.findFirst({ where: { projectId, path }, select: { id: true } });
  if (existing) {
    return tx.repoFile.update({
      where: { id: existing.id },
      data: { content, size, isDirectory: Boolean(isDirectory), updatedAt: new Date() }
    });
  }
  return tx.repoFile.create({
    data: { projectId, path, name: name || basename(path), isDirectory: Boolean(isDirectory), content, size }
  });
}

// List repository files (metadata only)
router.get(
  '/:projectId/files',
  member,
  asyncHandler(async (req, res) => {
    const files = await prisma.repoFile.findMany({
      where: { projectId: req.projectId },
      orderBy: [{ isDirectory: 'desc' }, { path: 'asc' }],
      select: { id: true, path: true, name: true, isDirectory: true, size: true, lastCommitHash: true, updatedAt: true }
    });
    res.json(files);
  })
);

// Get one file's content
router.get(
  '/:projectId/file',
  member,
  validate(pathQuery, 'query'),
  asyncHandler(async (req, res) => {
    const path = sanitizeRepoPath(req.query.path);
    const file = await prisma.repoFile.findFirst({ where: { projectId: req.projectId, path } });
    if (!file) throw notFound('File not found');
    res.json(file);
  })
);

// Multipart upload
router.post(
  '/:projectId/upload',
  member,
  requirePermission('repo:write'),
  upload.array('files'),
  asyncHandler(async (req, res) => {
    const uploadedFiles = req.files || [];
    if (uploadedFiles.length === 0) throw badRequest('No files uploaded');

    const folder = typeof req.body.folderPath === 'string' && req.body.folderPath.trim() ? sanitizeRepoPath(req.body.folderPath) : '';

    const savedFiles = await prisma.$transaction(
      async (tx) => {
        const saved = [];
        for (const file of uploadedFiles) {
          const path = sanitizeRepoPath(folder ? `${folder}/${file.originalname}` : file.originalname);
          saved.push(
            await upsertRepoFile(tx, req.projectId, {
              path,
              content: file.buffer.toString('utf8'),
              size: file.size,
              isDirectory: false
            })
          );
        }
        return saved;
      },
      { timeout: 20000 }
    );

    res.status(201).json({ message: `Successfully uploaded ${savedFiles.length} file(s)`, files: savedFiles });
  })
);

// Create or save a file from the browser editor
router.post(
  '/:projectId/file',
  member,
  requirePermission('repo:write'),
  validate(saveFileSchema),
  asyncHandler(async (req, res) => {
    const path = sanitizeRepoPath(req.body.path);
    const { content, isDirectory } = req.body;
    const file = await upsertRepoFile(prisma, req.projectId, {
      path,
      content,
      size: Buffer.byteLength(content, 'utf8'),
      isDirectory
    });
    res.json(file);
  })
);

// Delete a file
router.delete(
  '/:projectId/file',
  member,
  requirePermission('repo:write'),
  validate(pathQuery, 'query'),
  asyncHandler(async (req, res) => {
    const path = sanitizeRepoPath(req.query.path);
    const file = await prisma.repoFile.findFirst({ where: { projectId: req.projectId, path }, select: { id: true } });
    if (!file) throw notFound('File not found');
    await prisma.repoFile.delete({ where: { id: file.id } });
    res.json({ success: true, message: 'File deleted' });
  })
);

// Batch import a local workspace (File System Access API). `replace` wipes the repo first: admins only.
router.post(
  '/:projectId/import',
  member,
  requirePermission('repo:write'),
  validate(importSchema),
  asyncHandler(async (req, res) => {
    if (req.body.replace && !can(req.membership.role, 'repo:replace')) {
      throw forbidden('Only a Project Owner or Admin can replace the whole repository');
    }
    {
      // Validate every path before writing anything.
      const entries = req.body.files.map((entry) => {
        const path = sanitizeRepoPath(entry.path);
        const content = typeof entry.content === 'string' ? entry.content : '';
        return {
          path,
          name: entry.name || basename(path),
          content,
          size: Number.isFinite(entry.size) ? entry.size : Buffer.byteLength(content, 'utf8'),
          isDirectory: Boolean(entry.isDirectory)
        };
      });

      const saved = await prisma.$transaction(
        async (tx) => {
          if (req.body.replace) await tx.repoFile.deleteMany({ where: { projectId: req.projectId } });
          const out = [];
          for (const entry of entries) out.push(await upsertRepoFile(tx, req.projectId, entry));
          return out;
        },
        { timeout: 30000 }
      );

      res.status(201).json({ count: saved.length, files: saved });
    }
  })
);

export default router;
