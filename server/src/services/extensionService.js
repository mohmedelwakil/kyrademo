/**
 * Kyra — VS Code extension sessions.
 *
 * Pairing model: the extension sends the project's connection code AND the
 * developer's normal Kyra JWT. The code picks the project; the JWT says who is
 * connecting, and project middleware checks they are an active member with
 * `extension:connect`. A leaked code alone therefore opens nothing, and an
 * unknown code and a project you are not in both answer 404.
 *
 * One IDE session per project is tracked (Project.connectedUserId); the latest
 * connect takes over. Status changes are broadcast to the project room as
 * `project:extension_status` so the web UI updates live.
 */
import prisma from '../prisma.js';
import * as commitRepo from '../repositories/commitRepository.js';
import { taskInclude } from '../repositories/taskRepository.js';
import { publicUser } from '../lib/selects.js';
import { serializeBranch, serializeTasks } from '../lib/serialize.js';
import { can } from '../lib/roles.js';
import { conflict, forbidden, notFound } from '../lib/http.js';
import { withUniqueCode } from '../lib/connectionCode.js';
import { realtime } from '../realtime/bus.js';
import * as repositoryService from './repositoryService.js';
import { logAndPublishSync } from './syncActivityService.js';

export const EXTENSION_STATUS = Object.freeze({ CONNECTED: 'CONNECTED', DISCONNECTED: 'DISCONNECTED' });

const stateSelect = {
  id: true,
  connectionCode: true,
  extensionStatus: true,
  lastSyncedAt: true,
  connectedUser: publicUser
};

/** The extension fields as the web UI and the extension both read them. */
function toState(project) {
  return {
    projectId: project.id,
    connectionCode: project.connectionCode,
    extensionStatus: project.extensionStatus,
    lastSyncedAt: project.lastSyncedAt,
    connectedUser: project.connectedUser ?? null
  };
}

function broadcast(state) {
  realtime().toProject(state.projectId, 'project:extension_status', state);
  return state;
}

async function loadState(projectId) {
  const project = await prisma.project.findUnique({ where: { id: projectId }, select: stateSelect });
  if (!project) throw notFound('Project not found');
  return project;
}

/**
 * Link the caller's IDE to the project and hand the extension what it needs to
 * start syncing: the project, its branches and its open tasks.
 */
export async function connect(actor, projectId) {
  const now = new Date();
  const updated = await prisma.project.update({
    where: { id: projectId },
    data: { extensionStatus: EXTENSION_STATUS.CONNECTED, lastSyncedAt: now, connectedUserId: actor.user.id },
    select: { ...stateSelect, key: true, title: true, description: true, repoName: true }
  });

  const [branches, tasks] = await Promise.all([
    commitRepo.listBranches(projectId),
    prisma.task.findMany({
      where: { projectId, status: { not: 'DONE' } },
      orderBy: [{ order: 'asc' }, { createdAt: 'desc' }],
      include: taskInclude
    })
  ]);

  const state = broadcast(toState(updated));
  await logAndPublishSync({
    projectId,
    userId: actor.user.id,
    action: 'SYNC',
    source: 'VS_CODE',
    branch: 'main',
    commitMessage: 'Connected VS Code extension workspace',
    filesChanged: 0
  });
  return {
    project: {
      id: updated.id,
      key: updated.key,
      name: updated.title,
      description: updated.description,
      repoName: updated.repoName
    },
    extension: state,
    role: actor.membership.role,
    branches: branches.map(serializeBranch),
    tasks: serializeTasks(tasks),
    // No separate session token: the extension keeps sending the same Bearer
    // JWT it connected with, so revoking the user or their membership also
    // ends the IDE's access.
    heartbeatIntervalSeconds: 60
  };
}

/** Keep-alive from the linked IDE. Only the developer holding the session may send it. */
export async function heartbeat(actor, projectId) {
  const current = await loadState(projectId);
  if (current.connectedUser?.id !== actor.user.id) {
    throw conflict('This project is not linked to your IDE session. Connect again.');
  }
  const updated = await prisma.project.update({
    where: { id: projectId },
    data: { lastSyncedAt: new Date(), extensionStatus: EXTENSION_STATUS.CONNECTED },
    select: stateSelect
  });
  // Heartbeats are not broadcast: they would advance the room's event sequence
  // every minute for nothing the UI shows.
  return toState(updated);
}

/** End the IDE session: the linked developer, or an Owner/Admin, may do this. */
export async function disconnect(actor, projectId) {
  const current = await loadState(projectId);
  const isHolder = current.connectedUser?.id === actor.user.id;
  if (current.connectedUser && !isHolder && !can(actor.membership.role, 'extension:manage')) {
    throw forbidden('Only the developer whose IDE is linked, or a project Owner, can disconnect it');
  }
  if (current.extensionStatus === EXTENSION_STATUS.DISCONNECTED && !current.connectedUser) {
    return toState(current); // already disconnected: idempotent, nothing to broadcast
  }
  const updated = await prisma.project.update({
    where: { id: projectId },
    data: { extensionStatus: EXTENSION_STATUS.DISCONNECTED, connectedUserId: null },
    select: stateSelect
  });
  return broadcast(toState(updated));
}

/** Issue a new code. The old one stops working at once and any linked IDE is dropped. */
export async function regenerateCode(projectId) {
  const updated = await withUniqueCode((connectionCode) =>
    prisma.project.update({
      where: { id: projectId },
      data: { connectionCode, extensionStatus: EXTENSION_STATUS.DISCONNECTED, connectedUserId: null },
      select: stateSelect
    })
  );
  return broadcast(toState(updated));
}

/** Pull latest files + README from the repository into VS Code. */
export async function pull(actor, projectId, { branch } = {}) {
  const result = await repositoryService.pull(actor, projectId, { branch }, { source: 'VS_CODE' });
  const state = await loadState(projectId);
  broadcast(toState(state));
  return { ...result, extension: toState(state) };
}

/** Push committed file changes from VS Code into the repository, updating README and activity log. */
export async function push(actor, projectId, { branch, message, files } = {}) {
  const result = await repositoryService.push(actor, projectId, { branch, message, files }, { source: 'VS_CODE' });
  const updated = await prisma.project.update({
    where: { id: projectId },
    data: { lastSyncedAt: new Date(), extensionStatus: EXTENSION_STATUS.CONNECTED, connectedUserId: actor.user.id },
    select: stateSelect
  });
  const state = broadcast(toState(updated));
  return { ...result, extension: state };
}
