import express from 'express';
import prisma from '../prisma.js';
import { emailService } from '../services/emailService.js';

const router = express.Router();

// List all projects with summaries
router.get('/', async (req, res) => {
  try {
    const projects = await prisma.project.findMany({
      orderBy: { updatedAt: 'desc' },
      include: {
        _count: {
          select: { tasks: true, commits: true, files: true }
        }
      }
    });

    // Calculate completed tasks per project
    const projectsWithStats = await Promise.all(
      projects.map(async (p) => {
        const doneTasks = await prisma.task.count({
          where: { projectId: p.id, status: 'DONE' }
        });
        const totalTasks = p._count.tasks;
        const progress = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;
        return {
          ...p,
          doneTasks,
          progress
        };
      })
    );

    res.json(projectsWithStats);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get single project details
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const project = await prisma.project.findUnique({
      where: { id },
      include: {
        tasks: {
          include: {
            assignee: true,
            subtasks: true,
            commits: true,
            _count: { select: { comments: true } }
          },
          orderBy: { order: 'asc' }
        },
        commits: {
          include: { author: true, task: true },
          orderBy: { createdAt: 'desc' },
          take: 10
        },
        files: {
          select: { id: true, path: true, name: true, isDirectory: true, size: true, updatedAt: true }
        }
      }
    });

    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    // Compute metrics
    const totalPoints = project.tasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
    const completedPoints = project.tasks
      .filter((t) => t.status === 'DONE')
      .reduce((sum, t) => sum + (t.storyPoints || 0), 0);

    res.json({
      ...project,
      metrics: {
        totalTasks: project.tasks.length,
        todoTasks: project.tasks.filter((t) => t.status === 'TODO').length,
        inProgressTasks: project.tasks.filter((t) => t.status === 'IN_PROGRESS').length,
        reviewTasks: project.tasks.filter((t) => t.status === 'REVIEW').length,
        doneTasks: project.tasks.filter((t) => t.status === 'DONE').length,
        totalPoints,
        completedPoints,
        totalCommits: project.commits.length,
        progressPercentage: project.tasks.length > 0 ? Math.round((project.tasks.filter((t) => t.status === 'DONE').length / project.tasks.length) * 100) : 0
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create project
router.post('/', async (req, res) => {
  try {
    const { title, key, description, category, repoName } = req.body;
    if (!title || !key) {
      return res.status(400).json({ error: 'Title and key are required' });
    }

    const cleanKey = key.toUpperCase().trim().replace(/[^A-Z0-9]/g, '');
    const cleanRepoName = repoName || title.toLowerCase().replace(/[^a-z0-9]/g, '-');

    const project = await prisma.project.create({
      data: {
        title,
        key: cleanKey,
        description: description || '',
        category: category || 'Software Engineering',
        repoName: cleanRepoName
      }
    });

    // Create initial repository template files
    await prisma.repoFile.createMany({
      data: [
        {
          projectId: project.id,
          path: 'README.md',
          name: 'README.md',
          isDirectory: false,
          content: `# ${project.title}\n\n${project.description || 'Welcome to ' + project.title}\n\nManaged with DevOrbit (Jira + GitHub workflow).`,
          size: 140
        },
        {
          projectId: project.id,
          path: 'package.json',
          name: 'package.json',
          isDirectory: false,
          content: `{\n  "name": "${cleanRepoName}",\n  "version": "0.1.0",\n  "private": true,\n  "scripts": {\n    "dev": "vite",\n    "build": "vite build"\n  }\n}`,
          size: 120
        },
        {
          projectId: project.id,
          path: 'src',
          name: 'src',
          isDirectory: true,
          content: null,
          size: 0
        },
        {
          projectId: project.id,
          path: 'src/App.jsx',
          name: 'App.jsx',
          isDirectory: false,
          content: `export default function App() {\n  return (\n    <div className="p-6">\n      <h1 className="text-2xl font-bold">${project.title}</h1>\n      <p>Initialized with DevOrbit.</p>\n    </div>\n  );\n}`,
          size: 210
        }
      ]
    });

    // Add initial project members & dispatch invitation emails
    const { members, creatorEmail } = req.body;
    
    // Ensure creator is an active Lead member
    const defaultLead = await prisma.user.findFirst();
    const leadEmail = creatorEmail || (defaultLead ? defaultLead.email : null);
    let leadUser = null;

    if (leadEmail) {
      leadUser = await prisma.user.findUnique({ where: { email: leadEmail } });
      await prisma.projectMember.create({
        data: {
          projectId: project.id,
          userId: leadUser ? leadUser.id : null,
          email: leadEmail,
          name: leadUser ? leadUser.name : leadEmail.split('@')[0],
          role: 'Lead',
          status: 'ACTIVE',
          joinedAt: new Date()
        }
      });
    }

    if (members && Array.isArray(members) && members.length > 0) {
      for (const m of members) {
        if (!m.email || !m.email.includes('@')) continue;
        const cleanEmail = m.email.trim().toLowerCase();
        if (cleanEmail === leadEmail?.toLowerCase()) continue;

        const role = m.role || 'Developer';
        const user = await prisma.user.findUnique({ where: { email: cleanEmail } });
        const inviteToken = emailService.generateInviteToken();

        await prisma.projectMember.create({
          data: {
            projectId: project.id,
            userId: user ? user.id : null,
            email: cleanEmail,
            name: m.name || (user ? user.name : cleanEmail.split('@')[0]),
            role,
            status: user ? 'ACTIVE' : 'INVITED',
            inviteToken,
            joinedAt: user ? new Date() : null
          }
        });

        // Send email invite
        await emailService.sendProjectInviteEmail({
          toEmail: cleanEmail,
          inviterName: leadUser?.name || 'Project Creator',
          projectTitle: project.title,
          projectKey: project.key,
          role,
          inviteToken
        });
      }
    }

    res.status(201).json(project);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update project (name, category, description, timeline)
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { title, description, category, startDate, endDate } = req.body;

    const data = {};
    if (title !== undefined) data.title = title;
    if (description !== undefined) data.description = description;
    if (category !== undefined) data.category = category;
    if (startDate !== undefined) data.startDate = startDate ? new Date(startDate) : null;
    if (endDate !== undefined) data.endDate = endDate ? new Date(endDate) : null;

    const updated = await prisma.project.update({
      where: { id },
      data
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('project:updated', updated);
    }

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete project
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await prisma.project.delete({ where: { id } });
    res.json({ success: true, message: 'Project deleted' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get project timeline (Gantt roadmap)
router.get('/:id/timeline', async (req, res) => {
  try {
    const { id } = req.params;
    const tasks = await prisma.task.findMany({
      where: { projectId: id },
      include: {
        assignee: true,
        subtasks: true,
        commits: { select: { id: true, hash: true, createdAt: true } }
      },
      orderBy: [{ startDate: 'asc' }, { createdAt: 'asc' }]
    });

    // Format tasks with computed timeline dates
    const now = new Date();
    const timelineTasks = tasks.map((t, index) => {
      const start = t.startDate ? new Date(t.startDate) : new Date(now.getTime() + (index * 86400000 * 2));
      const due = t.dueDate ? new Date(t.dueDate) : new Date(start.getTime() + (Math.max(t.storyPoints || 3, 2) * 86400000 * 2));
      const totalSubtasks = t.subtasks.length;
      const completedSubtasks = t.subtasks.filter((s) => s.completed).length;
      const progress = totalSubtasks > 0 
        ? Math.round((completedSubtasks / totalSubtasks) * 100) 
        : (t.status === 'DONE' ? 100 : (t.status === 'IN_PROGRESS' ? 50 : (t.status === 'REVIEW' ? 80 : 0)));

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
        commitsCount: t.commits.length
      };
    });

    res.json(timelineTasks);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get project activity analytics and graph metrics
router.get('/:id/activity', async (req, res) => {
  try {
    const { id } = req.params;

    const [commits, tasks, comments] = await Promise.all([
      prisma.commit.findMany({
        where: { projectId: id },
        include: { author: true, task: true },
        orderBy: { createdAt: 'desc' },
        take: 30
      }),
      prisma.task.findMany({
        where: { projectId: id },
        include: { assignee: true },
        orderBy: { updatedAt: 'desc' },
        take: 30
      }),
      prisma.taskComment.findMany({
        where: { task: { projectId: id } },
        include: { user: true, task: true },
        orderBy: { createdAt: 'desc' },
        take: 20
      })
    ]);

    // Build unified chronological activity events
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

    // Sort by timestamp descending
    events.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    // Daily distribution for the past 7 days
    const dailyStats = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const dayLabel = d.toLocaleDateString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric' });

      const dayCommits = commits.filter((c) => c.createdAt.toISOString().split('T')[0] === dateStr).length;
      const dayTasks = tasks.filter((t) => t.updatedAt.toISOString().split('T')[0] === dateStr && t.status === 'DONE').length;

      dailyStats.push({
        date: dateStr,
        label: dayLabel,
        commits: dayCommits,
        completedTasks: dayTasks,
        totalActivity: dayCommits + dayTasks
      });
    }

    res.json({
      recentEvents: events.slice(0, 25),
      dailyStats
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// Project Members & Email Invitations
// ==========================================

// Get project members
router.get('/:id/members', async (req, res) => {
  try {
    const { id } = req.params;
    const project = await prisma.project.findUnique({ where: { id } });
    if (!project) return res.status(404).json({ error: 'Project not found' });

    let members = await prisma.projectMember.findMany({
      where: { projectId: id },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            avatar: true,
            role: true,
            bio: true,
            organization: true
          }
        }
      },
      orderBy: { invitedAt: 'asc' }
    });

    // If legacy project has no member records, seed with existing users
    if (members.length === 0) {
      const users = await prisma.user.findMany({ take: 3 });
      if (users.length > 0) {
        for (let i = 0; i < users.length; i++) {
          const u = users[i];
          const role = i === 0 ? 'Lead' : i === 1 ? 'Developer' : 'QA';
          await prisma.projectMember.create({
            data: {
              projectId: id,
              userId: u.id,
              email: u.email,
              name: u.name,
              role,
              status: 'ACTIVE',
              joinedAt: new Date()
            }
          });
        }
        members = await prisma.projectMember.findMany({
          where: { projectId: id },
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                avatar: true,
                role: true,
                bio: true,
                organization: true
              }
            }
          },
          orderBy: { invitedAt: 'asc' }
        });
      }
    }

    const formatted = members.map((m) => {
      const displayName = m.user?.name || m.name || m.email.split('@')[0];
      const avatar = m.user?.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(displayName)}`;
      const inviteUrl = m.inviteToken ? `http://localhost:5000/?invite=${m.inviteToken}&project=${project.key}&email=${encodeURIComponent(m.email)}` : null;

      return {
        id: m.id,
        projectId: m.projectId,
        userId: m.userId,
        email: m.email,
        name: displayName,
        avatar,
        role: m.role,
        status: m.status,
        inviteToken: m.inviteToken,
        inviteUrl,
        invitedAt: m.invitedAt,
        joinedAt: m.joinedAt,
        organization: m.user?.organization || 'University / Startup'
      };
    });

    res.json(formatted);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Add member or send email invite
router.post('/:id/members', async (req, res) => {
  try {
    const { id } = req.params;
    const { email, role, name, inviterName } = req.body;

    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Valid email address is required' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const project = await prisma.project.findUnique({ where: { id } });
    if (!project) return res.status(404).json({ error: 'Project not found' });

    // Check if member already in project
    const existing = await prisma.projectMember.findUnique({
      where: {
        projectId_email: {
          projectId: id,
          email: cleanEmail
        }
      }
    });

    if (existing) {
      return res.status(400).json({ error: 'This member is already part of the project' });
    }

    const user = await prisma.user.findUnique({ where: { email: cleanEmail } });
    const inviteToken = emailService.generateInviteToken();
    const assignedRole = role || 'Developer';
    const memberName = name || (user ? user.name : cleanEmail.split('@')[0]);

    const member = await prisma.projectMember.create({
      data: {
        projectId: id,
        userId: user ? user.id : null,
        email: cleanEmail,
        name: memberName,
        role: assignedRole,
        status: user ? 'ACTIVE' : 'INVITED',
        inviteToken,
        joinedAt: user ? new Date() : null
      },
      include: { user: true }
    });

    // Send email invite
    const emailResult = await emailService.sendProjectInviteEmail({
      toEmail: cleanEmail,
      inviterName: inviterName || 'DevOrbit Admin',
      projectTitle: project.title,
      projectKey: project.key,
      role: assignedRole,
      inviteToken
    });

    const displayName = member.user?.name || member.name || cleanEmail.split('@')[0];
    const avatar = member.user?.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(displayName)}`;

    res.status(201).json({
      id: member.id,
      projectId: member.projectId,
      userId: member.userId,
      email: member.email,
      name: displayName,
      avatar,
      role: member.role,
      status: member.status,
      inviteToken: member.inviteToken,
      inviteUrl: emailResult.inviteUrl,
      invitedAt: member.invitedAt,
      joinedAt: member.joinedAt,
      organization: member.user?.organization || 'University / Startup'
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update member role
router.patch('/:id/members/:memberId', async (req, res) => {
  try {
    const { id, memberId } = req.params;
    const { role } = req.body;

    if (!role) return res.status(400).json({ error: 'Role is required' });

    const updated = await prisma.projectMember.update({
      where: { id: memberId },
      data: { role },
      include: { user: true }
    });

    const displayName = updated.user?.name || updated.name || updated.email.split('@')[0];
    const avatar = updated.user?.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(displayName)}`;

    res.json({
      ...updated,
      name: displayName,
      avatar
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Remove member from project
router.delete('/:id/members/:memberId', async (req, res) => {
  try {
    const { id, memberId } = req.params;

    await prisma.projectMember.delete({
      where: { id: memberId }
    });

    res.json({ message: 'Member removed from project successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Resend invitation email
router.post('/:id/members/:memberId/resend', async (req, res) => {
  try {
    const { id, memberId } = req.params;
    const project = await prisma.project.findUnique({ where: { id } });
    const member = await prisma.projectMember.findUnique({ where: { id: memberId } });

    if (!project || !member) {
      return res.status(404).json({ error: 'Project or member not found' });
    }

    const token = member.inviteToken || emailService.generateInviteToken();
    if (!member.inviteToken) {
      await prisma.projectMember.update({
        where: { id: memberId },
        data: { inviteToken: token }
      });
    }

    const emailResult = await emailService.sendProjectInviteEmail({
      toEmail: member.email,
      inviterName: req.body.inviterName || 'DevOrbit Admin',
      projectTitle: project.title,
      projectKey: project.key,
      role: member.role,
      inviteToken: token
    });

    res.json({
      message: 'Invitation email resent successfully',
      inviteUrl: emailResult.inviteUrl
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
