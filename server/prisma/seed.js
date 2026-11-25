import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { generateConnectionCode } from '../src/lib/connectionCode.js';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding Kyra database with auth, roles, sprints & branches...');

  // Clean existing tables (children first; most cascade from Project/User anyway)
  await prisma.notification.deleteMany();
  await prisma.blocker.deleteMany();
  await prisma.taskFileLink.deleteMany();
  await prisma.taskComment.deleteMany();
  await prisma.chatMessage.deleteMany();
  await prisma.subtask.deleteMany();
  await prisma.commit.deleteMany();
  await prisma.branch.deleteMany();
  await prisma.repoFile.deleteMany();
  await prisma.task.deleteMany();
  await prisma.sprint.deleteMany();
  await prisma.projectMember.deleteMany();
  await prisma.project.deleteMany();
  await prisma.userSkill.deleteMany();
  await prisma.user.deleteMany();

  const defaultPassword = await bcrypt.hash('demo123', 10);

  // 1. Create Users with encrypted passwords and bio
  const alex = await prisma.user.create({
    data: {
      name: 'Alex Chen',
      email: 'alex@devorbit.local',
      password: defaultPassword,
      role: 'Tech Lead & Fullstack Dev',
      organization: 'TechStars Startup Hub',
      bio: 'Architecting scalable cloud distributed systems and mentoring student engineers.',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'
    }
  });

  const sarah = await prisma.user.create({
    data: {
      name: 'Sarah Jenkins',
      email: 'sarah@devorbit.local',
      password: defaultPassword,
      role: 'Frontend UI/UX Engineer',
      organization: 'Design & Code Institute',
      bio: 'Obsessed with fluid micro-interactions, responsive 3D web layouts, and clean user experience.',
      avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80'
    }
  });

  const marcus = await prisma.user.create({
    data: {
      name: 'Marcus Brody',
      email: 'marcus@devorbit.local',
      password: defaultPassword,
      role: 'Backend & Cloud Engineer',
      organization: 'University Engineering Lab',
      bio: 'Database optimization, high-throughput WebSockets, and secure API gateways.',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80'
    }
  });

  const elena = await prisma.user.create({
    data: {
      name: 'Elena Rostova',
      email: 'elena@devorbit.local',
      password: defaultPassword,
      role: 'AI Researcher & Student Lead',
      organization: 'College CS Faculty',
      bio: 'Senior student researcher exploring LLM task agents and automated agile planning.',
      avatar: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150&auto=format&fit=crop&q=80'
    }
  });

  console.log('✅ Created team members with secure authentication credentials');

  // 2. Create Projects
  const projectCampus = await prisma.project.create({
    data: {
      title: 'SmartCampus AI Assistant',
      key: 'CAMPUS',
      connectionCode: generateConnectionCode(),
      description: 'University graduation capstone project: AI-driven campus navigation, automated schedule sync, and student help desk.',
      category: 'College Capstone Project',
      repoName: 'smart-campus-ai',
      createdById: alex.id
    }
  });

  const projectPulse = await prisma.project.create({
    data: {
      title: 'PulseTrack Health MVP',
      key: 'PULSE',
      connectionCode: generateConnectionCode(),
      description: 'Startup MVP: Real-time biometric monitoring and telemetry stream alerts for clinics and wearable fitness tracking.',
      category: 'Startup SaaS',
      repoName: 'pulse-track-mvp',
      createdById: marcus.id
    }
  });

  // 2b. Technical profiles + project membership (required: every route is membership-scoped)
  const profiles = [
    { user: alex, specialization: 'Distributed Systems', experienceYears: 8, skills: [['architecture', 5], ['node', 5], ['postgres', 4]] },
    { user: sarah, specialization: 'Frontend & Design Systems', experienceYears: 5, skills: [['react', 5], ['css', 5], ['accessibility', 4]] },
    { user: marcus, specialization: 'Backend & Cloud', experienceYears: 6, skills: [['node', 4], ['docker', 5], ['ci-cd', 4]] },
    { user: elena, specialization: 'Applied AI', experienceYears: 3, skills: [['llm', 5], ['python', 4], ['prompting', 5]] }
  ];
  for (const { user, specialization, experienceYears, skills } of profiles) {
    await prisma.user.update({
      where: { id: user.id },
      data: {
        specialization,
        experienceYears,
        skills: { create: skills.map(([name, level]) => ({ name, level })) }
      }
    });
  }

  const membership = async (project, user, role) =>
    prisma.projectMember.create({
      data: {
        projectId: project.id,
        userId: user.id,
        email: user.email,
        name: user.name,
        role,
        status: 'ACTIVE',
        joinedAt: new Date()
      }
    });

  await membership(projectCampus, alex, 'OWNER');
  await membership(projectCampus, sarah, 'DEVELOPER');
  await membership(projectCampus, elena, 'DEVELOPER');
  await membership(projectCampus, marcus, 'ADMIN');

  await membership(projectPulse, marcus, 'OWNER');
  await membership(projectPulse, sarah, 'DEVELOPER');
  await membership(projectPulse, alex, 'VIEWER');

  console.log('✅ Created sample projects, technical profiles and memberships');

  const now = new Date();
  const dayMs = 86400000;

  // 3. Create Tasks for SmartCampus AI with Timeline dates
  const task1 = await prisma.task.create({
    data: {
      key: 'CAMPUS-101',
      title: 'Setup React 19 & Tailwind CSS 3D Glassmorphism UI',
      description: 'Build core application scaffold with responsive navigation, 3D perspective tilt cards, and dark/light theme support for student portals.',
      status: 'DONE',
      priority: 'HIGH',
      type: 'FEATURE',
      storyPoints: 5,
      startDate: new Date(now.getTime() - 6 * dayMs),
      dueDate: new Date(now.getTime() - 2 * dayMs),
      projectId: projectCampus.id,
      assigneeId: sarah.id,
      order: 0,
      subtasks: {
        create: [
          { title: 'Initialize Vite + React scaffold', completed: true },
          { title: 'Configure Tailwind CSS color tokens', completed: true },
          { title: 'Test responsive drawer on mobile viewports', completed: true }
        ]
      }
    }
  });

  const task2 = await prisma.task.create({
    data: {
      key: 'CAMPUS-102',
      title: 'Integrate Orbit AI Chatbot & Task Breakdown Assistant',
      description: 'Implement floating AI Copilot that allows students to query exam schedules, generate revision tasks, and break down project sprints.',
      status: 'DONE',
      priority: 'URGENT',
      type: 'FEATURE',
      storyPoints: 8,
      startDate: new Date(now.getTime() - 5 * dayMs),
      dueDate: new Date(now.getTime() - 1 * dayMs),
      projectId: projectCampus.id,
      assigneeId: elena.id,
      order: 1,
      subtasks: {
        create: [
          { title: 'Connect Gemini API endpoint or smart fallback', completed: true },
          { title: 'Build interactive conversation drawer with markdown syntax', completed: true },
          { title: 'Add quick prompt chips (e.g. "Break down my thesis")', completed: true }
        ]
      }
    }
  });

  await prisma.task.create({
    data: {
      key: 'CAMPUS-103',
      title: 'Build Interactive Kanban Board with Column Transitions',
      description: 'Provide an intuitive 4-state workflow (To Do, In Progress, Review, Done) with priority tags, assignee filters, and quick-add modals.',
      status: 'IN_PROGRESS',
      priority: 'HIGH',
      type: 'FEATURE',
      storyPoints: 5,
      startDate: new Date(now.getTime() - 2 * dayMs),
      dueDate: new Date(now.getTime() + 3 * dayMs),
      projectId: projectCampus.id,
      assigneeId: alex.id,
      order: 0,
      subtasks: {
        create: [
          { title: 'Design column layout with responsive horizontal scroll', completed: true },
          { title: 'Add drag/quick-move action buttons', completed: true },
          { title: 'Real-time WebSocket synchronization across team sessions', completed: false }
        ]
      }
    }
  });

  await prisma.task.create({
    data: {
      key: 'CAMPUS-104',
      title: 'Code Repository Explorer & File Upload System',
      description: 'Allow students to upload project source files, view code with line numbers, and commit changes linked directly to Kanban tasks.',
      status: 'IN_PROGRESS',
      priority: 'HIGH',
      type: 'FEATURE',
      storyPoints: 5,
      startDate: new Date(now.getTime() - 1 * dayMs),
      dueDate: new Date(now.getTime() + 4 * dayMs),
      projectId: projectCampus.id,
      assigneeId: marcus.id,
      order: 1,
      subtasks: {
        create: [
          { title: 'Implement virtual repo file tree explorer', completed: true },
          { title: 'Add syntax highlighter for JS/HTML/CSS/Python', completed: false },
          { title: 'Support drag-and-drop file upload with commit message', completed: true }
        ]
      }
    }
  });

  await prisma.task.create({
    data: {
      key: 'CAMPUS-105',
      title: 'Team Channel Chat with Real-time WebSockets',
      description: 'Add a persistent team chat room with markdown support, member avatars, and automatic task reference highlights (#CAMPUS-xxx).',
      status: 'REVIEW',
      priority: 'MEDIUM',
      type: 'TASK',
      storyPoints: 3,
      startDate: new Date(now.getTime() + 1 * dayMs),
      dueDate: new Date(now.getTime() + 5 * dayMs),
      projectId: projectCampus.id,
      assigneeId: alex.id,
      order: 0,
      subtasks: {
        create: [
          { title: 'Setup Socket.io project channel rooms', completed: true },
          { title: 'Store chat history in SQLite database', completed: true },
          { title: 'Detect and link task IDs in messages', completed: true }
        ]
      }
    }
  });

  await prisma.task.create({
    data: {
      key: 'CAMPUS-106',
      title: 'Export Final Capstone Report & Sprint Velocity Metrics',
      description: 'Generate downloadable PDF/Markdown project summary for university academic committee presentation.',
      status: 'TODO',
      priority: 'LOW',
      type: 'DOCS',
      storyPoints: 2,
      startDate: new Date(now.getTime() + 3 * dayMs),
      dueDate: new Date(now.getTime() + 8 * dayMs),
      projectId: projectCampus.id,
      assigneeId: elena.id,
      order: 0,
      subtasks: {
        create: [
          { title: 'Aggregate completed story points & burndown chart', completed: false },
          { title: 'List all GitHub commits linked to student deliverables', completed: false }
        ]
      }
    }
  });

  // 4. Create Tasks for PulseTrack Health MVP
  await prisma.task.create({
    data: {
      key: 'PULSE-101',
      title: 'Biometric Telemetry Stream Ingestion Pipeline',
      description: 'Ingest real-time heart rate and blood oxygen readings from IoT wearables via WebSockets.',
      status: 'DONE',
      priority: 'URGENT',
      type: 'FEATURE',
      storyPoints: 5,
      startDate: new Date(now.getTime() - 7 * dayMs),
      dueDate: new Date(now.getTime() - 3 * dayMs),
      projectId: projectPulse.id,
      assigneeId: marcus.id,
      order: 0,
      subtasks: {
        create: [
          { title: 'Setup telemetry ingest gateway', completed: true },
          { title: 'Buffer readings in queue', completed: true }
        ]
      }
    }
  });

  await prisma.task.create({
    data: {
      key: 'PULSE-102',
      title: 'Clinical Critical Threshold Alert System',
      description: 'Trigger automated notification dispatch to attending physician if vitals exceed critical thresholds.',
      status: 'IN_PROGRESS',
      priority: 'HIGH',
      type: 'FEATURE',
      storyPoints: 5,
      startDate: new Date(now.getTime() - 2 * dayMs),
      dueDate: new Date(now.getTime() + 3 * dayMs),
      projectId: projectPulse.id,
      assigneeId: alex.id,
      order: 0,
      subtasks: {
        create: [
          { title: 'Define threshold rules engine', completed: true },
          { title: 'Push emergency SMS and sound alert', completed: false }
        ]
      }
    }
  });

  await prisma.task.create({
    data: {
      key: 'PULSE-103',
      title: 'Patient Dashboard 3D Vitals Visualizer',
      description: 'Responsive telemetry line charts and 3D organ stress indicators for iPad and desktop.',
      status: 'TODO',
      priority: 'MEDIUM',
      type: 'FEATURE',
      storyPoints: 8,
      startDate: new Date(now.getTime() + 1 * dayMs),
      dueDate: new Date(now.getTime() + 9 * dayMs),
      projectId: projectPulse.id,
      assigneeId: sarah.id,
      order: 0,
      subtasks: {
        create: [
          { title: 'Implement interactive Canvas chart', completed: false },
          { title: 'Stress test with 60fps streaming updates', completed: false }
        ]
      }
    }
  });

  console.log('✅ Created tasks & subtasks with timeline dates');

  // 5. Create branches and commits (a commit belongs to a branch and names its parent)
  const trunk = async (project) =>
    prisma.branch.create({ data: { projectId: project.id, name: 'main', isProtected: true, createdById: project.createdById } });
  const campusMain = await trunk(projectCampus);
  await trunk(projectPulse);

  const commit1 = await prisma.commit.create({
    data: {
      branchId: campusMain.id,
      hash: '9f2a41d',
      message: 'feat: initialize frontend layout with 3D perspective cards [fixes #CAMPUS-101]',
      authorId: sarah.id,
      projectId: projectCampus.id,
      taskId: task1.id,
      filesChanged: 3,
      diffSummary: JSON.stringify({
        filesCount: 3,
        fileList: ['src/App.jsx', 'src/index.css', 'src/components/Navbar.jsx']
      }),
      createdAt: new Date(Date.now() - 3600 * 1000 * 48)
    }
  });

  const commit2 = await prisma.commit.create({
    data: {
      branchId: campusMain.id,
      parentId: commit1.id,
      hash: 'c4e8b30',
      message: 'feat(ai): integrate Orbit AI copilot with smart task breakdown [fixes #CAMPUS-102]',
      authorId: elena.id,
      projectId: projectCampus.id,
      taskId: task2.id,
      filesChanged: 2,
      diffSummary: JSON.stringify({
        filesCount: 2,
        fileList: ['src/services/aiService.js', 'src/components/AiCopilot.jsx']
      }),
      createdAt: new Date(Date.now() - 3600 * 1000 * 24)
    }
  });

  console.log('✅ Created branches and commit records');

  // 5b. An active sprint holding the work already in flight
  const sprint = await prisma.sprint.create({
    data: {
      projectId: projectCampus.id,
      name: 'Sprint 1',
      goal: 'Ship the core board, AI copilot and repository explorer.',
      status: 'ACTIVE',
      order: 1,
      startDate: new Date(now.getTime() - 7 * dayMs),
      endDate: new Date(now.getTime() + 7 * dayMs)
    }
  });
  await prisma.task.updateMany({
    where: { projectId: projectCampus.id, status: { in: ['IN_PROGRESS', 'REVIEW'] } },
    data: { sprintId: sprint.id }
  });
  console.log('✅ Created active sprint');

  // 6. Create Virtual Repository Files for SmartCampus AI
  await prisma.repoFile.createMany({
    data: [
      {
        projectId: projectCampus.id,
        path: 'README.md',
        name: 'README.md',
        isDirectory: false,
        content: `# SmartCampus AI 🎓\n\nAn intelligent campus assistant built with React, Node.js, and Google Gemini AI.\n\n## Team Members\n- Alex Chen (Tech Lead)\n- Sarah Jenkins (UI/UX)\n- Marcus Brody (Backend)\n- Elena Rostova (AI Lead)\n\n## Features\n- Interactive 3D Kanban workflow\n- Git commit integration linking code to student deliverables\n- AI assistant for automated task breakdown and schedule assistance\n`,
        size: 420,
        lastCommitHash: commit1.hash
      },
      {
        projectId: projectCampus.id,
        path: 'package.json',
        name: 'package.json',
        isDirectory: false,
        content: `{\n  "name": "smart-campus-ai",\n  "version": "1.0.0",\n  "private": true,\n  "dependencies": {\n    "react": "^19.0.0",\n    "tailwindcss": "^4.0.0",\n    "lucide-react": "^1.0.0"\n  }\n}`,
        size: 190,
        lastCommitHash: commit1.hash
      },
      {
        projectId: projectCampus.id,
        path: 'src',
        name: 'src',
        isDirectory: true,
        content: null,
        size: 0
      },
      {
        projectId: projectCampus.id,
        path: 'src/App.jsx',
        name: 'App.jsx',
        isDirectory: false,
        content: `import React from 'react';\nimport Navbar from './components/Navbar';\nimport CampusMap from './components/CampusMap';\n\nexport default function App() {\n  return (\n    <div className="min-h-screen bg-slate-950 text-white">\n      <Navbar title="SmartCampus AI" />\n      <main className="container mx-auto p-6">\n        <CampusMap />\n      </main>\n    </div>\n  );\n}`,
        size: 340,
        lastCommitHash: commit1.hash
      },
      {
        projectId: projectCampus.id,
        path: 'src/services/aiService.js',
        name: 'aiService.js',
        isDirectory: false,
        content: `// Orbit AI Integration for SmartCampus\nexport async function queryCampusAi(prompt) {\n  const response = await fetch('/api/ai/chat', {\n    method: 'POST',\n    headers: { 'Content-Type': 'application/json' },\n    body: JSON.stringify({ message: prompt })\n  });\n  return response.json();\n}`,
        size: 290,
        lastCommitHash: commit2.hash
      }
    ]
  });

  console.log('✅ Created repository files');

  // 7. Create Task Comments
  await prisma.taskComment.create({
    data: {
      taskId: task1.id,
      userId: sarah.id,
      content: 'I updated the color palette with smooth glowing neon accents and responsive mobile drawer!'
    }
  });

  await prisma.taskComment.create({
    data: {
      taskId: task1.id,
      userId: alex.id,
      content: '🚀 **Auto-Resolved via Commit `9f2a41d`**: Code committed and verified. Task moved to Done.'
    }
  });

  // 8. Create Chat Messages
  await prisma.chatMessage.createMany({
    data: [
      {
        projectId: projectCampus.id,
        userId: alex.id,
        message: 'Welcome everyone to the graduation capstone workspace! Let us review the Kanban board for Sprint 1.'
      },
      {
        projectId: projectCampus.id,
        userId: sarah.id,
        message: 'I finished #CAMPUS-101 and pushed commit 9f2a41d. The 3D UI cards look super clean!'
      },
      {
        projectId: projectCampus.id,
        userId: elena.id,
        message: 'The AI Copilot in #CAMPUS-102 is tested with both Gemini API and smart local fallback. Ready for demo.'
      },
      {
        projectId: projectCampus.id,
        userId: marcus.id,
        message: 'Awesome progress team. Working on the code repo uploader now in #CAMPUS-104.'
      }
    ]
  });

  console.log('✅ Seeded chat messages');

  // 9. One open blocker, with the notification it raises for the project admins
  const blocker = await prisma.blocker.create({
    data: {
      projectId: projectCampus.id,
      taskId: task2.id,
      reportedById: elena.id,
      title: 'Ollama model download blocked on the lab network',
      description: 'The campus firewall blocks the model registry, so local AI cannot be tested from the lab.',
      severity: 'HIGH',
      status: 'OPEN'
    }
  });
  const campusAdmins = await prisma.projectMember.findMany({
    where: { projectId: projectCampus.id, role: { in: ['OWNER', 'ADMIN'] }, userId: { not: null } },
    select: { userId: true }
  });
  await prisma.notification.createMany({
    data: campusAdmins.map((m) => ({
      userId: m.userId,
      projectId: projectCampus.id,
      type: 'BLOCKER_REPORTED',
      title: 'Blocker reported on CAMPUS-102',
      body: blocker.title,
      entityId: blocker.id,
      actorId: elena.id
    }))
  });
  console.log('✅ Seeded a blocker and its notifications');
  console.log('🎉 Database seeding complete! Sign in with any seeded email and password demo123.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
