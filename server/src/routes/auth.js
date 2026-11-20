import express from 'express';
import bcrypt from 'bcryptjs';
import prisma from '../prisma.js';
import { generateToken, requireAuth } from '../middleware/auth.js';

const router = express.Router();

// Register new user
router.post('/register', async (req, res) => {
  try {
    const { name, email, password, role, organization, avatar, bio } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required' });
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return res.status(400).json({ error: 'An account with this email already exists' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        role: role || 'Fullstack Developer',
        organization: organization || 'University Project Team',
        avatar: avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${name}`,
        bio: bio || 'Passionate software builder building next-gen apps.'
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        avatar: true,
        bio: true,
        organization: true,
        createdAt: true
      }
    });

    const token = generateToken(user);
    res.status(201).json({ token, user });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    if (user.password) {
      const match = await bcrypt.compare(password, user.password);
      if (!match) {
        return res.status(401).json({ error: 'Invalid email or password' });
      }
    }

    const safeUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      avatar: user.avatar,
      bio: user.bio,
      organization: user.organization,
      createdAt: user.createdAt
    };

    const token = generateToken(safeUser);
    res.json({ token, user: safeUser });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Demo 1-Click Persona Login
router.post('/demo-login', async (req, res) => {
  try {
    const { userId, email } = req.body;

    const user = await prisma.user.findFirst({
      where: {
        OR: [{ id: userId || '' }, { email: email || '' }]
      }
    });

    if (!user) {
      return res.status(404).json({ error: 'Demo user persona not found' });
    }

    const safeUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      avatar: user.avatar,
      bio: user.bio,
      organization: user.organization,
      createdAt: user.createdAt
    };

    const token = generateToken(safeUser);
    res.json({ token, user: safeUser });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get current authenticated user profile
router.get('/me', requireAuth, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        avatar: true,
        bio: true,
        organization: true,
        createdAt: true,
        _count: {
          select: { tasks: true, commits: true }
        }
      }
    });

    const doneTasksCount = await prisma.task.count({
      where: { assigneeId: req.user.id, status: 'DONE' }
    });

    res.json({
      ...user,
      stats: {
        assignedTasks: user._count.tasks,
        completedTasks: doneTasksCount,
        commitsCount: user._count.commits
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update profile
router.put('/profile', requireAuth, async (req, res) => {
  try {
    const { name, role, avatar, bio, organization } = req.body;

    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data: {
        ...(name ? { name } : {}),
        ...(role ? { role } : {}),
        ...(avatar ? { avatar } : {}),
        ...(bio !== undefined ? { bio } : {}),
        ...(organization ? { organization } : {})
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        avatar: true,
        bio: true,
        organization: true,
        createdAt: true
      }
    });

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete user profile / account
router.delete('/profile', requireAuth, async (req, res) => {
  try {
    await prisma.user.delete({
      where: { id: req.user.id }
    });
    res.json({ message: 'Profile deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
