import express from 'express';
import crypto from 'crypto';
import prisma from '../prisma.js';

const router = express.Router();

// List commits for a project or task
router.get('/', async (req, res) => {
  try {
    const { projectId, taskId, limit = 50 } = req.query;
    const where = {};
    if (projectId) where.projectId = projectId;
    if (taskId) where.taskId = taskId;

    const commits = await prisma.commit.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: Number(limit),
      include: {
        author: true,
        task: {
          select: { id: true, key: true, title: true, status: true }
        }
      }
    });

    res.json(commits);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get single commit
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const commit = await prisma.commit.findFirst({
      where: {
        OR: [{ id }, { hash: id }]
      },
      include: {
        author: true,
        project: true,
        task: true
      }
    });

    if (!commit) {
      return res.status(404).json({ error: 'Commit not found' });
    }

    res.json(commit);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create a new Commit (GitHub style) and auto-resolve linked task (Jira style)
router.post('/', async (req, res) => {
  try {
    const {
      projectId,
      message,
      authorId,
      branch = 'main',
      files = [], // [{ path, name, content }]
      autoResolveTask = true
    } = req.body;

    let { taskId } = req.body;

    if (!projectId || !message) {
      return res.status(400).json({ error: 'projectId and message are required' });
    }

    // 1. If taskId is not explicitly provided, try to detect task key from commit message (e.g. #CAMPUS-102 or fixes #CAMPUS-102)
    if (!taskId) {
      const match = message.match(/#([A-Za-z0-9]+-\d+)/);
      if (match) {
        const detectedKey = match[1].toUpperCase();
        const foundTask = await prisma.task.findFirst({
          where: { key: detectedKey, projectId }
        });
        if (foundTask) {
          taskId = foundTask.id;
        }
      }
    }

    // 2. Generate a 7-character commit hash
    const hash = crypto.randomBytes(4).toString('hex').slice(0, 7);

    // 3. Determine file actions (CREATED / UPDATED / MODIFIED) and build rich diff summary
    const detailedFiles = [];
    for (const file of files) {
      if (!file?.path && !file?.name) continue;
      const filePath = file.path || file.name;
      const existing = await prisma.repoFile.findFirst({
        where: { projectId, path: filePath }
      });
      const size = file.content ? Buffer.byteLength(file.content, 'utf8') : (file.size || 0);
      const inferredAction = existing ? 'UPDATED' : 'CREATED';
      const action = ['CREATED', 'UPDATED', 'MODIFIED'].includes((file.action || '').toUpperCase())
        ? file.action.toUpperCase()
        : inferredAction;

      detailedFiles.push({
        path: filePath,
        name: file.name || filePath.split('/').pop(),
        action,
        size
      });
    }

    const changedFilesNames = detailedFiles.map((f) => f.path);
    const diffSummary = JSON.stringify({
      filesCount: detailedFiles.length || 1,
      fileList: changedFilesNames,
      detailedFiles,
      branch,
      timestamp: new Date().toISOString()
    });

    // 4. Create Commit in database
    const commit = await prisma.commit.create({
      data: {
        hash,
        message,
        branch,
        projectId,
        authorId: authorId || null,
        taskId: taskId || null,
        filesChanged: detailedFiles.length || 1,
        diffSummary
      },
      include: {
        author: true,
        task: true
      }
    });

    // 5. Update or insert repo files for this project
    for (const file of files) {
      if (!file.path) continue;
      const existing = await prisma.repoFile.findFirst({
        where: { projectId, path: file.path }
      });

      const size = file.content ? Buffer.byteLength(file.content, 'utf8') : (file.size || 0);

      if (existing) {
        await prisma.repoFile.update({
          where: { id: existing.id },
          data: {
            content: file.content !== undefined ? file.content : existing.content,
            size,
            lastCommitHash: hash,
            updatedAt: new Date()
          }
        });
      } else {
        await prisma.repoFile.create({
          data: {
            projectId,
            path: file.path,
            name: file.name || file.path.split('/').pop(),
            isDirectory: Boolean(file.isDirectory),
            content: file.content || '',
            size,
            lastCommitHash: hash
          }
        });
      }
    }

    // 6. Automation: If linked to a task and autoResolveTask is true, transition task to DONE!
    let updatedTask = null;
    if (taskId && autoResolveTask) {
      updatedTask = await prisma.task.update({
        where: { id: taskId },
        data: { status: 'DONE' },
        include: { assignee: true, subtasks: true }
      });

      // Add automated comment to the task
      if (authorId) {
        await prisma.taskComment.create({
          data: {
            taskId,
            userId: authorId,
            content: `🚀 **Auto-Resolved via Commit \`${hash}\`**:\n> ${message}\n\n*Code deliverables committed & task moved to Done.*`
          }
        });
      }
    }

    // 7. Emit real-time updates
    const io = req.app.get('io');
    if (io) {
      io.to(`project:${projectId}`).emit('commit:created', commit);
      if (updatedTask) {
        io.to(`project:${projectId}`).emit('task:status_changed', {
          taskId: updatedTask.id,
          status: 'DONE',
          task: updatedTask,
          linkedCommit: commit
        });
      }
    }

    res.status(201).json({
      commit,
      taskResolved: Boolean(updatedTask),
      updatedTask
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
