/**
 * Kyra — branch resolution and DAG invariants.
 *
 * Rules enforced here:
 *  - every project has exactly one protected trunk ("main");
 *  - a branch belongs to exactly one project, and names are unique within it;
 *  - a child branch records the commit it was cut from, so history is a DAG
 *    rather than a set of parallel lists;
 *  - committed history is append-only — nothing here rewrites an existing commit;
 *  - merging into the trunk needs a human decision for every file both sides
 *    changed, and a branch can only be merged once.
 */
import prisma from '../prisma.js';
import * as repoFiles from '../repositories/repoFileRepository.js';
import { badRequest, conflict } from '../lib/http.js';
import { basename } from '../lib/paths.js';
import { generateCommitHash } from '../lib/commitHash.js';
import { commitRelations, serializeBranch, serializeCommit } from '../lib/serialize.js';
import { publicUser } from '../lib/selects.js';
import { realtime } from '../realtime/bus.js';
import { notify, projectAdmins } from './notificationService.js';
import { DEFAULT_BRANCH } from '../lib/domain.js';
import { checkSyntax } from '../lib/syntaxCheck.js';
import { advanceTask, canProgress, publishAdvanced } from './taskService.js';
import { logAndPublishSync } from './syncActivityService.js';

const branchSelect = {
  id: true,
  projectId: true,
  name: true,
  isProtected: true,
  status: true,
  baseBranchId: true,
  forkPointId: true,
  mergedAt: true,
  createdAt: true
};

/** The project's trunk, created on demand for projects that predate it. */
export async function ensureTrunk(tx, projectId) {
  const existing = await tx.branch.findUnique({
    where: { projectId_name: { projectId, name: DEFAULT_BRANCH } },
    select: branchSelect
  });
  if (existing) return existing;

  return tx.branch.create({
    data: { projectId, name: DEFAULT_BRANCH, isProtected: true },
    select: branchSelect
  });
}

/** Newest commit on a branch, or null when nothing has been committed to it yet. */
export async function branchTip(tx, branchId) {
  return tx.commit.findFirst({
    where: { branchId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: { id: true, hash: true, createdAt: true }
  });
}

/**
 * The commit a new commit on this branch should hang off.
 *
 * Normally the branch tip. For a branch with no commits of its own it is the
 * fork point on the parent branch, so a freshly cut branch continues the trunk's
 * history instead of starting a second, disconnected root.
 */
export async function commitParent(tx, branch) {
  const tip = await branchTip(tx, branch.id);
  if (tip) return tip;
  if (!branch.forkPointId) return null;
  return tx.commit.findUnique({
    where: { id: branch.forkPointId },
    select: { id: true, hash: true, createdAt: true }
  });
}

/**
 * Find a branch by name, creating it off the trunk's current tip if absent.
 *
 * Auto-creation preserves the pre-Phase-2 behaviour, where committing to a new
 * branch name simply worked. Phase 5 adds an explicit branch API that can fork
 * from any chosen historical commit; until then a new branch starts at the tip.
 *
 * @returns {Promise<{branch: object, created: boolean}>}
 */
export async function resolveBranch(tx, projectId, name, userId) {
  const existing = await tx.branch.findUnique({
    where: { projectId_name: { projectId, name } },
    select: branchSelect
  });
  if (existing) return { branch: existing, created: false };

  if (name === DEFAULT_BRANCH) {
    return { branch: await ensureTrunk(tx, projectId), created: true };
  }

  const trunk = await ensureTrunk(tx, projectId);
  const forkPoint = await branchTip(tx, trunk.id);

  const branch = await tx.branch.create({
    data: {
      projectId,
      name,
      createdById: userId ?? null,
      baseBranchId: trunk.id,
      forkPointId: forkPoint?.id ?? null,
      isProtected: false
    },
    select: branchSelect
  });
  return { branch, created: true };
}

// ── Branch lifecycle: create → (request merge) → merge ──────────────────────

const branchView = {
  baseBranch: { select: { name: true } },
  forkPoint: { select: { hash: true } },
  createdBy: publicUser,
  _count: { select: { commits: true } }
};

async function publishBranch(branchId, event) {
  const branch = await prisma.branch.findUnique({ where: { id: branchId }, include: branchView });
  const payload = serializeBranch(branch);
  realtime().toProject(branch.projectId, event, payload);
  return payload;
}

/** Fork a new branch from any commit in the project (the trunk tip by default). */
export async function createBranch(actor, projectId, { name, fromCommitHash }) {
  if (name === DEFAULT_BRANCH) throw badRequest(`'${DEFAULT_BRANCH}' is the trunk and already exists`);
  const trunk = await ensureTrunk(prisma, projectId);

  let fork;
  if (fromCommitHash) {
    fork = await prisma.commit.findFirst({ where: { projectId, hash: fromCommitHash }, select: { id: true, branchId: true } });
    if (!fork) throw badRequest('That origin commit is not in this project');
  } else {
    fork = await branchTip(prisma, trunk.id);
  }

  // A duplicate name hits the unique (projectId, name) index → 409.
  const created = await prisma.branch.create({
    data: {
      projectId,
      name,
      createdById: actor.user.id,
      baseBranchId: fork?.branchId ?? trunk.id,
      forkPointId: fork?.id ?? null
    }
  });
  return publishBranch(created.id, 'branch:created');
}

/** Move the tasks linked to a branch's commits forward, where the actor may. */
async function moveLinkedTasks(actor, branchId, status, tx = prisma) {
  const linked = await tx.commit.findMany({
    where: { branchId, taskId: { not: null } },
    distinct: ['taskId'],
    select: { task: { select: { id: true, assigneeId: true } } }
  });
  const moved = [];
  for (const { task } of linked) {
    if (!canProgress(actor, task)) continue;
    const advanced = await advanceTask(tx, task.id, status);
    if (advanced) moved.push(advanced);
  }
  return moved;
}

/** One conflicting file of a pending merge (null when that path is not in conflict). */
export async function conflictFor(branchId, path) {
  const branch = await loadMergeable(branchId);
  const trunk = await ensureTrunk(prisma, branch.projectId);
  const { conflicts } = await planMerge(branch, trunk);
  return { branch, trunk, conflict: conflicts.find((c) => c.path === path) ?? null };
}

async function loadMergeable(branchId) {
  const branch = await prisma.branch.findUnique({
    where: { id: branchId },
    include: { forkPoint: { select: { createdAt: true } } }
  });
  if (branch.isProtected) throw badRequest('The trunk cannot be merged into itself');
  if (branch.status === 'MERGED') throw conflict('This branch has already been merged');
  if (branch.status === 'ARCHIVED') throw badRequest('This branch is archived');
  if (!(await branchTip(prisma, branch.id))) throw badRequest('This branch has no commits to merge yet');
  return branch;
}

/** A developer asks the project's admins to review and merge their branch. */
export async function requestMerge(actor, branchId) {
  const branch = await loadMergeable(branchId);
  const { count } = await prisma.branch.updateMany({
    where: { id: branch.id, status: 'ACTIVE' },
    data: { status: 'MERGE_REQUESTED' }
  });
  if (!count) throw conflict('A merge has already been requested for this branch');

  const moved = await moveLinkedTasks(actor, branch.id, 'REVIEW');

  await notify(
    await projectAdmins(branch.projectId),
    {
      type: 'MERGE_REQUESTED',
      title: `Merge requested: ${branch.name}`,
      body: `${actor.user.name} asked to merge '${branch.name}' into ${DEFAULT_BRANCH}.`,
      entityId: branch.id,
      projectId: branch.projectId
    },
    actor.user.id
  );

  publishAdvanced(branch.projectId, moved);
  return publishBranch(branch.id, 'branch:updated');
}

/**
 * What merging this branch into the trunk would do.
 *
 * changes:   the latest version of every file the branch changed
 * conflicts: files the trunk ALSO changed after the branch diverged, where the
 *            two versions differ — these need a human decision
 *
 * shortcut: a branch forked from another feature branch merges only its own
 * commits' files, not its parent's; merge the parent first when that matters.
 */
export async function planMerge(branch, trunk) {
  const branchFiles = await prisma.commitFile.findMany({
    where: { commit: { branchId: branch.id } },
    orderBy: { commit: { createdAt: 'asc' } },
    select: { path: true, action: true, size: true, content: true }
  });
  const changes = new Map();
  // Commits from before Phase 5 kept no contents; those already reached the
  // shared files when they were made, so there is nothing to carry over.
  for (const file of branchFiles) if (file.content !== null) changes.set(file.path, file);

  // Where this line of work left the trunk (walking up through parent branches).
  let from = branch;
  while (from && from.baseBranchId && from.baseBranchId !== trunk.id) {
    from = await prisma.branch.findUnique({
      where: { id: from.baseBranchId },
      include: { forkPoint: { select: { createdAt: true } } }
    });
  }
  const since = from?.forkPoint?.createdAt ?? new Date(0);

  const trunkTouched = await prisma.commitFile.findMany({
    where: { path: { in: [...changes.keys()] }, commit: { branchId: trunk.id, createdAt: { gt: since } } },
    distinct: ['path'],
    select: { path: true }
  });
  const current = new Map(
    (await repoFiles.findExisting(branch.projectId, trunkTouched.map((f) => f.path))).map((f) => [f.path, f.content])
  );
  const conflicts = trunkTouched
    .map(({ path }) => ({ path, mainContent: current.get(path) ?? null, branchContent: changes.get(path).content }))
    .filter((c) => c.mainContent !== c.branchContent);

  return { changes, conflicts };
}

/**
 * Merge a branch into the trunk (Owners/Admins).
 *
 * @param {Record<string, 'branch'|'main'|{ content: string }>} resolutions for each
 *   conflicting path: which side wins, or a reviewed combined version (e.g. an
 *   AI proposal a human accepted or edited). Any conflict without a decision
 *   stops the merge with a 409 listing both versions; nothing is written until
 *   every one is decided. Combined JS/JSON versions must parse.
 */
export async function merge(actor, branchId, { resolutions = {} } = {}) {
  const branch = await loadMergeable(branchId);
  const trunk = await ensureTrunk(prisma, branch.projectId);
  const { changes, conflicts } = await planMerge(branch, trunk);

  const decided = (r) => r === 'branch' || r === 'main' || typeof r?.content === 'string';
  const unresolved = conflicts.filter((c) => !decided(resolutions[c.path]));
  if (unresolved.length) {
    throw conflict(
      `${unresolved.length} file(s) changed on both '${branch.name}' and ${trunk.name}. Choose which version to keep.`,
      { conflicts: unresolved }
    );
  }
  const keepMain = new Set(conflicts.filter((c) => resolutions[c.path] === 'main').map((c) => c.path));
  const combined = new Map();
  for (const c of conflicts) {
    const content = resolutions[c.path]?.content;
    if (typeof content !== 'string') continue;
    const syntax = checkSyntax(c.path, content);
    if (!syntax.ok) throw badRequest(`The combined version of ${c.path} does not parse: ${syntax.error}`);
    combined.set(c.path, { path: c.path, action: 'UPDATED', size: Buffer.byteLength(content), content });
  }
  const applied = [...changes.values()].filter((f) => !keepMain.has(f.path)).map((f) => combined.get(f.path) ?? f);

  const result = await prisma.$transaction(
    async (tx) => {
      // Claim the branch first: a second, concurrent merge finds nothing to claim.
      const { count } = await tx.branch.updateMany({
        where: { id: branch.id, status: { in: ['ACTIVE', 'MERGE_REQUESTED'] } },
        data: { status: 'MERGED', mergedAt: new Date() }
      });
      if (!count) throw conflict('This branch has already been merged');

      const tip = await branchTip(tx, branch.id);
      const parent = await branchTip(tx, trunk.id);
      const detailedFiles = applied.map((f) => ({ path: f.path, name: basename(f.path), action: f.action, size: f.size }));
      const message = `Merge branch '${branch.name}' into ${trunk.name}`;
      const createdAt = new Date();
      const hash = await generateCommitHash(
        {
          projectId: branch.projectId,
          branchName: trunk.name,
          parentHash: parent?.hash ?? null,
          mergeParentHash: tip.hash,
          message,
          authorId: actor.user.id,
          timestamp: createdAt,
          files: detailedFiles
        },
        async (candidate) => Boolean(await tx.commit.findUnique({ where: { hash: candidate }, select: { id: true } }))
      );

      const commit = await tx.commit.create({
        data: {
          hash,
          message,
          branchId: trunk.id,
          parentId: parent?.id ?? null,
          mergeParentId: tip.id,
          projectId: branch.projectId,
          authorId: actor.user.id,
          createdAt,
          filesChanged: detailedFiles.length || 1,
          diffSummary: JSON.stringify({
            filesCount: detailedFiles.length,
            fileList: detailedFiles.map((f) => f.path),
            detailedFiles,
            branch: trunk.name,
            mergedFrom: branch.name,
            timestamp: createdAt.toISOString()
          })
        },
        include: { author: publicUser, ...commitRelations }
      });

      if (applied.length) {
        await tx.commitFile.createMany({
          data: applied.map((f) => ({ commitId: commit.id, path: f.path, action: f.action, size: f.size, content: f.content }))
        });
        await repoFiles.saveMany(
          branch.projectId,
          applied.map((f) => ({ path: f.path, content: f.content, lastCommitHash: hash })),
          tx
        );
      }

      const moved = await moveLinkedTasks(actor, branch.id, 'DONE', tx);
      await tx.pullRequest.updateMany({
        where: { projectId: branch.projectId, sourceBranch: branch.name, targetBranch: trunk.name, status: 'OPEN' },
        data: { status: 'MERGED', mergedById: actor.user.id, mergedAt: createdAt, mergeCommitHash: hash }
      });
      return { commit, moved };
    },
    { timeout: 20000 }
  );

  const commit = serializeCommit(result.commit);
  realtime().toProject(branch.projectId, 'commit:created', commit);
  if (applied.length) {
    realtime().toProject(branch.projectId, 'repo:imported', { count: applied.length, commitHash: commit.hash });
  }
  publishAdvanced(branch.projectId, result.moved, { linkedCommit: commit });
  const updatedBranch = await publishBranch(branch.id, 'branch:updated');
  await logAndPublishSync({
    projectId: branch.projectId,
    userId: actor.user.id,
    action: 'PUSH',
    source: 'WEB',
    branch: trunk.name,
    commitHash: commit.hash,
    commitMessage: commit.message,
    filesChanged: applied.length
  });

  return {
    commit,
    branch: updatedBranch,
    filesApplied: applied.length,
    keptMainVersion: [...keepMain],
    combinedVersion: [...combined.keys()],
    tasksCompleted: result.moved.map((t) => t.key)
  };
}
