/**
 * Kyra — Route Aggregator
 * All API routes registered in one place.
 */
import { Router } from 'express';
import authRouter from './auth.js';
import projectsRouter from './projects.js';
import tasksRouter from './tasks.js';
import commitsRouter from './commits.js';
import repoRouter from './repo.js';
import chatRouter from './chat.js';
import aiRouter from './ai.js';
import usersRouter from './users.js';

const router = Router();

router.use('/auth', authRouter);
router.use('/projects', projectsRouter);
router.use('/tasks', tasksRouter);
router.use('/commits', commitsRouter);
router.use('/repo', repoRouter);
router.use('/chat', chatRouter);
router.use('/ai', aiRouter);
router.use('/users', usersRouter);

export default router;
