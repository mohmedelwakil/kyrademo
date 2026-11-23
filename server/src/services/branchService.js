/**
 * Kyra — branch resolution and DAG invariants.
 *
 * Rules enforced here:
 *  - every project has exactly one protected trunk ("main");
 *  - a branch belongs to exactly one project, and names are unique within it;
 *  - a child branch records the commit it was cut from, so history is a DAG
 *    rather than a set of parallel lists;
 *  - committed history is append-only — nothing here rewrites an existing commit.
 */
import { DEFAULT_BRANCH } from '../lib/domain.js';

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
