import express from 'express';
import prisma from '../prisma.js';

const router = express.Router();

// Get chat messages for a project
router.get('/:projectId', async (req, res) => {
  try {
    const { projectId } = req.params;
    const { limit = 100 } = req.query;

    const messages = await prisma.chatMessage.findMany({
      where: { projectId },
      orderBy: { createdAt: 'asc' },
      take: Number(limit),
      include: {
        user: true
      }
    });

    res.json(messages);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Post a chat message
router.post('/:projectId', async (req, res) => {
  try {
    const { projectId } = req.params;
    const { message, userId } = req.body;

    if (!message || !userId) {
      return res.status(400).json({ error: 'message and userId are required' });
    }

    const createdMessage = await prisma.chatMessage.create({
      data: {
        projectId,
        userId,
        message: message.trim()
      },
      include: {
        user: true
      }
    });

    // Broadcast message to room
    const io = req.app.get('io');
    if (io) {
      io.to(`project:${projectId}`).emit('chat:message', createdMessage);
    }

    res.status(201).json(createdMessage);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
