import express from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import prisma from '../prisma.js';
import { config } from '../config/index.js';
import { generateToken, requireAuth } from '../middleware/auth.js';
import { asyncHandler, validate, badRequest, unauthorized } from '../lib/http.js';
import { selfUserSelect } from '../lib/selects.js';

const router = express.Router();

// Brute-force protection on credential endpoints
const credentialLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.isProduction ? 20 : 200,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again in a few minutes.' }
});

const email = z.string().trim().toLowerCase().email().max(254);
const optionalText = (max) => z.string().trim().max(max).optional();

const registerSchema = z.object({
  name: z.string().trim().min(1).max(80),
  email,
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  role: optionalText(80), // technical title, e.g. "Frontend Engineer" — not a project role
  organization: optionalText(120),
  avatar: z.string().trim().url().max(2048).optional(),
  bio: optionalText(500)
});

const loginSchema = z.object({
  email,
  password: z.string().min(1).max(128)
});

const profileSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  role: optionalText(80),
  avatar: z.string().trim().url().max(2048).optional(),
  bio: z.string().trim().max(500).optional(),
  organization: optionalText(120)
});

// A constant hash so login timing doesn't reveal whether an email exists.
const DUMMY_HASH = bcrypt.hashSync('kyra-timing-equalizer', 10);

// Register new user
router.post(
  '/register',
  credentialLimiter,
  validate(registerSchema),
  asyncHandler(async (req, res) => {
    const { name, email: cleanEmail, password, role, organization, avatar, bio } = req.body;

    const existing = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (existing) throw badRequest('An account with this email already exists');

    const hashedPassword = await bcrypt.hash(password, config.bcryptRounds);
    const user = await prisma.user.create({
      data: {
        name,
        email: cleanEmail,
        password: hashedPassword,
        role: role || 'Fullstack Developer',
        organization: organization || 'University Project Team',
        avatar: avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(name)}`,
        bio: bio || 'Passionate software builder building next-gen apps.'
      },
      select: selfUserSelect
    });

    // Attach any pending project invitations addressed to this email.
    // NOTE: email ownership is not verified (no mail provider yet) — see README security notes.
    await prisma.projectMember.updateMany({
      where: { email: cleanEmail, userId: null },
      data: { userId: user.id, status: 'ACTIVE', joinedAt: new Date(), inviteToken: null }
    });

    res.status(201).json({ token: generateToken(user), user });
  })
);

// Login
router.post(
  '/login',
  credentialLimiter,
  validate(loginSchema),
  asyncHandler(async (req, res) => {
    const { email: cleanEmail, password } = req.body;

    const user = await prisma.user.findUnique({ where: { email: cleanEmail } });
    // Accounts without a password hash can never log in with a password.
    const match = await bcrypt.compare(password, user?.password || DUMMY_HASH);
    if (!user || !user.password || !match) throw unauthorized('Invalid email or password');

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

    res.json({ token: generateToken(safeUser), user: safeUser });
  })
);

// NOTE: the former POST /auth/demo-login issued a token for any email with no
// password (account takeover). It has been removed; demo personas log in with
// the seeded credentials instead.

// Get current authenticated user profile
router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const [user, doneTasksCount] = await Promise.all([
      prisma.user.findUnique({
        where: { id: req.user.id },
        select: { ...selfUserSelect, _count: { select: { tasks: true, commits: true } } }
      }),
      prisma.task.count({ where: { assigneeId: req.user.id, status: 'DONE' } })
    ]);

    const { _count, ...rest } = user;
    res.json({
      ...rest,
      stats: {
        assignedTasks: _count.tasks,
        completedTasks: doneTasksCount,
        commitsCount: _count.commits
      }
    });
  })
);

// Update own profile (technical title, bio, avatar...). Project roles are NOT editable here.
router.put(
  '/profile',
  requireAuth,
  validate(profileSchema),
  asyncHandler(async (req, res) => {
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
      select: selfUserSelect
    });
    res.json(updated);
  })
);

// Delete own account
router.delete(
  '/profile',
  requireAuth,
  asyncHandler(async (req, res) => {
    await prisma.user.delete({ where: { id: req.user.id } });
    res.json({ message: 'Profile deleted successfully' });
  })
);

export default router;
