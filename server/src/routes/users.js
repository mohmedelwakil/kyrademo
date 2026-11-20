import express from 'express';
import prisma from '../prisma.js';

const router = express.Router();

// List all users / team members
router.get('/', async (req, res) => {
  try {
    const users = await prisma.user.findMany({
      orderBy: { createdAt: 'asc' },
      include: {
        _count: {
          select: { tasks: true, commits: true }
        }
      }
    });
    res.json(users);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create user
router.post('/', async (req, res) => {
  try {
    const { name, email, role, avatar } = req.body;
    const user = await prisma.user.create({
      data: {
        name,
        email: email || `${name.toLowerCase().replace(/\s+/g, '')}@devorbit.local`,
        role: role || 'Developer',
        avatar: avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${name}`
      }
    });
    res.status(201).json(user);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
