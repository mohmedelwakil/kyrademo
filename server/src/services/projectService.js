/**
 * Kyra — project lifecycle and reporting.
 */
import prisma from '../prisma.js';
import * as projects from '../repositories/projectRepository.js';
import * as taskRepo from '../repositories/taskRepository.js';
import * as users from '../repositories/userRepository.js';
import { emailService } from './emailService.js';
import { ROLES, ROLE_LABELS, normalizeRole, permissionsFor } from '../lib/roles.js';
import { conflict, badRequest, notFound } from '../lib/http.js';
import { serializeCommits, serializeTasks } from '../lib/serialize.js';
import { DEFAULT_BRANCH } from '../lib/domain.js';
import { realtime } from '../realtime/bus.js';
import { withUniqueCode } from '../lib/connectionCode.js';

const DAY_MS = 86400000;

/** Projects the user belongs to, with progress. Two queries regardless of count. */
export async function listForUser(userId) {
  const rows = await projects.listForUser(userId);
  if (rows.length === 0) return [];

  const doneCounts = await taskRepo.countByStatus(
    rows.map((p) => p.id),
    'DONE'
  );
  const doneByProject = new Map(doneCounts.map((d) => [d.projectId, d._count._all]));

  return rows.map(({ members: mine, ...p }) => {
    const doneTasks = doneByProject.get(p.id) || 0;
    const totalTasks = p._count.tasks;
    return {
      ...p,
      myRole: normalizeRole(mine[0]?.role),
      doneTasks,
      progress: totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0
    };
  });
}

export async function detail(actor, projectId) {
  const project = await projects.findDetail(projectId);
  if (!project) throw notFound('Project not found');

  const totalCommits = await projects.countCommits(projectId);
  const tasks = project.tasks;
  const doneTasks = tasks.filter((t) => t.status === 'DONE');

  return {
    ...project,
    tasks: serializeTasks(tasks),
    commits: serializeCommits(project.commits),
    myRole: actor.membership.role,
    metrics: {
      totalTasks: tasks.length,
      todoTasks: tasks.filter((t) => t.status === 'TODO').length,
      inProgressTasks: tasks.filter((t) => t.status === 'IN_PROGRESS').length,
      reviewTasks: tasks.filter((t) => t.status === 'REVIEW').length,
      doneTasks: doneTasks.length,
      totalPoints: tasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0),
      completedPoints: doneTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0),
      totalCommits,
      progressPercentage: tasks.length > 0 ? Math.round((doneTasks.length / tasks.length) * 100) : 0
    }
  };
}

export function permissions(actor, projectId) {
  return {
    projectId,
    userId: actor.user.id,
    role: actor.membership.role,
    permissions: permissionsFor(actor.membership.role)
  };
}

const STARTER_FILES = (project, repoName) => [
  {
    path: 'README.md',
    name: 'README.md',
    isDirectory: false,
    content: `# ${project.title}\n\n${project.description || 'Welcome to ' + project.title}\n\nManaged with Kyra.`,
    size: 140
  },
  {
    path: 'package.json',
    name: 'package.json',
    isDirectory: false,
    content: `{\n  "name": "${repoName}",\n  "version": "0.1.0",\n  "private": true,\n  "scripts": {\n    "dev": "vite",\n    "build": "vite build"\n  }\n}`,
    size: 120
  },
  { path: 'src', name: 'src', isDirectory: true, content: null, size: 0 },
  {
    path: 'src/App.jsx',
    name: 'App.jsx',
    isDirectory: false,
    content: `export default function App() {\n  return (\n    <div className="p-6">\n      <h1 className="text-2xl font-bold">${project.title}</h1>\n      <p>Initialized with Kyra.</p>\n    </div>\n  );\n}`,
    size: 210
  }
];

/**
 * Create a project. The authenticated caller becomes its Owner; any
 * `creatorEmail` sent by the client is ignored.
 */
export async function create(actor, input) {
  const { title, key, description, category, repoName, startDate, endDate, members = [] } = input;

  const cleanKey = key.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleanKey.length < 2) throw badRequest('Project key must contain at least 2 letters or digits');
  if (await projects.findByKey(cleanKey)) throw conflict(`Project key "${cleanKey}" is already in use`);
  const cleanRepoName = repoName || title.toLowerCase().replace(/[^a-z0-9]/g, '-');

  // Resolve every invitee in ONE query instead of one lookup per address.
  const invitees = members.filter((m) => m.email !== actor.user.email.toLowerCase());
  const knownUsers = await users.mapByEmails(invitees.map((m) => m.email));

  // A collision on the connection code (40 random bits) rolls the transaction
  // back and the whole create is retried with a fresh code.
  const project = await withUniqueCode((connectionCode) => prisma.$transaction(async (tx) => {
    const created = await projects.create(
      {
        connectionCode,
        title,
        key: cleanKey,
        description: description || '',
        category: category || 'Software Engineering',
        repoName: cleanRepoName,
        startDate: startDate || null,
        endDate: endDate || null,
        createdById: actor.user.id
      },
      tx
    );

    await tx.repoFile.createMany({
      data: STARTER_FILES(created, cleanRepoName).map((f) => ({ ...f, projectId: created.id }))
    });
    await tx.branch.create({
      data: { projectId: created.id, name: DEFAULT_BRANCH, isProtected: true, createdById: actor.user.id }
    });
    await projects.createMember(
      {
        projectId: created.id,
        userId: actor.user.id,
        email: actor.user.email,
        name: actor.user.name,
        role: ROLES.OWNER,
        status: 'ACTIVE',
        joinedAt: new Date()
      },
      tx
    );

    if (invitees.length) {
      const now = new Date();
      await tx.projectMember.createMany({
        data: invitees.map((m) => {
          // Owner is never granted through a bulk invite at creation time.
          const role = m.role && m.role !== ROLES.OWNER ? m.role : ROLES.DEVELOPER;
          const user = knownUsers.get(m.email);
          return {
            projectId: created.id,
            userId: user?.id ?? null,
            email: m.email,
            name: m.name || user?.name || m.email.split('@')[0],
            role,
            status: user ? 'ACTIVE' : 'INVITED',
            inviteToken: user ? null : emailService.generateInviteToken(),
            joinedAt: user ? now : null
          };
        })
      });
    }
    return created;
  }));

  // Email dispatch is outside the transaction so a mail failure cannot roll back
  // a created project.
  const invited = await projects.listMembers(project.id);
  await Promise.allSettled(
    invited
      .filter((m) => m.userId !== actor.user.id)
      .map((m) =>
        emailService.sendProjectInviteEmail({
          toEmail: m.email,
          inviterName: actor.user.name,
          projectTitle: project.title,
          projectKey: project.key,
          role: ROLE_LABELS[normalizeRole(m.role)],
          inviteToken: m.inviteToken
        })
      )
  );

  return { ...project, myRole: ROLES.OWNER };
}

export async function update(projectId, changes) {
  const updated = await projects.update(projectId, changes);
  realtime().toProject(projectId, 'project:updated', updated);
  return updated;
}

export async function remove(projectId) {
  await projects.remove(projectId);
  realtime().toProject(projectId, 'project:deleted', { projectId });
}

export async function timeline(projectId) {
  const tasks = await projects.timelineTasks(projectId);
  const now = new Date();

  return tasks.map((t, index) => {
    const start = t.startDate ? new Date(t.startDate) : new Date(now.getTime() + index * DAY_MS * 2);
    const due = t.dueDate ? new Date(t.dueDate) : new Date(start.getTime() + Math.max(t.storyPoints || 3, 2) * DAY_MS * 2);
    const total = t.subtasks.length;
    const completed = t.subtasks.filter((s) => s.completed).length;
    const fallback = { DONE: 100, REVIEW: 80, IN_PROGRESS: 50 }[t.status] ?? 0;

    return {
      id: t.id,
      key: t.key,
      title: t.title,
      status: t.status,
      priority: t.priority,
      type: t.type,
      storyPoints: t.storyPoints,
      sprintId: t.sprintId,
      startDate: start.toISOString(),
      dueDate: due.toISOString(),
      progress: total > 0 ? Math.round((completed / total) * 100) : fallback,
      assignee: t.assignee,
      commitsCount: t._count.commits
    };
  });
}

export async function activity(projectId) {
  const [commits, tasks, comments] = await projects.activitySources(projectId);

  const events = [
    ...commits.map((c) => ({
      id: `commit-${c.id}`,
      type: 'COMMIT',
      title: `Pushed commit ${c.hash}`,
      description: c.message,
      timestamp: c.createdAt,
      user: c.author,
      meta: { hash: c.hash, task: c.task, branch: c.branch?.name ?? null }
    })),
    ...tasks.map((t) => ({
      id: `task-${t.id}`,
      type: 'TASK',
      title: `Task ${t.key} marked ${t.status}`,
      description: t.title,
      timestamp: t.updatedAt,
      user: t.assignee,
      meta: { key: t.key, status: t.status, priority: t.priority }
    })),
    ...comments.map((cm) => ({
      id: `comment-${cm.id}`,
      type: 'COMMENT',
      title: `Commented on ${cm.task.key}`,
      description: cm.content,
      timestamp: cm.createdAt,
      user: cm.user,
      meta: { taskKey: cm.task.key }
    }))
  ].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

  const dailyStats = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().split('T')[0];
    const dayCommits = commits.filter((c) => c.createdAt.toISOString().split('T')[0] === dateStr).length;
    const dayTasks = tasks.filter((t) => t.updatedAt.toISOString().split('T')[0] === dateStr && t.status === 'DONE').length;
    dailyStats.push({
      date: dateStr,
      label: d.toLocaleDateString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric' }),
      commits: dayCommits,
      completedTasks: dayTasks,
      totalActivity: dayCommits + dayTasks
    });
  }

  return { recentEvents: events.slice(0, 25), dailyStats };
}
