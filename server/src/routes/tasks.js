import express from 'express';
import prisma from '../prisma.js';

const router = express.Router();

// List tasks with filters
router.get('/', async (req, res) => {
  try {
    const { projectId, status, priority, assigneeId, search } = req.query;
    const where = {};

    if (projectId) where.projectId = projectId;
    if (status) where.status = status;
    if (priority) where.priority = priority;
    if (assigneeId) where.assigneeId = assigneeId;
    if (search) {
      where.OR = [
        { title: { contains: search } },
        { description: { contains: search } },
        { key: { contains: search } }
      ];
    }

    const tasks = await prisma.task.findMany({
      where,
      orderBy: [{ order: 'asc' }, { createdAt: 'desc' }],
      include: {
        assignee: true,
        subtasks: true,
        commits: {
          select: { id: true, hash: true, message: true, createdAt: true, author: true }
        },
        _count: { select: { comments: true } }
      }
    });

    res.json(tasks);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get single task by ID or Key
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const task = await prisma.task.findFirst({
      where: {
        OR: [{ id }, { key: id.toUpperCase() }]
      },
      include: {
        project: true,
        assignee: true,
        subtasks: { orderBy: { createdAt: 'asc' } },
        commits: {
          include: { author: true },
          orderBy: { createdAt: 'desc' }
        },
        comments: {
          include: { user: true },
          orderBy: { createdAt: 'asc' }
        }
      }
    });

    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }

    res.json(task);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create task with auto-generated key (e.g. CAMPUS-101)
router.post('/', async (req, res) => {
  try {
    const {
      projectId,
      title,
      description,
      status = 'TODO',
      priority = 'MEDIUM',
      type = 'FEATURE',
      storyPoints = 3,
      dueDate,
      assigneeId,
      subtasks = []
    } = req.body;

    if (!projectId || !title) {
      return res.status(400).json({ error: 'projectId and title are required' });
    }

    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    // Count existing tasks in project to calculate next key
    const taskCount = await prisma.task.count({ where: { projectId } });
    const nextKey = `${project.key}-${101 + taskCount}`;

    const task = await prisma.task.create({
      data: {
        key: nextKey,
        title,
        description: description || '',
        status,
        priority,
        type,
        storyPoints: Number(storyPoints) || 3,
        dueDate: dueDate ? new Date(dueDate) : null,
        projectId,
        assigneeId: assigneeId || null,
        subtasks: {
          create: (subtasks || []).map((st) => ({
            title: typeof st === 'string' ? st : st.title,
            completed: false
          }))
        }
      },
      include: {
        assignee: true,
        subtasks: true,
        commits: true
      }
    });

    // Notify connected clients via socket if available
    const io = req.app.get('io');
    if (io) {
      io.to(`project:${projectId}`).emit('task:created', task);
    }

    res.status(201).json(task);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update task
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      title,
      description,
      status,
      priority,
      type,
      storyPoints,
      dueDate,
      assigneeId,
      order
    } = req.body;

    const existingTask = await prisma.task.findUnique({
      where: { id },
      include: { project: { include: { members: true } } }
    });

    if (!existingTask) {
      return res.status(404).json({ error: 'Task not found' });
    }

    // Role-based deadline check: Only Admin or Project Owner/Lead can modify/extend deadlines
    if (dueDate !== undefined) {
      const newDue = dueDate ? new Date(dueDate).getTime() : null;
      const oldDue = existingTask.dueDate ? new Date(existingTask.dueDate).getTime() : null;

      if (newDue !== oldDue) {
        const callerRole = (req.headers['x-user-role'] || req.body.userRole || '').trim().toLowerCase();
        const callerId = req.headers['x-user-id'] || req.body.userId || '';
        const callerEmail = req.headers['x-user-email'] || req.body.userEmail || '';

        // Check if user is a Lead/Admin in project members
        const member = existingTask.project.members.find(
          (m) => (callerId && m.userId === callerId) || (callerEmail && m.email.toLowerCase() === callerEmail.toLowerCase())
        );

        const isLeadOrAdmin =
          callerRole === 'admin' ||
          callerRole === 'lead' ||
          callerRole === 'owner' ||
          callerRole === 'project owner' ||
          (member && ['lead', 'admin', 'owner'].includes(member.role.toLowerCase()));

        // If explicitly a Developer, or non-admin member trying to change deadline, reject
        if (!isLeadOrAdmin && (callerRole === 'developer' || (member && member.role.toLowerCase() === 'developer'))) {
          return res.status(403).json({
            error: 'Permission denied: Only the Project Owner or Admin can extend or modify task deadlines. Developers must work within the set time range.'
          });
        }
      }
    }

    const data = {};
    if (title !== undefined) data.title = title;
    if (description !== undefined) data.description = description;
    if (status !== undefined) data.status = status;
    if (priority !== undefined) data.priority = priority;
    if (type !== undefined) data.type = type;
    if (storyPoints !== undefined) data.storyPoints = Number(storyPoints);
    if (dueDate !== undefined) data.dueDate = dueDate ? new Date(dueDate) : null;
    if (assigneeId !== undefined) data.assigneeId = assigneeId || null;
    if (order !== undefined) data.order = Number(order);

    const updated = await prisma.task.update({
      where: { id },
      data,
      include: {
        assignee: true,
        subtasks: true,
        commits: true
      }
    });

    const io = req.app.get('io');
    if (io) {
      io.to(`project:${updated.projectId}`).emit('task:updated', updated);
    }

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update task status only (Kanban drag-and-drop quick endpoint)
router.put('/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status, order } = req.body;

    const validStatuses = ['TODO', 'IN_PROGRESS', 'REVIEW', 'DONE'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` });
    }

    const updated = await prisma.task.update({
      where: { id },
      data: {
        status,
        ...(order !== undefined ? { order: Number(order) } : {})
      },
      include: {
        assignee: true,
        subtasks: true,
        commits: true
      }
    });

    const io = req.app.get('io');
    if (io) {
      io.to(`project:${updated.projectId}`).emit('task:status_changed', {
        taskId: id,
        status,
        task: updated
      });
    }

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete task
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const task = await prisma.task.delete({ where: { id } });

    const io = req.app.get('io');
    if (io) {
      io.to(`project:${task.projectId}`).emit('task:deleted', { taskId: id });
    }

    res.json({ success: true, message: 'Task deleted' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Subtasks endpoints
router.post('/:id/subtasks', async (req, res) => {
  try {
    const { id } = req.params;
    const { title } = req.body;
    if (!title) return res.status(400).json({ error: 'Title is required' });

    const subtask = await prisma.subtask.create({
      data: { taskId: id, title, completed: false }
    });
    res.status(201).json(subtask);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/subtasks/:subtaskId', async (req, res) => {
  try {
    const { subtaskId } = req.params;
    const { completed, title } = req.body;

    const updated = await prisma.subtask.update({
      where: { id: subtaskId },
      data: {
        ...(completed !== undefined ? { completed: Boolean(completed) } : {}),
        ...(title !== undefined ? { title } : {})
      }
    });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/subtasks/:subtaskId', async (req, res) => {
  try {
    const { subtaskId } = req.params;
    await prisma.subtask.delete({ where: { id: subtaskId } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Comments endpoints
router.post('/:id/comments', async (req, res) => {
  try {
    const { id } = req.params;
    const { content, userId } = req.body;
    if (!content || !userId) {
      return res.status(400).json({ error: 'content and userId are required' });
    }

    const comment = await prisma.taskComment.create({
      data: { taskId: id, content, userId },
      include: { user: true }
    });
    res.status(201).json(comment);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
