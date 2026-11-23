import express from 'express';
import prisma from '../prisma.js';
import { asyncHandler } from '../lib/http.js';
import { publicUserSelect } from '../lib/selects.js';

const router = express.Router();

/**
 * List users who share at least one project with the caller (plus the caller).
 * Previously this returned EVERY user row including password hashes.
 * The former unauthenticated POST /users (password-less account creation) is removed.
 */
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const myProjects = await prisma.projectMember.findMany({
      where: { userId: req.user.id, status: 'ACTIVE' },
      select: { projectId: true }
    });
    const projectIds = myProjects.map((m) => m.projectId);

    const users = await prisma.user.findMany({
      where: {
        OR: [
          { id: req.user.id },
          { memberships: { some: { projectId: { in: projectIds }, status: 'ACTIVE' } } }
        ]
      },
      orderBy: { createdAt: 'asc' },
      select: {
        ...publicUserSelect,
        _count: { select: { tasks: true, commits: true } }
      }
    });
    res.json(users);
  })
);

export default router;
