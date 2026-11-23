/**
 * Kyra — Route Aggregator
 * Everything except /auth (register/login) requires a valid JWT.
 * Project-scoped authorization is applied per route (see middleware/project.js).
 */
import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import authRouter from './auth.js';
import projectsRouter from './projects.js';
import tasksRouter from './tasks.js';
import commitsRouter from './commits.js';
import branchesRouter from './branches.js';
import repoRouter from './repo.js';
import chatRouter from './chat.js';
import aiRouter from './ai.js';
import usersRouter from './users.js';

const router = Router();

router.use('/auth', authRouter);

router.use(requireAuth);
router.use('/projects', projectsRouter);
router.use('/tasks', tasksRouter);
router.use('/commits', commitsRouter);
router.use('/branches', branchesRouter);
router.use('/repo', repoRouter);
router.use('/chat', chatRouter);
router.use('/ai', aiRouter);
router.use('/users', usersRouter);

export default router;
