/**
 * Kyra — commit authoring.
 *
 * Invariants kept here:
 *  - history is append-only: a commit attaches to its branch tip and nothing
 *    already written is modified;
 *  - the hash is derived from the commit's content (see lib/commitHash.js);
 *  - a commit can only link a task in its own project;
 *  - a linked task auto-resolves only when the author may progress it.
 */
import prisma from '../prisma.js';
import * as commits from '../repositories/commitRepository.js';
import * as repoFiles from '../repositories/repoFileRepository.js';
import { can } from '../lib/roles.js';
import { badRequest } from '../lib/http.js';
import { sanitizeRepoPath, basename } from '../lib/paths.js';
import { generateCommitHash } from '../lib/commitHash.js';
import { serializeCommit, serializeCommits, serializeBranch } from '../lib/serialize.js';
import { resolveBranch, commitParent } from './branchService.js';
import { realtime } from '../realtime/bus.js';
import { canProgress } from './taskService.js';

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

export async function create(actor, projectId, input) {
  const { message, branch: branchName, files, autoResolveTask } = input;

  const task = await resolveLinkedTask(projectId, input.taskId, message);
  const normalized = normalizeFiles(files);
  const mayResolve =
    Boolean(task) && autoResolveTask && canProgress(actor, task);

  const result = await prisma.$transaction(
    async (tx) => {
      const { branch, created: branchCreated } = await resolveBranch(tx, projectId, branchName, actor.user.id);
      const parent = await commitParent(tx, branch);

      // Read once: used both to label each change CREATED/UPDATED (which feeds
      // the hash) and to write the files, so there is no second lookup.
      const existing = await repoFiles.findExisting(projectId, normalized.map((f) => f.path), tx);
      const known = new Set(existing.map((f) => f.path));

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

      await repoFiles.saveMany(
        projectId,
        normalized.map((f) => ({ ...f, lastCommitHash: hash })),
        tx,
        existing
      );

      let updatedTask = null;
      if (mayResolve) {
        updatedTask = await tx.task.update({
          where: { id: task.id },
          data: { status: 'DONE' },
          include: { assignee: { select: { id: true, name: true, avatar: true, role: true } }, subtasks: true }
        });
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
  if (result.updatedTask) {
    realtime().toProject(projectId, 'task:status_changed', {
      taskId: result.updatedTask.id,
      status: 'DONE',
      task: result.updatedTask,
      linkedCommit: commit
    });
  }

  return {
    commit,
    taskResolved: Boolean(result.updatedTask),
    updatedTask: result.updatedTask,
    ...(task && autoResolveTask && !mayResolve
      ? { taskResolveSkipped: 'Only the task assignee or a project admin can auto-resolve this task' }
      : {})
  };
}

/** Exposed for the AI merge pipeline in a later phase. */
export const mayAutoResolve = (actor, task) => can(actor.membership.role, 'task:progress:any') || task?.assigneeId === actor.user.id;
