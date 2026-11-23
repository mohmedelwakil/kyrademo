/**
 * Kyra — API serializers.
 *
 * Phase 2 turned Commit.branch (text) into a Branch relation and added a parent
 * link. These serializers keep the wire format unchanged — clients still receive
 * `branch` as a name string — so the Control Tree and commit history keep working
 * while the database holds a single source of truth.
 */

/** Prisma selection that gives serializeCommit everything it needs. */
export const commitRelations = {
  branch: { select: { id: true, name: true, isProtected: true } },
  parent: { select: { hash: true } },
  mergeParent: { select: { hash: true } }
};

/**
 * @template {Record<string, any> | null} T
 * @param {T} commit
 * @returns {T}
 */
export function serializeCommit(commit) {
  if (!commit || typeof commit !== 'object') return commit;
  const out = { ...commit };

  if (out.branch && typeof out.branch === 'object') {
    out.branchId = out.branch.id ?? out.branchId;
    out.branchProtected = out.branch.isProtected ?? undefined;
    out.branch = out.branch.name;
  }
  if ('parent' in out) {
    out.parentHash = out.parent?.hash ?? null;
    delete out.parent;
  }
  if ('mergeParent' in out) {
    out.mergeParentHash = out.mergeParent?.hash ?? null;
    delete out.mergeParent;
  }
  return out;
}

export const serializeCommits = (commits) => commits.map(serializeCommit);

/** Branch row → the shape the Control Tree consumes. */
export function serializeBranch(branch) {
  if (!branch) return branch;
  return {
    id: branch.id,
    projectId: branch.projectId,
    name: branch.name,
    isProtected: branch.isProtected,
    status: branch.status,
    baseBranch: branch.baseBranch?.name ?? null,
    baseBranchId: branch.baseBranchId ?? null,
    fromCommitHash: branch.forkPoint?.hash ?? null,
    fromCommitId: branch.forkPointId ?? null,
    createdBy: branch.createdBy ?? null,
    commitCount: branch._count?.commits,
    mergedAt: branch.mergedAt ?? null,
    createdAt: branch.createdAt
  };
}

/** Task row → API shape (its nested commits carry the Branch relation). */
export function serializeTask(task) {
  if (!task) return task;
  return Array.isArray(task.commits) ? { ...task, commits: serializeCommits(task.commits) } : task;
}

export const serializeTasks = (tasks) => tasks.map(serializeTask);
