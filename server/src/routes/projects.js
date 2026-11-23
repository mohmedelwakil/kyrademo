import express from 'express';
import { z } from 'zod';
import prisma from '../prisma.js';
import { emailService } from '../services/emailService.js';
import { asyncHandler, validate, badRequest, forbidden, notFound, conflict } from '../lib/http.js';
import { publicUser, memberUserSelect } from '../lib/selects.js';
import { ROLES, ROLE_LABELS, ROLE_RANK, normalizeRole, roleLabel, permissionsFor } from '../lib/roles.js';
import { requireProject, fromParam, requirePermission } from '../middleware/project.js';
import { zNullableDate } from '../lib/taskRules.js';
import { commitRelations, serializeCommits } from '../lib/serialize.js';
import { DEFAULT_BRANCH } from '../lib/domain.js';

const router = express.Router();

// ── Schemas ──────────────────────────────────────────────────────────────────
const roleInput = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .transform((r) => normalizeRole(r));

const createProjectSchema = z.object({
  title: z.string().trim().min(1).max(120),
  key: z.string().trim().min(2).max(12),
  description: z.string().trim().max(5000).optional(),
  category: z.string().trim().max(80).optional(),
  repoName: z.string().trim().max(120).optional(),
  startDate: zNullableDate.optional(),
  endDate: zNullableDate.optional(),
  members: z
    .array(
      z.object({
        email: z.string().trim().toLowerCase().email(),
        name: z.string().trim().max(80).optional(),
        role: roleInput.optional()
      })
    )
    .max(50)
    .optional()
});

const updateProjectSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(5000).optional(),
  category: z.string().trim().max(80).optional(),
  startDate: zNullableDate.optional(),
  endDate: zNullableDate.optional()
});

const addMemberSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().optional(),
    userId: z.string().trim().min(1).max(64).optional(),
    name: z.string().trim().max(80).optional(),
    role: roleInput.optional()
  })
  .refine((v) => v.email || v.userId, { message: 'email or userId is required' });

const updateMemberSchema = z.object({ role: roleInput });

// ── Helpers ──────────────────────────────────────────────────────────────────
function formatMember(m, projectKey) {
  const displayName = m.user?.name || m.name || m.email.split('@')[0];
  const avatar = m.user?.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(displayName)}`;
  return {
    id: m.id,
    projectId: m.projectId,
    userId: m.userId,
    email: m.email,
    name: displayName,
    avatar,
    role: roleLabel(m.role), // human-readable label for display
    projectRole: normalizeRole(m.role), // canonical OWNER | ADMIN | DEVELOPER | VIEWER
    title: m.user?.role || null, // technical title from the user's profile
    status: m.status,
    inviteUrl: m.inviteToken && projectKey ? emailService.buildInviteUrl(m.inviteToken, projectKey, m.email) : null,
    invitedAt: m.invitedAt,
    joinedAt: m.joinedAt,
    organization: m.user?.organization || 'University / Startup'
  };
}

/**
 * Role-change guard rails:
 *  - Only an OWNER may grant OWNER or modify/remove an existing OWNER.
 *  - A project must always keep at least one OWNER/ADMIN.
 */
async function assertCanModifyMember(req, target, nextRole) {
  const actor = req.membership.role;
  const targetRole = normalizeRole(target.role);

  if (targetRole === ROLES.OWNER && actor !== ROLES.OWNER) {
    throw forbidden('Only a Project Owner can modify another Owner');
  }
  if (nextRole === ROLES.OWNER && actor !== ROLES.OWNER) {
    throw forbidden('Only a Project Owner can grant the Owner role');
  }
  if (ROLE_RANK[targetRole] >= ROLE_RANK.ADMIN && (nextRole === undefined || ROLE_RANK[nextRole] < ROLE_RANK.ADMIN)) {
    const admins = await prisma.projectMember.findMany({
      where: { projectId: req.projectId, status: 'ACTIVE' },
      select: { id: true, role: true }
    });
    const remaining = admins.filter((m) => m.id !== target.id && ROLE_RANK[normalizeRole(m.role)] >= ROLE_RANK.ADMIN);
    if (remaining.length === 0) {
      throw badRequest('A project must keep at least one Owner or Admin');
    }
  }
}

async function loadProjectMember(req) {
  const member = await prisma.projectMember.findFirst({
    where: { id: req.params.memberId, projectId: req.projectId }
  });
  if (!member) throw notFound('Member not found in this project');
  return member;
}

const member = requireProject(fromParam('id'));

// ── Projects ─────────────────────────────────────────────────────────────────

// List projects the caller belongs to, with progress summaries (2 queries total, no N+1)
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const projects = await prisma.project.findMany({
      where: { members: { some: { userId: req.user.id, status: 'ACTIVE' } } },
      orderBy: { updatedAt: 'desc' },
      include: {
        _count: { select: { tasks: true, commits: true, files: true } },
        members: { where: { userId: req.user.id }, select: { role: true } }
      }
    });

    const doneCounts = projects.length
      ? await prisma.task.groupBy({
          by: ['projectId'],
          where: { projectId: { in: projects.map((p) => p.id) }, status: 'DONE' },
          _count: { _all: true }
        })
      : [];
    const doneMap = new Map(doneCounts.map((d) => [d.projectId, d._count._all]));

    res.json(
      projects.map(({ members: mine, ...p }) => {
        const doneTasks = doneMap.get(p.id) || 0;
        const totalTasks = p._count.tasks;
        return {
          ...p,
          myRole: normalizeRole(mine[0]?.role),
          doneTasks,
          progress: totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0
        };
      })
    );
  })
);

// Caller's role & permission list for the project (drives frontend <Can> guards)
router.get(
  '/:id/permissions',
  member,
  asyncHandler(async (req, res) => {
    res.json({
      projectId: req.projectId,
      userId: req.user.id,
      role: req.membership.role,
      permissions: permissionsFor(req.membership.role)
    });
  })
);

// Get single project details
router.get(
  '/:id',
  member,
  asyncHandler(async (req, res) => {
    const project = await prisma.project.findUnique({
      where: { id: req.projectId },
      include: {
        tasks: {
          include: {
            assignee: publicUser,
            subtasks: true,
            commits: {
              select: { id: true, hash: true, message: true, createdAt: true, branch: { select: { name: true } } }
            },
            _count: { select: { comments: true } }
          },
          orderBy: { order: 'asc' }
        },
        commits: {
          include: {
            author: publicUser,
            task: { select: { id: true, key: true, title: true, status: true } },
            ...commitRelations
          },
          orderBy: { createdAt: 'desc' },
          take: 10
        },
        files: {
          select: { id: true, path: true, name: true, isDirectory: true, size: true, updatedAt: true }
        }
      }
    });
    if (!project) throw notFound('Project not found');

    const totalCommits = await prisma.commit.count({ where: { projectId: req.projectId } });
    const tasks = project.tasks;
    const doneTasks = tasks.filter((t) => t.status === 'DONE');
    const totalPoints = tasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
    const completedPoints = doneTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);

    res.json({
      ...project,
      commits: serializeCommits(project.commits),
      tasks: tasks.map((t) => ({ ...t, commits: serializeCommits(t.commits) })),
      myRole: req.membership.role,
      metrics: {
        totalTasks: tasks.length,
        todoTasks: tasks.filter((t) => t.status === 'TODO').length,
        inProgressTasks: tasks.filter((t) => t.status === 'IN_PROGRESS').length,
        reviewTasks: tasks.filter((t) => t.status === 'REVIEW').length,
        doneTasks: doneTasks.length,
        totalPoints,
        completedPoints,
        totalCommits,
        progressPercentage: tasks.length > 0 ? Math.round((doneTasks.length / tasks.length) * 100) : 0
      }
    });
  })
);

// Create project — any authenticated user; the creator becomes its OWNER
router.post(
  '/',
  validate(createProjectSchema),
  asyncHandler(async (req, res) => {
    const { title, key, description, category, repoName, startDate, endDate, members = [] } = req.body;

    const cleanKey = key.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanKey.length < 2) throw badRequest('Project key must contain at least 2 letters or digits');
    if (await prisma.project.findUnique({ where: { key: cleanKey } })) {
      throw conflict(`Project key "${cleanKey}" is already in use`);
    }
    const cleanRepoName = repoName || title.toLowerCase().replace(/[^a-z0-9]/g, '-');

    const project = await prisma.$transaction(async (tx) => {
      const created = await tx.project.create({
        data: {
          title,
          key: cleanKey,
          description: description || '',
          category: category || 'Software Engineering',
          repoName: cleanRepoName,
          startDate: startDate || null,
          endDate: endDate || null,
          createdById: req.user.id
        }
      });

      await tx.repoFile.createMany({
        data: [
          {
            projectId: created.id,
            path: 'README.md',
            name: 'README.md',
            isDirectory: false,
            content: `# ${created.title}\n\n${created.description || 'Welcome to ' + created.title}\n\nManaged with Kyra.`,
            size: 140
          },
          {
            projectId: created.id,
            path: 'package.json',
            name: 'package.json',
            isDirectory: false,
            content: `{\n  "name": "${cleanRepoName}",\n  "version": "0.1.0",\n  "private": true,\n  "scripts": {\n    "dev": "vite",\n    "build": "vite build"\n  }\n}`,
            size: 120
          },
          { projectId: created.id, path: 'src', name: 'src', isDirectory: true, content: null, size: 0 },
          {
            projectId: created.id,
            path: 'src/App.jsx',
            name: 'App.jsx',
            isDirectory: false,
            content: `export default function App() {\n  return (\n    <div className="p-6">\n      <h1 className="text-2xl font-bold">${created.title}</h1>\n      <p>Initialized with Kyra.</p>\n    </div>\n  );\n}`,
            size: 210
          }
        ]
      });

      await tx.branch.create({
        data: { projectId: created.id, name: DEFAULT_BRANCH, isProtected: true, createdById: req.user.id }
      });

      // The authenticated creator is always the Owner (client-supplied creatorEmail is ignored).
      await tx.projectMember.create({
        data: {
          projectId: created.id,
          userId: req.user.id,
          email: req.user.email,
          name: req.user.name,
          role: ROLES.OWNER,
          status: 'ACTIVE',
          joinedAt: new Date()
        }
      });
      return created;
    });

    const invites = [];
    for (const m of members) {
      if (m.email === req.user.email.toLowerCase()) continue;
      // Owners are never granted via bulk invite at creation time.
      const role = m.role && m.role !== ROLES.OWNER ? m.role : ROLES.DEVELOPER;
      const user = await prisma.user.findUnique({ where: { email: m.email } });
      const inviteToken = user ? null : emailService.generateInviteToken();
      await prisma.projectMember.upsert({
        where: { projectId_email: { projectId: project.id, email: m.email } },
        update: {},
        create: {
          projectId: project.id,
          userId: user?.id ?? null,
          email: m.email,
          name: m.name || user?.name || m.email.split('@')[0],
          role,
          status: user ? 'ACTIVE' : 'INVITED',
          inviteToken,
          joinedAt: user ? new Date() : null
        }
      });
      invites.push(
        emailService.sendProjectInviteEmail({
          toEmail: m.email,
          inviterName: req.user.name,
          projectTitle: project.title,
          projectKey: project.key,
          role: ROLE_LABELS[role],
          inviteToken
        })
      );
    }
    await Promise.allSettled(invites);

    res.status(201).json({ ...project, myRole: ROLES.OWNER });
  })
);

// Update project settings — Admin/Owner only
router.put(
  '/:id',
  member,
  requirePermission('project:update'),
  validate(updateProjectSchema),
  asyncHandler(async (req, res) => {
    const updated = await prisma.project.update({ where: { id: req.projectId }, data: req.body });
    // Scoped to the project room (previously broadcast to every connected client).
    req.app.get('io')?.to(`project:${req.projectId}`).emit('project:updated', updated);
    res.json(updated);
  })
);

// Delete project — Admin/Owner only
router.delete(
  '/:id',
  member,
  requirePermission('project:delete'),
  asyncHandler(async (req, res) => {
    await prisma.project.delete({ where: { id: req.projectId } });
    req.app.get('io')?.to(`project:${req.projectId}`).emit('project:deleted', { projectId: req.projectId });
    res.json({ success: true, message: 'Project deleted' });
  })
);

// Project timeline (Gantt roadmap)
router.get(
  '/:id/timeline',
  member,
  asyncHandler(async (req, res) => {
    const tasks = await prisma.task.findMany({
      where: { projectId: req.projectId },
      include: {
        assignee: publicUser,
        subtasks: { select: { completed: true } },
        _count: { select: { commits: true } }
      },
      orderBy: [{ startDate: 'asc' }, { createdAt: 'asc' }]
    });

    const now = new Date();
    const timelineTasks = tasks.map((t, index) => {
      const start = t.startDate ? new Date(t.startDate) : new Date(now.getTime() + index * 86400000 * 2);
      const due = t.dueDate ? new Date(t.dueDate) : new Date(start.getTime() + Math.max(t.storyPoints || 3, 2) * 86400000 * 2);
      const totalSubtasks = t.subtasks.length;
      const completedSubtasks = t.subtasks.filter((s) => s.completed).length;
      const progress =
        totalSubtasks > 0
          ? Math.round((completedSubtasks / totalSubtasks) * 100)
          : t.status === 'DONE'
            ? 100
            : t.status === 'IN_PROGRESS'
              ? 50
              : t.status === 'REVIEW'
                ? 80
                : 0;

      return {
        id: t.id,
        key: t.key,
        title: t.title,
        status: t.status,
        priority: t.priority,
        type: t.type,
        storyPoints: t.storyPoints,
        startDate: start.toISOString(),
        dueDate: due.toISOString(),
        progress,
        assignee: t.assignee,
        commitsCount: t._count.commits
      };
    });

    res.json(timelineTasks);
  })
);

// Project activity feed and 7-day stats
router.get(
  '/:id/activity',
  member,
  asyncHandler(async (req, res) => {
    const projectId = req.projectId;
    const taskSummary = { select: { id: true, key: true, title: true, status: true } };

    const [commits, tasks, comments] = await Promise.all([
      prisma.commit.findMany({
        where: { projectId },
        include: { author: publicUser, task: taskSummary },
        orderBy: { createdAt: 'desc' },
        take: 30
      }),
      prisma.task.findMany({
        where: { projectId },
        include: { assignee: publicUser },
        orderBy: { updatedAt: 'desc' },
        take: 30
      }),
      prisma.taskComment.findMany({
        where: { task: { projectId } },
        include: { user: publicUser, task: taskSummary },
        orderBy: { createdAt: 'desc' },
        take: 20
      })
    ]);

    const events = [];
    commits.forEach((c) => {
      events.push({
        id: `commit-${c.id}`,
        type: 'COMMIT',
        title: `Pushed commit ${c.hash}`,
        description: c.message,
        timestamp: c.createdAt,
        user: c.author,
        meta: { hash: c.hash, task: c.task }
      });
    });
    tasks.forEach((t) => {
      events.push({
        id: `task-${t.id}`,
        type: 'TASK',
        title: `Task ${t.key} marked ${t.status}`,
        description: t.title,
        timestamp: t.updatedAt,
        user: t.assignee,
        meta: { key: t.key, status: t.status, priority: t.priority }
      });
    });
    comments.forEach((cm) => {
      events.push({
        id: `comment-${cm.id}`,
        type: 'COMMENT',
        title: `Commented on ${cm.task.key}`,
        description: cm.content,
        timestamp: cm.createdAt,
        user: cm.user,
        meta: { taskKey: cm.task.key }
      });
    });
    events.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    const dailyStats = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const dayLabel = d.toLocaleDateString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric' });
      const dayCommits = commits.filter((c) => c.createdAt.toISOString().split('T')[0] === dateStr).length;
      const dayTasks = tasks.filter((t) => t.updatedAt.toISOString().split('T')[0] === dateStr && t.status === 'DONE').length;
      dailyStats.push({ date: dateStr, label: dayLabel, commits: dayCommits, completedTasks: dayTasks, totalActivity: dayCommits + dayTasks });
    }

    res.json({ recentEvents: events.slice(0, 25), dailyStats });
  })
);

// ── Members & Invitations ────────────────────────────────────────────────────

// List members (any member). The old auto-seeding of random users on GET is removed.
router.get(
  '/:id/members',
  member,
  asyncHandler(async (req, res) => {
    const project = await prisma.project.findUnique({ where: { id: req.projectId }, select: { key: true } });
    const members = await prisma.projectMember.findMany({
      where: { projectId: req.projectId },
      include: { user: { select: memberUserSelect } },
      orderBy: { invitedAt: 'asc' }
    });
    const isAdmin = permissionsFor(req.membership.role).includes('members:manage');
    res.json(
      members.map((m) => {
        const formatted = formatMember(m, isAdmin ? project.key : null);
        // Invite links are credentials — only admins see them.
        if (!isAdmin) delete formatted.inviteUrl;
        return formatted;
      })
    );
  })
);

// Invite / add a member by email or User ID — Admin/Owner only
router.post(
  '/:id/members',
  member,
  requirePermission('members:manage'),
  validate(addMemberSchema),
  asyncHandler(async (req, res) => {
    const { name } = req.body;
    const role = req.body.role || ROLES.DEVELOPER;
    if (role === ROLES.OWNER && req.membership.role !== ROLES.OWNER) {
      throw forbidden('Only a Project Owner can grant the Owner role');
    }

    const project = await prisma.project.findUnique({ where: { id: req.projectId } });

    let user = null;
    if (req.body.userId) {
      user = await prisma.user.findUnique({ where: { id: req.body.userId } });
      if (!user) throw notFound('No user exists with that User ID');
    } else {
      user = await prisma.user.findUnique({ where: { email: req.body.email } });
    }
    const cleanEmail = (user?.email || req.body.email).toLowerCase();

    const existing = await prisma.projectMember.findFirst({
      where: { projectId: req.projectId, OR: [{ email: cleanEmail }, ...(user ? [{ userId: user.id }] : [])] }
    });
    if (existing) throw conflict('This member is already part of the project');

    const inviteToken = user ? null : emailService.generateInviteToken();
    const created = await prisma.projectMember.create({
      data: {
        projectId: req.projectId,
        userId: user?.id ?? null,
        email: cleanEmail,
        name: name || user?.name || cleanEmail.split('@')[0],
        role,
        status: user ? 'ACTIVE' : 'INVITED',
        inviteToken,
        joinedAt: user ? new Date() : null
      },
      include: { user: { select: memberUserSelect } }
    });

    await emailService.sendProjectInviteEmail({
      toEmail: cleanEmail,
      inviterName: req.user.name,
      projectTitle: project.title,
      projectKey: project.key,
      role: ROLE_LABELS[role],
      inviteToken
    });

    const formatted = formatMember(created, project.key);
    req.app.get('io')?.to(`project:${req.projectId}`).emit('member:added', formatted);
    res.status(201).json(formatted);
  })
);

// Change a member's role — Admin/Owner only
router.patch(
  '/:id/members/:memberId',
  member,
  requirePermission('roles:manage'),
  validate(updateMemberSchema),
  asyncHandler(async (req, res) => {
    const target = await loadProjectMember(req);
    const nextRole = req.body.role;
    await assertCanModifyMember(req, target, nextRole);

    const updated = await prisma.projectMember.update({
      where: { id: target.id },
      data: { role: nextRole },
      include: { user: { select: memberUserSelect } }
    });

    const formatted = formatMember(updated, null);
    req.app.get('io')?.to(`project:${req.projectId}`).emit('member:role_changed', formatted);
    res.json(formatted);
  })
);

// Remove a member — Admin/Owner only
router.delete(
  '/:id/members/:memberId',
  member,
  requirePermission('members:manage'),
  asyncHandler(async (req, res) => {
    const target = await loadProjectMember(req);
    await assertCanModifyMember(req, target, undefined);
    await prisma.projectMember.delete({ where: { id: target.id } });

    const io = req.app.get('io');
    io?.to(`project:${req.projectId}`).emit('member:removed', { memberId: target.id, userId: target.userId });
    // Evict the removed user's sockets from the project room immediately.
    if (io && target.userId) io.in(`user:${target.userId}`).socketsLeave(`project:${req.projectId}`);

    res.json({ message: 'Member removed from project successfully' });
  })
);

// Resend invitation — Admin/Owner only
router.post(
  '/:id/members/:memberId/resend',
  member,
  requirePermission('members:manage'),
  asyncHandler(async (req, res) => {
    const target = await loadProjectMember(req);
    if (target.status !== 'INVITED') throw badRequest('This member has already joined');
    const project = await prisma.project.findUnique({ where: { id: req.projectId } });

    const token = target.inviteToken || emailService.generateInviteToken();
    if (!target.inviteToken) {
      await prisma.projectMember.update({ where: { id: target.id }, data: { inviteToken: token } });
    }

    const emailResult = await emailService.sendProjectInviteEmail({
      toEmail: target.email,
      inviterName: req.user.name,
      projectTitle: project.title,
      projectKey: project.key,
      role: target.role,
      inviteToken: token
    });

    res.json({ message: 'Invitation email resent successfully', inviteUrl: emailResult.inviteUrl });
  })
);

export default router;
