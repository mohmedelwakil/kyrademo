/**
 * Kyra — commit authoring.
 *
 * Invariants kept here:
 *  - history is append-only: a commit attaches to its branch tip and nothing
 *    already written is modified;
 *  - the hash is derived from the commit's content (see lib/commitHash.js);
 *  - a commit can only link a task in its own project;
 *  - the protected trunk only takes commits from Owners/Admins; everyone else
 *    works on a feature branch and requests a merge;
 *  - a feature branch's files stay on that branch: only trunk commits (and
 *    merges into the trunk) change the project's shared files;
 *  - a linked task moves forward only when the author may progress it — to
 *    IN_PROGRESS for branch work, to DONE once it lands on the trunk.
 */
import prisma from '../prisma.js';
import * as commits from '../repositories/commitRepository.js';
import * as repoFiles from '../repositories/repoFileRepository.js';
import { can } from '../lib/roles.js';
import { badRequest, forbidden } from '../lib/http.js';
import { sanitizeRepoPath, basename } from '../lib/paths.js';
import { generateCommitHash } from '../lib/commitHash.js';
import { serializeCommit, serializeCommits, serializeBranch } from '../lib/serialize.js';
import { resolveBranch, commitParent } from './branchService.js';
import { realtime } from '../realtime/bus.js';
import { canProgress, advanceTask, publishAdvanced } from './taskService.js';
import { logAndPublishSync } from './syncActivityService.js';

const TASK_KEY_IN_MESSAGE = /#([A-Za-z0-9]+-\d+)/;

export async function list(projectId, filters) {
  return serializeCommits(await commits.list({ ...filters, projectId }));
}

export async function detail(commitId) {
  return serializeCommit(await commits.findDetail(commitId));
}

export async function listBranches(projectId) {
  return (await commits.listBranches(projectId)).map(serializeBranch);
}

/** Resolve the task this commit closes, explicitly or from a #KEY in the message. */
async function resolveLinkedTask(projectId, taskId, message) {
  if (taskId) {
    const task = await prisma.task.findFirst({
      where: { id: taskId, projectId },
      select: { id: true, key: true, assigneeId: true }
    });
    if (!task) throw badRequest('Linked task does not belong to this project');
    return task;
  }
  const match = message.match(TASK_KEY_IN_MESSAGE);
  if (!match) return null;
  return prisma.task.findFirst({
    where: { key: match[1].toUpperCase(), projectId },
    select: { id: true, key: true, assigneeId: true }
  });
}

/** Normalize paths up front so bad input fails before anything is written. */
function normalizeFiles(files) {
  return files
    .filter((f) => f.path || f.name)
    .map((f) => {
      const path = sanitizeRepoPath(f.path || f.name);
      return { ...f, path, name: f.name || basename(path) };
    });
}

export async function create(actor, projectId, input, { source, allowContributorTrunk = false } = {}) {
  const { message, branch: branchName, files, autoResolveTask } = input;

  const task = await resolveLinkedTask(projectId, input.taskId, message);
  const normalized = normalizeFiles(files);
  const mayResolve =
    Boolean(task) && autoResolveTask && canProgress(actor, task);

  const result = await prisma.$transaction(
    async (tx) => {
      const { branch, created: branchCreated } = await resolveBranch(tx, projectId, branchName, actor.user.id);
      if (branch.isProtected && !allowContributorTrunk && !can(actor.membership.role, 'branch:merge-main')) {
        throw forbidden(
          `Only a Project Owner or Admin can commit to '${branch.name}'. Commit to a feature branch and request a merge.`
        );
      }
      if (!branch.isProtected && !['ACTIVE', 'MERGE_REQUESTED'].includes(branch.status)) {
        throw badRequest(`Branch '${branch.name}' is ${branch.status.toLowerCase()}; create a new branch for further work.`);
      }
      const parent = await commitParent(tx, branch);

      // Read once: used both to label each change CREATED/UPDATED (which feeds
      // the hash) and to write the files, so there is no second lookup.
      const paths = normalized.map((f) => f.path);
      const existing = await repoFiles.findExisting(projectId, paths, tx);
      const known = new Set(existing.map((f) => f.path));
      if (!branch.isProtected && paths.length) {
        // On a branch, a file the branch itself already created counts as existing.
        const onBranch = await tx.commitFile.findMany({
          where: { path: { in: paths }, commit: { branchId: branch.id } },
          select: { path: true }
        });
        onBranch.forEach((f) => known.add(f.path));
      }

      const detailedFiles = normalized.map((file) => {
        const size = file.content ? Buffer.byteLength(file.content, 'utf8') : file.size || 0;
        const requested = (file.action || '').toUpperCase();
        const action = ['CREATED', 'UPDATED', 'MODIFIED'].includes(requested)
          ? requested
          : known.has(file.path)
            ? 'UPDATED'
            : 'CREATED';
        return { path: file.path, name: file.name, action, size };
      });

      // Fixed before hashing: the timestamp is part of the commit's identity.
      const createdAt = new Date();
      const hash = await generateCommitHash(
        {
          projectId,
          branchName: branch.name,
          parentHash: parent?.hash ?? null,
          message,
          authorId: actor.user.id,
          timestamp: createdAt,
          files: detailedFiles
        },
        async (candidate) => Boolean(await commits.hashExists(candidate, tx))
      );

      const commit = await commits.create(
        {
          hash,
          message,
          branchId: branch.id,
          parentId: parent?.id ?? null,
          projectId,
          authorId: actor.user.id,
          taskId: task?.id ?? null,
          createdAt,
          filesChanged: detailedFiles.length || 1,
          diffSummary: JSON.stringify({
            filesCount: detailedFiles.length || 1,
            fileList: detailedFiles.map((f) => f.path),
            detailedFiles,
            branch: branch.name,
            timestamp: createdAt.toISOString()
          })
        },
        tx
      );

      if (normalized.length) {
        await tx.commitFile.createMany({
          data: normalized.map((file, i) => ({
            commitId: commit.id,
            path: file.path,
            action: detailedFiles[i].action,
            size: detailedFiles[i].size,
            content: file.content ?? null
          }))
        });
      }

      // Isolation: only the trunk's commits change the shared working tree.
      if (branch.isProtected) {
        await repoFiles.saveMany(
          projectId,
          normalized.map((f) => ({ ...f, lastCommitHash: hash })),
          tx,
          existing
        );
      }

      let updatedTask = null;
      if (mayResolve) {
        updatedTask = await advanceTask(tx, task.id, branch.isProtected ? 'DONE' : 'IN_PROGRESS');
      }
      if (updatedTask?.status === 'DONE') {
        await tx.taskComment.create({
          data: {
            taskId: task.id,
            userId: actor.user.id,
            content: `🚀 **Auto-Resolved via Commit \`${hash}\`**:\n> ${message}\n\n*Code deliverables committed & task moved to Done.*`
          }
        });
      }

      return { commit, updatedTask, branch, branchCreated };
    },
    { timeout: 20000 }
  );

  const commit = serializeCommit(result.commit);
  realtime().toProject(projectId, 'commit:created', commit);
  if (result.branchCreated) {
    realtime().toProject(projectId, 'branch:created', serializeBranch(result.branch));
  }
  if (result.branch.isProtected && normalized.length) {
    realtime().toProject(projectId, 'repo:imported', { count: normalized.length, commitHash: commit.hash });
  }
  if (result.updatedTask) publishAdvanced(projectId, [result.updatedTask], { linkedCommit: commit });

  await logAndPublishSync({
    projectId,
    userId: actor.user.id,
    action: 'PUSH',
    source,
    branch: result.branch.name,
    commitHash: commit.hash,
    commitMessage: message,
    filesChanged: commit.filesChanged || normalized.length || 1
  });

  return {
    commit,
    taskResolved: Boolean(result.updatedTask),
    updatedTask: result.updatedTask,
    ...(task && autoResolveTask && !mayResolve
      ? { taskResolveSkipped: 'Only the task assignee or a project admin can auto-resolve this task' }
      : {})
  };
}