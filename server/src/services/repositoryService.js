/**
 * Kyra — GitHub-style Repositories service.
 *
 * Bridges Kyra's workspace model (`Project`, `RepoFile`, `Branch`, `Commit`,
 * `ProjectMember`, VS Code `connectionCode`) with first-class Pull Requests,
 * Push/Pull sync controls, Collaborator invitations (by email or username),
 * and Sync Activity audit logs.
 */
import prisma from '../prisma.js';
import * as projects from '../repositories/projectRepository.js';
import * as repoFiles from '../repositories/repoFileRepository.js';
import * as commitService from './commitService.js';
import * as branchService from './branchService.js';
import * as memberService from './memberService.js';
import { emailService } from './emailService.js';
import { notify, projectAdmins } from './notificationService.js';
import { logAndPublishSync } from './syncActivityService.js';
import {
  ROLES,
  ROLE_LABELS,
  can,
  normalizeRole,
  permissionsFor,
  repoRoleLabel
} from '../lib/roles.js';
import { DEFAULT_BRANCH } from '../lib/domain.js';
import { publicUser, memberUserSelect } from '../lib/selects.js';
import { serializeBranch, serializeCommits, commitRelations } from '../lib/serialize.js';
import { sanitizeRepoPath, basename, dirname } from '../lib/paths.js';
import { withUniqueCode } from '../lib/connectionCode.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/http.js';
import { realtime } from '../realtime/bus.js';

const GITIGNORE_TEMPLATES = Object.freeze({
  Node: 'node_modules/\ndist/\nbuild/\n.env\n.env.local\n*.log\n.DS_Store\n',
  Python: '__pycache__/\n*.py[cod]\n.venv/\nvenv/\n.env\n*.egg-info/\ndist/\n',
  General: '.env\n.DS_Store\nThumbs.db\n*.log\n'
});

function slugifyRepoName(raw) {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'repository';
}

async function allocateProjectKey(baseText, tx = prisma) {
  const letters = String(baseText || 'REPO')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  const stem = (letters.slice(0, 6) || 'REPO').padEnd(3, 'X');
  for (let attempt = 0; attempt < 50; attempt++) {
    const candidate = attempt === 0 ? stem : `${stem.slice(0, 6)}${attempt + 1}`;
    const existing = await tx.project.findUnique({ where: { key: candidate }, select: { id: true } });
    if (!existing) return candidate;
  }
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase().replace(/[^A-Z0-9]/g, 'R');
  return `${stem.slice(0, 4)}${rand}`;
}

function formatCollaborator(m) {
  const canonical = normalizeRole(m.role);
  const displayName = m.user?.name || m.name || m.email.split('@')[0];
  const avatar = m.user?.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(displayName)}`;
  return {
    id: m.id,
    projectId: m.projectId,
    userId: m.userId,
    email: m.email,
    name: displayName,
    avatar,
    role: canonical,
    roleLabel: repoRoleLabel(canonical),
    projectRoleLabel: ROLE_LABELS[canonical],
    title: m.user?.role || null,
    status: m.status,
    invitedAt: m.invitedAt,
    joinedAt: m.joinedAt
  };
}

/** Attach userId onto any pending email-only invitations for this signed-in user. */
async function linkPendingEmailInvites(user) {
  if (!user?.id || !user?.email) return;
  const cleanEmail = user.email.toLowerCase();
  const orphans = await prisma.projectMember.findMany({
    where: { email: cleanEmail, userId: null },
    select: { id: true, projectId: true }
  });
  for (const row of orphans) {
    // Guard against unique(projectId, userId) just in case
    const duplicate = await prisma.projectMember.findFirst({
      where: { projectId: row.projectId, userId: user.id }
    });
    if (!duplicate) {
      await prisma.projectMember.update({
        where: { id: row.id },
        data: { userId: user.id }
      });
    }
  }
}

/**
 * List all repositories accessible to `user` (both ACTIVE collaborations and
 * pending INVITED repositories), filterable by `all` | `owned` | `shared` | `invited`.
 */
export async function listForUser(user, { filter = 'all', search = '' } = {}) {
  await linkPendingEmailInvites(user);

  const rows = await prisma.project.findMany({
    where: {
      members: {
        some: {
          userId: user.id,
          status: { in: ['ACTIVE', 'INVITED'] }
        }
      }
    },
    orderBy: { updatedAt: 'desc' },
    include: {
      createdBy: publicUser,
      connectedUser: publicUser,
      members: {
        include: { user: publicUser },
        orderBy: { invitedAt: 'asc' }
      },
      _count: {
        select: {
          commits: true,
          branches: true
        }
      }
    }
  });

  if (rows.length === 0) return [];

  const projectIds = rows.map((r) => r.id);
  const [fileCounts, openPrCounts] = await Promise.all([
    prisma.repoFile.groupBy({
      by: ['projectId'],
      where: { projectId: { in: projectIds }, isDirectory: false },
      _count: { _all: true }
    }),
    prisma.pullRequest.groupBy({
      by: ['projectId'],
      where: { projectId: { in: projectIds }, status: 'OPEN' },
      _count: { _all: true }
    })
  ]);

  const filesByProject = new Map(fileCounts.map((f) => [f.projectId, f._count._all]));
  const prsByProject = new Map(openPrCounts.map((p) => [p.projectId, p._count._all]));

  const mapped = rows
    .map((p) => {
      const mine = p.members.find((m) => m.userId === user.id);
      if (!mine) return null;
      const myRole = normalizeRole(mine.role);
      const membershipStatus = mine.status;
      const isOwned = membershipStatus === 'ACTIVE' && (p.createdById === user.id || myRole === ROLES.OWNER);
      const ownerMember = p.members.find((m) => normalizeRole(m.role) === ROLES.OWNER && m.user);
      const owner = p.createdBy || ownerMember?.user || null;
      const activeCollaborators = p.members.filter((m) => m.status === 'ACTIVE').length;

      return {
        id: p.id,
        key: p.key,
        name: p.repoName || slugifyRepoName(p.title),
        title: p.title,
        description: p.description || '',
        visibility: p.visibility || 'PUBLIC',
        category: p.category,
        defaultBranch: DEFAULT_BRANCH,
        myRole,
        roleLabel: repoRoleLabel(myRole),
        membershipStatus,
        isOwned,
        invitedAt: mine.invitedAt,
        joinedAt: mine.joinedAt,
        owner,
        // Hide pairing credentials until the user is an ACTIVE member
        connectionCode: membershipStatus === 'ACTIVE' ? p.connectionCode : null,
        extensionStatus: p.extensionStatus,
        lastSyncedAt: p.lastSyncedAt,
        connectedUser: p.connectedUser ?? null,
        counts: {
          files: filesByProject.get(p.id) || 0,
          commits: p._count.commits,
          branches: Math.max(p._count.branches, 1),
          openPullRequests: prsByProject.get(p.id) || 0,
          collaborators: activeCollaborators
        },
        createdAt: p.createdAt,
        updatedAt: p.updatedAt
      };
    })
    .filter(Boolean);

  const f = String(filter || 'all').toLowerCase();
  const q = String(search || '').trim().toLowerCase();

  return mapped.filter((repo) => {
    if (f === 'owned' && !repo.isOwned) return false;
    if (f === 'shared' && repo.isOwned) return false;
    if (f === 'invited' && repo.membershipStatus !== 'INVITED') return false;
    if (q) {
      const hay = `${repo.name} ${repo.title} ${repo.description} ${repo.owner?.name || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

/**
 * Create a new GitHub-style repository (backed by a Kyra workspace so Kanban,
 * Control Tree, and VS Code extension pairing all work out of the box).
 */
export async function createRepository(actor, input) {
  const {
    name,
    title,
    description = '',
    visibility = 'PUBLIC',
    initializeWithReadme = true,
    gitignoreTemplate = 'None'
  } = input;

  const cleanRepoName = slugifyRepoName(name);
  const displayTitle = (title || name).trim();
  const vis = String(visibility || 'PUBLIC').toUpperCase() === 'PRIVATE' ? 'PRIVATE' : 'PUBLIC';

  // Prevent duplicate repository slug owned by the same user
  const duplicateSlug = await prisma.project.findFirst({
    where: { createdById: actor.user.id, repoName: cleanRepoName },
    select: { id: true }
  });
  if (duplicateSlug) {
    throw conflict(`You already own a repository named "${cleanRepoName}"`);
  }

  const starterFiles = [];
  if (initializeWithReadme !== false) {
    const readmeBody = `# ${cleanRepoName}\n\n${description ? `${description}\n\n` : ''}## Getting Started\n\nThis repository is managed in **kyraAI** and supports live synchronization with the **kyraAI VS Code Extension**.\n\n### Sync with VS Code\n1. Open the **kyraAI** extension in VS Code.\n2. Sign in with your workspace account.\n3. Paste this repository's connection code from the **Code** tab.\n`;
    starterFiles.push({
      path: 'README.md',
      name: 'README.md',
      content: readmeBody,
      size: Buffer.byteLength(readmeBody, 'utf8'),
      isDirectory: false
    });
  }
  if (gitignoreTemplate && GITIGNORE_TEMPLATES[gitignoreTemplate]) {
    const body = GITIGNORE_TEMPLATES[gitignoreTemplate];
    starterFiles.push({
      path: '.gitignore',
      name: '.gitignore',
      content: body,
      size: Buffer.byteLength(body, 'utf8'),
      isDirectory: false
    });
  }

  const createdProject = await withUniqueCode((connectionCode) =>
    prisma.$transaction(async (tx) => {
      const key = await allocateProjectKey(cleanRepoName, tx);
      const proj = await tx.project.create({
        data: {
          key,
          title: displayTitle,
          repoName: cleanRepoName,
          description: description.trim(),
          category: 'Repository',
          visibility: vis,
          connectionCode,
          createdById: actor.user.id
        }
      });

      await tx.branch.create({
        data: {
          projectId: proj.id,
          name: DEFAULT_BRANCH,
          isProtected: true,
          createdById: actor.user.id
        }
      });

      await tx.projectMember.create({
        data: {
          projectId: proj.id,
          userId: actor.user.id,
          email: actor.user.email.toLowerCase(),
          name: actor.user.name,
          role: ROLES.OWNER,
          status: 'ACTIVE',
          joinedAt: new Date()
        }
      });

      return proj;
    })
  );

  const ownerActor = {
    user: actor.user,
    membership: { projectId: createdProject.id, userId: actor.user.id, role: ROLES.OWNER }
  };

  if (starterFiles.length > 0) {
    await commitService.create(
      ownerActor,
      createdProject.id,
      {
        branch: DEFAULT_BRANCH,
        message: 'Initial commit',
        files: starterFiles
      },
      { source: 'WEB', allowContributorTrunk: true }
    );
  } else {
    await logAndPublishSync({
      projectId: createdProject.id,
      userId: actor.user.id,
      action: 'SYNC',
      source: 'WEB',
      branch: DEFAULT_BRANCH,
      commitMessage: 'Created empty repository',
      filesChanged: 0
    });
  }

  return detail(ownerActor, createdProject.id);
}

/** Accept a pending repository invitation for the signed-in user. */
export async function acceptInvitation(user, projectId) {
  await linkPendingEmailInvites(user);
  const member = await prisma.projectMember.findFirst({
    where: {
      projectId,
      OR: [{ userId: user.id }, { email: user.email.toLowerCase() }]
    }
  });
  if (!member) throw notFound('Repository invitation not found');

  if (member.status !== 'ACTIVE') {
    const updated = await projects.updateMember(member.id, {
      userId: user.id,
      status: 'ACTIVE',
      joinedAt: new Date(),
      inviteToken: null
    });
    const formatted = memberService.formatMember(updated, null);
    realtime().toProject(projectId, 'member:added', formatted);
    await notify(
      await projectAdmins(projectId),
      {
        type: 'REPO_INVITED',
        title: `${user.name} accepted repository invitation`,
        body: `${user.name} joined as ${repoRoleLabel(updated.role)}.`,
        projectId
      },
      user.id
    );
  }

  const activeActor = {
    user,
    membership: { id: member.id, projectId, userId: user.id, role: normalizeRole(member.role) }
  };
  return detail(activeActor, projectId);
}

/** Decline a pending repository invitation. */
export async function declineInvitation(user, projectId) {
  await linkPendingEmailInvites(user);
  const member = await prisma.projectMember.findFirst({
    where: {
      projectId,
      OR: [{ userId: user.id }, { email: user.email.toLowerCase() }]
    }
  });
  if (!member) throw notFound('Repository invitation not found');
  if (member.status !== 'INVITED') {
    throw badRequest('Only a pending invitation can be declined');
  }
  await projects.removeMember(member.id);
  return { success: true, message: 'Invitation declined' };
}

/**
 * Compute the effective file map (path -> file row) on `branchName`.
 * On `main`, this is `RepoFile` directly. On a feature branch, commits made on
 * that branch overlay `main`'s files without mutating `main`.
 */
async function buildBranchWorkingTree(projectId, branchName = DEFAULT_BRANCH, { includeContent = false } = {}) {
  const baseSelect = {
    id: true,
    path: true,
    name: true,
    isDirectory: true,
    size: true,
    lastCommitHash: true,
    updatedAt: true,
    ...(includeContent ? { content: true } : {})
  };
  const trunkFiles = await prisma.repoFile.findMany({
    where: { projectId },
    select: baseSelect,
    orderBy: [{ isDirectory: 'desc' }, { path: 'asc' }]
  });

  const map = new Map(trunkFiles.map((f) => [f.path, { ...f }]));
  if (!branchName || branchName === DEFAULT_BRANCH) {
    return map;
  }

  const branch = await prisma.branch.findUnique({
    where: { projectId_name: { projectId, name: branchName } },
    select: { id: true, isProtected: true }
  });
  if (!branch) throw notFound(`Branch '${branchName}' not found`);
  if (branch.isProtected) return map;

  const branchChanges = await prisma.commitFile.findMany({
    where: { commit: { branchId: branch.id } },
    orderBy: { commit: { createdAt: 'asc' } },
    select: {
      id: true,
      path: true,
      action: true,
      size: true,
      ...(includeContent ? { content: true } : {}),
      commit: { select: { hash: true, createdAt: true } }
    }
  });

  for (const ch of branchChanges) {
    // Ensure parent directories exist in the virtual tree
    let dir = dirname(ch.path);
    while (dir) {
      if (!map.has(dir)) {
        map.set(dir, {
          id: `dir:${dir}`,
          path: dir,
          name: basename(dir),
          isDirectory: true,
          size: 0,
          lastCommitHash: ch.commit.hash,
          updatedAt: ch.commit.createdAt
        });
      }
      dir = dirname(dir);
    }

    const prev = map.get(ch.path);
    map.set(ch.path, {
      id: prev?.id || ch.id,
      path: ch.path,
      name: basename(ch.path),
      isDirectory: false,
      size: ch.size ?? prev?.size ?? 0,
      lastCommitHash: ch.commit.hash,
      updatedAt: ch.commit.createdAt,
      ...(includeContent ? { content: ch.content ?? prev?.content ?? '' } : {})
    });
  }

  return map;
}

/** Find root README.md (case-insensitive) on the chosen branch, including its Markdown content. */
async function findReadme(projectId, branchName = DEFAULT_BRANCH) {
  if (branchName && branchName !== DEFAULT_BRANCH) {
    const branch = await prisma.branch.findUnique({
      where: { projectId_name: { projectId, name: branchName } },
      select: { id: true }
    });
    if (branch) {
      const branchReadmes = await prisma.commitFile.findMany({
        where: { commit: { branchId: branch.id } },
        orderBy: { commit: { createdAt: 'desc' } },
        select: {
          path: true,
          size: true,
          content: true,
          commit: { select: { hash: true, createdAt: true } }
        }
      });
      const hit = branchReadmes.find((f) => !f.path.includes('/') && f.path.toLowerCase() === 'readme.md' && f.content !== null);
      if (hit) {
        return {
          path: hit.path,
          name: basename(hit.path),
          content: hit.content,
          size: hit.size,
          lastCommitHash: hit.commit.hash,
          updatedAt: hit.commit.createdAt
        };
      }
    }
  }

  const rootFiles = await prisma.repoFile.findMany({
    where: { projectId, isDirectory: false },
    select: { path: true, name: true, size: true, lastCommitHash: true, updatedAt: true }
  });
  const readmeMeta = rootFiles.find((f) => !f.path.includes('/') && f.path.toLowerCase() === 'readme.md');
  if (!readmeMeta) return null;

  const full = await prisma.repoFile.findUnique({
    where: { projectId_path: { projectId, path: readmeMeta.path } }
  });
  return full
    ? {
        path: full.path,
        name: full.name,
        content: full.content || '',
        size: full.size,
        lastCommitHash: full.lastCommitHash,
        updatedAt: full.updatedAt
      }
    : null;
}

/**
 * Full GitHub-style repository detail payload.
 */
export async function detail(actor, projectId, { branch = DEFAULT_BRANCH } = {}) {
  await branchService.ensureTrunk(prisma, projectId);

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: {
      createdBy: publicUser,
      connectedUser: publicUser,
      branches: {
        include: {
          baseBranch: { select: { name: true } },
          forkPoint: { select: { hash: true } },
          createdBy: publicUser,
          _count: { select: { commits: true } }
        },
        orderBy: [{ isProtected: 'desc' }, { createdAt: 'asc' }]
      },
      members: {
        include: { user: publicUser },
        orderBy: { invitedAt: 'asc' }
      }
    }
  });
  if (!project) throw notFound('Repository not found');

  const activeBranchName = project.branches.some((b) => b.name === branch) ? branch : DEFAULT_BRANCH;
  const activeBranchRow = project.branches.find((b) => b.name === activeBranchName);

  const [latestCommits, prStats, filesCount, totalCommits, readme] = await Promise.all([
    prisma.commit.findMany({
      where: { projectId, ...(activeBranchRow ? { branchId: activeBranchRow.id } : {}) },
      include: { author: publicUser, ...commitRelations },
      orderBy: { createdAt: 'desc' },
      take: 1
    }),
    prisma.pullRequest.groupBy({
      by: ['status'],
      where: { projectId },
      _count: { _all: true }
    }),
    prisma.repoFile.count({ where: { projectId, isDirectory: false } }),
    prisma.commit.count({ where: { projectId } }),
    findReadme(projectId, activeBranchName)
  ]);

  const prCountByStatus = Object.fromEntries(prStats.map((r) => [r.status, r._count._all]));
  const myRole = normalizeRole(actor.membership.role);
  const ownerMember = project.members.find((m) => normalizeRole(m.role) === ROLES.OWNER && m.user);
  const owner = project.createdBy || ownerMember?.user || null;
  const repoSlug = project.repoName || slugifyRepoName(project.title);

  return {
    id: project.id,
    key: project.key,
    name: repoSlug,
    title: project.title,
    description: project.description || '',
    visibility: project.visibility || 'PUBLIC',
    defaultBranch: DEFAULT_BRANCH,
    activeBranch: activeBranchName,
    owner,
    isOwned: project.createdById === actor.user.id || myRole === ROLES.OWNER,
    myRole,
    roleLabel: repoRoleLabel(myRole),
    permissions: permissionsFor(myRole),
    branches: project.branches.map(serializeBranch),
    latestCommit: latestCommits[0] ? serializeCommits(latestCommits)[0] : null,
    readme,
    sync: {
      connectionCode: project.connectionCode,
      extensionStatus: project.extensionStatus,
      lastSyncedAt: project.lastSyncedAt,
      connectedUser: project.connectedUser ?? null,
      cloneUri: `kyra://${repoSlug}`,
      cliCommand: `kyra clone ${project.connectionCode}`
    },
    counts: {
      files: filesCount,
      commits: totalCommits,
      branches: project.branches.length,
      collaborators: project.members.filter((m) => m.status === 'ACTIVE').length,
      pendingInvites: project.members.filter((m) => m.status === 'INVITED').length,
      pullRequests: {
        open: prCountByStatus.OPEN || 0,
        merged: prCountByStatus.MERGED || 0,
        closed: prCountByStatus.CLOSED || 0,
        total: (prCountByStatus.OPEN || 0) + (prCountByStatus.MERGED || 0) + (prCountByStatus.CLOSED || 0)
      }
    },
    createdAt: project.createdAt,
    updatedAt: project.updatedAt
  };
}

/** Update repository metadata/settings (Owner or Maintainer). */
export async function updateRepository(actor, projectId, changes) {
  const data = {};
  if (changes.name !== undefined) data.repoName = slugifyRepoName(changes.name);
  if (changes.title !== undefined) data.title = changes.title.trim();
  if (changes.description !== undefined) data.description = changes.description.trim();
  if (changes.visibility !== undefined) {
    data.visibility = String(changes.visibility).toUpperCase() === 'PRIVATE' ? 'PRIVATE' : 'PUBLIC';
  }
  const updated = await projects.update(projectId, data);
  realtime().toProject(projectId, 'project:updated', updated);
  return detail(actor, projectId);
}

/** Delete a repository permanently (Owner ONLY). */
export async function deleteRepository(actor, projectId) {
  if (!can(actor.membership.role, 'repo:delete')) {
    throw forbidden('Only the Repository Owner can delete this repository');
  }
  await projects.remove(projectId);
  realtime().toProject(projectId, 'project:deleted', { projectId });
  return { success: true, message: 'Repository deleted permanently' };
}

// ── Code / Files Browser ─────────────────────────────────────────────────────

export async function listFiles(projectId, { branch = DEFAULT_BRANCH } = {}) {
  const map = await buildBranchWorkingTree(projectId, branch, { includeContent: false });
  const files = [...map.values()].sort((a, b) => {
    if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
    return a.path.localeCompare(b.path);
  });
  const readme = await findReadme(projectId, branch);
  return { branch, files, readme };
}

export async function readFile(projectId, { path: rawPath, branch = DEFAULT_BRANCH }) {
  const clean = sanitizeRepoPath(rawPath);
  if (branch && branch !== DEFAULT_BRANCH) {
    const map = await buildBranchWorkingTree(projectId, branch, { includeContent: true });
    const file = map.get(clean);
    if (!file) throw notFound('File not found on this branch');
    return file;
  }
  const file = await repoFiles.findByPath(projectId, clean);
  if (!file) throw notFound('File not found');
  return file;
}

export async function saveFile(
  actor,
  projectId,
  { path: rawPath, content = '', isDirectory = false, branch = DEFAULT_BRANCH, commitMessage },
  { source } = {}
) {
  const clean = sanitizeRepoPath(rawPath);
  if (isDirectory) {
    const dir = await repoFiles.save(projectId, { path: clean, content: null, isDirectory: true });
    realtime().toProject(projectId, 'repo:file_saved', {
      id: dir.id,
      path: dir.path,
      name: dir.name,
      isDirectory: true,
      size: 0,
      updatedAt: dir.updatedAt
    });
    return { file: dir, commit: null };
  }

  const targetBranch = branch || DEFAULT_BRANCH;
  const message = (commitMessage && commitMessage.trim()) || `Update ${clean}`;
  const { commit } = await commitService.create(
    actor,
    projectId,
    {
      branch: targetBranch,
      message,
      files: [{ path: clean, content }]
    },
    { source, allowContributorTrunk: true }
  );

  const saved = await readFile(projectId, { path: clean, branch: targetBranch });
  return { file: saved, commit };
}

export async function removeFile(actor, projectId, { path: rawPath }, { source } = {}) {
  const clean = sanitizeRepoPath(rawPath);
  const existing = await repoFiles.findByPath(projectId, clean);
  if (!existing) throw notFound('File not found');
  await repoFiles.removeByPath(projectId, clean);
  realtime().toProject(projectId, 'repo:file_deleted', { path: clean });
  await logAndPublishSync({
    projectId,
    userId: actor.user.id,
    action: 'PUSH',
    source,
    branch: DEFAULT_BRANCH,
    commitMessage: `Delete ${clean}`,
    filesChanged: 1
  });
  return { success: true, path: clean };
}

// ── Push & Pull Sync Controls (Web + VS Code Extension) ──────────────────────

export async function pull(actor, projectId, { branch = DEFAULT_BRANCH } = {}, { source } = {}) {
  const map = await buildBranchWorkingTree(projectId, branch, { includeContent: true });
  const files = [...map.values()].sort((a, b) => a.path.localeCompare(b.path));
  const nonDirCount = files.filter((f) => !f.isDirectory).length;

  const branchRow = await prisma.branch.findUnique({
    where: { projectId_name: { projectId, name: branch } },
    select: { id: true }
  });
  const latestRows = branchRow
    ? await prisma.commit.findMany({
        where: { projectId, branchId: branchRow.id },
        include: { author: publicUser, ...commitRelations },
        orderBy: { createdAt: 'desc' },
        take: 1
      })
    : [];
  const latestCommit = latestRows[0] ? serializeCommits(latestRows)[0] : null;
  const readme = await findReadme(projectId, branch);

  const activityEntry = await logAndPublishSync({
    projectId,
    userId: actor.user.id,
    action: 'PULL',
    source,
    branch,
    commitHash: latestCommit?.hash ?? null,
    commitMessage: latestCommit
      ? `Pulled ${branch} @ ${latestCommit.hash} (${latestCommit.message})`
      : `Pulled ${nonDirCount} file(s) from ${branch}`,
    filesChanged: nonDirCount
  });

  return {
    branch,
    syncedAt: activityEntry.createdAt,
    latestCommit,
    filesCount: nonDirCount,
    files,
    readme,
    activity: activityEntry
  };
}

export async function push(
  actor,
  projectId,
  { branch = DEFAULT_BRANCH, message, files = [] },
  { source } = {}
) {
  if (!Array.isArray(files) || files.length === 0) {
    throw badRequest('At least one file is required to push');
  }

  const cleanFiles = files.map((f) => {
    const clean = sanitizeRepoPath(f.path);
    return {
      path: clean,
      name: f.name || basename(clean),
      content: typeof f.content === 'string' ? f.content : '',
      action: f.action
    };
  });

  const commitMsg = (message && message.trim()) || `Push ${cleanFiles.length} file(s) to ${branch}`;
  const { commit } = await commitService.create(
    actor,
    projectId,
    {
      branch,
      message: commitMsg,
      files: cleanFiles
    },
    { source, allowContributorTrunk: true }
  );

  const readme = await findReadme(projectId, branch);
  return {
    branch,
    commit,
    filesPushed: cleanFiles.length,
    readme,
    syncedAt: commit.createdAt
  };
}

// ── Pull Requests ────────────────────────────────────────────────────────────

const prInclude = {
  author: publicUser,
  mergedBy: publicUser
};

export async function listPullRequests(projectId, { status } = {}) {
  const normalizedStatus = status && ['OPEN', 'MERGED', 'CLOSED'].includes(String(status).toUpperCase())
    ? String(status).toUpperCase()
    : undefined;

  const [items, grouped] = await Promise.all([
    prisma.pullRequest.findMany({
      where: { projectId, ...(normalizedStatus ? { status: normalizedStatus } : {}) },
      include: prInclude,
      orderBy: { createdAt: 'desc' }
    }),
    prisma.pullRequest.groupBy({
      by: ['status'],
      where: { projectId },
      _count: { _all: true }
    })
  ]);

  const counts = Object.fromEntries(grouped.map((g) => [g.status, g._count._all]));
  return {
    pullRequests: items,
    counts: {
      open: counts.OPEN || 0,
      merged: counts.MERGED || 0,
      closed: counts.CLOSED || 0,
      total: (counts.OPEN || 0) + (counts.MERGED || 0) + (counts.CLOSED || 0)
    }
  };
}

export async function getPullRequestDetail(projectId, prId) {
  const pr = await prisma.pullRequest.findFirst({
    where: { id: prId, projectId },
    include: prInclude
  });
  if (!pr) throw notFound('Pull request not found');

  const [sourceBranch, trunk] = await Promise.all([
    prisma.branch.findUnique({
      where: { projectId_name: { projectId, name: pr.sourceBranch } },
      include: { forkPoint: { select: { createdAt: true, hash: true } } }
    }),
    branchService.ensureTrunk(prisma, projectId)
  ]);

  let commits = [];
  let changedFiles = [];
  let conflicts = [];

  if (sourceBranch) {
    const rawCommits = await prisma.commit.findMany({
      where: { projectId, branchId: sourceBranch.id },
      include: { author: publicUser, ...commitRelations },
      orderBy: { createdAt: 'desc' }
    });
    commits = serializeCommits(rawCommits);

    const branchCommitFiles = await prisma.commitFile.findMany({
      where: { commit: { branchId: sourceBranch.id } },
      orderBy: { commit: { createdAt: 'asc' } },
      select: { path: true, action: true, size: true, content: true }
    });

    const latestByPath = new Map();
    for (const f of branchCommitFiles) {
      latestByPath.set(f.path, f);
    }

    const paths = [...latestByPath.keys()];
    const mainFiles = paths.length ? await repoFiles.findExisting(projectId, paths) : [];
    const mainByPath = new Map(mainFiles.map((f) => [f.path, f.content]));

    changedFiles = paths.map((p) => {
      const bf = latestByPath.get(p);
      return {
        path: bf.path,
        action: bf.action,
        size: bf.size,
        branchContent: bf.content ?? '',
        mainContent: mainByPath.get(p) ?? null
      };
    });

    if (pr.status === 'OPEN' && sourceBranch.status !== 'MERGED') {
      const planned = await branchService.planMerge(sourceBranch, trunk);
      conflicts = planned.conflicts;
    }
  }

  return {
    ...pr,
    commits,
    changedFiles,
    conflicts,
    canCleanlyMerge: conflicts.length === 0
  };
}

export async function createPullRequest(
  actor,
  projectId,
  { title, description = '', sourceBranch, targetBranch = DEFAULT_BRANCH }
) {
  if (sourceBranch === targetBranch) {
    throw badRequest('Source and target branches must be different');
  }
  if (targetBranch !== DEFAULT_BRANCH) {
    throw badRequest(`Pull requests currently target '${DEFAULT_BRANCH}'`);
  }

  const branch = await prisma.branch.findUnique({
    where: { projectId_name: { projectId, name: sourceBranch } },
    include: { _count: { select: { commits: true } } }
  });
  if (!branch) throw notFound(`Branch '${sourceBranch}' does not exist in this repository`);
  if (branch.isProtected) throw badRequest('Cannot open a pull request from the protected trunk');
  if (branch.status === 'MERGED') throw conflict(`Branch '${sourceBranch}' has already been merged`);
  if (branch._count.commits === 0) {
    throw badRequest(`Branch '${sourceBranch}' has no commits yet. Push or commit changes to it first.`);
  }

  const existingOpen = await prisma.pullRequest.findFirst({
    where: { projectId, sourceBranch, targetBranch, status: 'OPEN' },
    select: { id: true, number: true }
  });
  if (existingOpen) {
    throw conflict(`An open pull request (#${existingOpen.number}) already exists for '${sourceBranch}'`);
  }

  const pr = await prisma.$transaction(async (tx) => {
    const agg = await tx.pullRequest.aggregate({
      where: { projectId },
      _max: { number: true }
    });
    const number = (agg._max.number || 0) + 1;

    if (branch.status === 'ACTIVE') {
      await tx.branch.update({
        where: { id: branch.id },
        data: { status: 'MERGE_REQUESTED' }
      });
    }

    return tx.pullRequest.create({
      data: {
        projectId,
        number,
        title: title.trim(),
        description: description.trim() || null,
        status: 'OPEN',
        sourceBranch,
        targetBranch,
        authorId: actor.user.id
      },
      include: prInclude
    });
  });

  realtime().toProject(projectId, 'pr:created', pr);
  await notify(
    await projectAdmins(projectId),
    {
      type: 'PR_OPENED',
      title: `PR #${pr.number}: ${pr.title}`,
      body: `${actor.user.name} opened a pull request from '${sourceBranch}' into '${targetBranch}'.`,
      entityId: pr.id,
      projectId
    },
    actor.user.id
  );

  return pr;
}

export async function mergePullRequest(actor, projectId, prId, { resolutions = {} } = {}) {
  const pr = await prisma.pullRequest.findFirst({
    where: { id: prId, projectId },
    include: prInclude
  });
  if (!pr) throw notFound('Pull request not found');
  if (pr.status !== 'OPEN') {
    throw conflict(`Pull request #${pr.number} is already ${pr.status.toLowerCase()}`);
  }

  const branch = await prisma.branch.findUnique({
    where: { projectId_name: { projectId, name: pr.sourceBranch } },
    select: { id: true, status: true }
  });
  if (!branch) throw notFound(`Source branch '${pr.sourceBranch}' no longer exists`);

  let mergeResult = null;
  if (branch.status !== 'MERGED') {
    mergeResult = await branchService.merge(actor, branch.id, { resolutions });
  }

  const updated = await prisma.pullRequest.update({
    where: { id: pr.id },
    data: {
      status: 'MERGED',
      mergedById: actor.user.id,
      mergedAt: new Date(),
      mergeCommitHash: mergeResult?.commit?.hash ?? pr.mergeCommitHash ?? null
    },
    include: prInclude
  });

  realtime().toProject(projectId, 'pr:updated', updated);
  if (pr.authorId !== actor.user.id) {
    await notify(
      [pr.authorId],
      {
        type: 'PR_MERGED',
        title: `PR #${pr.number} merged`,
        body: `${actor.user.name} merged '${pr.sourceBranch}' into '${pr.targetBranch}'.`,
        entityId: pr.id,
        projectId
      },
      actor.user.id
    );
  }

  return { pullRequest: updated, merge: mergeResult };
}

export async function closePullRequest(actor, projectId, prId) {
  const pr = await prisma.pullRequest.findFirst({
    where: { id: prId, projectId },
    include: prInclude
  });
  if (!pr) throw notFound('Pull request not found');
  if (pr.status !== 'OPEN') {
    throw conflict(`Pull request #${pr.number} is already ${pr.status.toLowerCase()}`);
  }

  const isMaintainer = can(actor.membership.role, 'pr:merge');
  const isAuthor = pr.authorId === actor.user.id;
  if (!isMaintainer && !isAuthor) {
    throw forbidden('Only a Repository Owner, Maintainer, or the pull request author can close this PR');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const closed = await tx.pullRequest.update({
      where: { id: pr.id },
      data: { status: 'CLOSED', closedAt: new Date() },
      include: prInclude
    });

    const otherOpen = await tx.pullRequest.count({
      where: { projectId, sourceBranch: pr.sourceBranch, status: 'OPEN' }
    });
    if (otherOpen === 0) {
      await tx.branch.updateMany({
        where: { projectId, name: pr.sourceBranch, status: 'MERGE_REQUESTED' },
        data: { status: 'ACTIVE' }
      });
    }
    return closed;
  });

  realtime().toProject(projectId, 'pr:updated', updated);
  return updated;
}

// ── Pull / Sync Activity Log ─────────────────────────────────────────────────

export async function listSyncActivity(projectId, { limit = 50, action } = {}) {
  const take = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const cleanAction = action && ['PUSH', 'PULL', 'SYNC', 'CLONE'].includes(String(action).toUpperCase())
    ? String(action).toUpperCase()
    : undefined;

  const logs = await prisma.syncActivityLog.findMany({
    where: { projectId, ...(cleanAction ? { action: cleanAction } : {}) },
    include: { user: publicUser },
    orderBy: { createdAt: 'desc' },
    take
  });

  if (cleanAction && cleanAction !== 'PUSH') {
    return logs;
  }

  // Include historical commits that predate SyncActivityLog so existing repos
  // display their complete commit/push history out of the box.
  const loggedHashes = new Set(logs.map((l) => l.commitHash).filter(Boolean));
  const legacyCommits = await prisma.commit.findMany({
    where: { projectId },
    include: { author: publicUser, branch: { select: { name: true } } },
    orderBy: { createdAt: 'desc' },
    take: 30
  });

  const synthesized = legacyCommits
    .filter((c) => !loggedHashes.has(c.hash))
    .map((c) => ({
      id: `commit-log-${c.id}`,
      projectId,
      userId: c.authorId,
      user: c.author,
      action: 'PUSH',
      source: 'WEB',
      branch: c.branch?.name || DEFAULT_BRANCH,
      commitHash: c.hash,
      commitMessage: c.message,
      filesChanged: c.filesChanged || 1,
      details: null,
      createdAt: c.createdAt
    }));

  return [...logs, ...synthesized]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, take);
}

// ── Collaborators & Access Management ────────────────────────────────────────

export async function listCollaborators(actor, projectId) {
  const members = await projects.listMembers(projectId);
  return members.map(formatCollaborator);
}

async function findTargetUser({ userId, email, username, identifier }) {
  if (userId) {
    const u = await prisma.user.findUnique({ where: { id: userId }, select: memberUserSelect });
    if (!u) throw notFound('No user found with that ID');
    return { user: u, email: u.email.toLowerCase() };
  }

  const raw = String(identifier || email || username || '').trim();
  if (!raw) throw badRequest('Provide an email address or username to invite');

  if (raw.includes('@')) {
    const cleanEmail = raw.toLowerCase();
    const u = await prisma.user.findFirst({
      where: { email: { equals: cleanEmail, mode: 'insensitive' } },
      select: memberUserSelect
    });
    return { user: u, email: u ? u.email.toLowerCase() : cleanEmail };
  }

  // Username lookup (exact case-insensitive name match, or email local-part match)
  const byName = await prisma.user.findFirst({
    where: {
      OR: [
        { name: { equals: raw, mode: 'insensitive' } },
        { email: { equals: `${raw.toLowerCase()}@devorbit.local`, mode: 'insensitive' } }
      ]
    },
    select: memberUserSelect
  });
  if (!byName) {
    throw notFound(`No registered user found matching "${raw}". Enter their exact username or email address.`);
  }
  return { user: byName, email: byName.email.toLowerCase() };
}

export async function inviteCollaborator(
  actor,
  projectId,
  { identifier, email, username, userId, role = ROLES.DEVELOPER, directAdd = false }
) {
  const canonicalRole = normalizeRole(role);
  if (canonicalRole === ROLES.OWNER && actor.membership.role !== ROLES.OWNER) {
    throw forbidden('Only the Repository Owner can grant the Owner role');
  }

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, key: true, title: true, repoName: true }
  });
  if (!project) throw notFound('Repository not found');

  const { user, email: cleanEmail } = await findTargetUser({ userId, email, username, identifier });

  if (user?.id === actor.user.id || cleanEmail === actor.user.email.toLowerCase()) {
    throw badRequest('You are already a member of this repository');
  }

  const existing = await projects.findExistingMember(projectId, { email: cleanEmail, userId: user?.id });
  if (existing) {
    throw conflict(
      existing.status === 'INVITED'
        ? 'This user already has a pending invitation to this repository'
        : 'This user is already a collaborator on this repository'
    );
  }

  const activateImmediately = Boolean(user && directAdd);
  const inviteToken = activateImmediately ? null : emailService.generateInviteToken();

  const created = await projects.createMember({
    projectId,
    userId: user?.id ?? null,
    email: cleanEmail,
    name: user?.name || cleanEmail.split('@')[0],
    role: canonicalRole,
    status: activateImmediately ? 'ACTIVE' : 'INVITED',
    inviteToken,
    joinedAt: activateImmediately ? new Date() : null
  });

  await emailService.sendProjectInviteEmail({
    toEmail: cleanEmail,
    inviterName: actor.user.name,
    projectTitle: project.repoName || project.title,
    projectKey: project.key,
    role: repoRoleLabel(canonicalRole),
    inviteToken
  });

  const formatted = formatCollaborator(created);
  realtime().toProject(projectId, 'member:added', memberService.formatMember(created, project.key));

  if (user?.id) {
    realtime().toUser(user.id, 'repository:invited', {
      repositoryId: projectId,
      repositoryName: project.repoName || project.title,
      inviterName: actor.user.name,
      role: canonicalRole,
      roleLabel: repoRoleLabel(canonicalRole),
      status: created.status
    });
    await notify(
      [user.id],
      {
        type: 'REPO_INVITED',
        title: activateImmediately
          ? `Added to repository ${project.repoName || project.title}`
          : `Invited to repository ${project.repoName || project.title}`,
        body: `${actor.user.name} ${activateImmediately ? 'added' : 'invited'} you as ${repoRoleLabel(canonicalRole)}.`,
        projectId
      },
      actor.user.id
    );
  }

  return formatted;
}

export async function changeCollaboratorRole(actor, projectId, memberId, nextRole) {
  const canonicalRole = normalizeRole(nextRole);
  const updatedMember = await memberService.changeRole(actor, projectId, memberId, canonicalRole);
  const raw = await prisma.projectMember.findUnique({
    where: { id: memberId },
    include: { user: { select: memberUserSelect } }
  });
  if (raw?.userId) {
    realtime().toUser(raw.userId, 'repository:role_changed', {
      repositoryId: projectId,
      role: canonicalRole,
      roleLabel: repoRoleLabel(canonicalRole)
    });
  }
  return raw ? formatCollaborator(raw) : updatedMember;
}

export async function removeCollaborator(actor, projectId, memberId) {
  const target = await projects.findMember(memberId, projectId);
  if (!target) throw notFound('Collaborator not found in this repository');
  await memberService.remove(actor, projectId, memberId);
  if (target.userId) {
    realtime().toUser(target.userId, 'repository:removed', { repositoryId: projectId });
  }
  return { success: true, message: 'Collaborator access revoked' };
}
