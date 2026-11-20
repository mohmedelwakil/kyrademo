import express from 'express';
import multer from 'multer';
import prisma from '../prisma.js';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// Get all files in project repository
router.get('/:projectId/files', async (req, res) => {
  try {
    const { projectId } = req.params;
    const files = await prisma.repoFile.findMany({
      where: { projectId },
      orderBy: [{ isDirectory: 'desc' }, { path: 'asc' }],
      select: {
        id: true,
        path: true,
        name: true,
        isDirectory: true,
        size: true,
        lastCommitHash: true,
        updatedAt: true
      }
    });

    res.json(files);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get content of a specific file
router.get('/:projectId/file', async (req, res) => {
  try {
    const { projectId } = req.params;
    const { path } = req.query;

    if (!path) return res.status(400).json({ error: 'Path parameter is required' });

    const file = await prisma.repoFile.findFirst({
      where: { projectId, path: String(path) }
    });

    if (!file) {
      return res.status(404).json({ error: 'File not found' });
    }

    res.json(file);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Upload files via multipart form data
router.post('/:projectId/upload', upload.array('files'), async (req, res) => {
  try {
    const { projectId } = req.params;
    const { folderPath = '', commitMessage, authorId, taskId } = req.body;
    const uploadedFiles = req.files || [];

    if (uploadedFiles.length === 0) {
      return res.status(400).json({ error: 'No files uploaded' });
    }

    const savedFiles = [];
    for (const file of uploadedFiles) {
      const originalName = file.originalname;
      const cleanPath = folderPath
        ? `${folderPath.replace(/^\/|\/$/g, '')}/${originalName}`
        : originalName;

      let textContent = '';
      try {
        textContent = file.buffer.toString('utf8');
      } catch {
        textContent = '[Binary File]';
      }

      const existing = await prisma.repoFile.findFirst({
        where: { projectId, path: cleanPath }
      });

      if (existing) {
        const updated = await prisma.repoFile.update({
          where: { id: existing.id },
          data: {
            content: textContent,
            size: file.size,
            updatedAt: new Date()
          }
        });
        savedFiles.push(updated);
      } else {
        const created = await prisma.repoFile.create({
          data: {
            projectId,
            path: cleanPath,
            name: originalName,
            isDirectory: false,
            content: textContent,
            size: file.size
          }
        });
        savedFiles.push(created);
      }
    }

    res.status(201).json({
      message: `Successfully uploaded ${savedFiles.length} file(s)`,
      files: savedFiles
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create or save file content directly from browser editor
router.post('/:projectId/file', async (req, res) => {
  try {
    const { projectId } = req.params;
    const { path, content = '', isDirectory = false } = req.body;

    if (!path) return res.status(400).json({ error: 'path is required' });

    const cleanPath = path.replace(/^\//, '');
    const name = cleanPath.split('/').pop();
    const size = Buffer.byteLength(content, 'utf8');

    const existing = await prisma.repoFile.findFirst({
      where: { projectId, path: cleanPath }
    });

    let resultFile;
    if (existing) {
      resultFile = await prisma.repoFile.update({
        where: { id: existing.id },
        data: { content, size, updatedAt: new Date() }
      });
    } else {
      resultFile = await prisma.repoFile.create({
        data: {
          projectId,
          path: cleanPath,
          name,
          isDirectory,
          content,
          size
        }
      });
    }

    res.json(resultFile);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete a file
router.delete('/:projectId/file', async (req, res) => {
  try {
    const { projectId } = req.params;
    const { path } = req.query;

    const file = await prisma.repoFile.findFirst({
      where: { projectId, path: String(path) }
    });

    if (!file) return res.status(404).json({ error: 'File not found' });

    await prisma.repoFile.delete({ where: { id: file.id } });
    res.json({ success: true, message: 'File deleted' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Batch import local workspace files / connected directory
router.post('/:projectId/import', async (req, res) => {
  try {
    const { projectId } = req.params;
    const { files = [], replace = false } = req.body;

    if (!Array.isArray(files) || files.length === 0) {
      return res.status(400).json({ error: 'files array is required' });
    }

    if (replace) {
      await prisma.repoFile.deleteMany({ where: { projectId } });
    }

    const saved = [];
    for (const entry of files.slice(0, 250)) {
      if (!entry?.path) continue;
      const cleanPath = String(entry.path).replace(/^\/+/, '');
      const name = entry.name || cleanPath.split('/').pop();
      const content = typeof entry.content === 'string' ? entry.content : '';
      const size = Number.isFinite(entry.size) ? entry.size : Buffer.byteLength(content, 'utf8');

      const existing = await prisma.repoFile.findFirst({
        where: { projectId, path: cleanPath }
      });

      if (existing) {
        const updated = await prisma.repoFile.update({
          where: { id: existing.id },
          data: {
            content,
            size,
            isDirectory: Boolean(entry.isDirectory),
            updatedAt: new Date()
          }
        });
        saved.push(updated);
      } else {
        const created = await prisma.repoFile.create({
          data: {
            projectId,
            path: cleanPath,
            name,
            isDirectory: Boolean(entry.isDirectory),
            content,
            size
          }
        });
        saved.push(created);
      }
    }

    res.status(201).json({ count: saved.length, files: saved });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
