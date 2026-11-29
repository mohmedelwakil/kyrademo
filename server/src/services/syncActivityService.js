/**
 * Kyra — repository sync & push/pull activity tracking.
 *
 * Records every push, pull, workspace sync and IDE pairing event across both
 * the web workspace and the VS Code extension, and broadcasts `repo:sync_activity`
 * to the project room so open Repository Details views update in real time.
 */
import prisma from '../prisma.js';
import { publicUser } from '../lib/selects.js';
import { realtime } from '../realtime/bus.js';

/**
 * Inspect an Express request to determine whether it originated from the
 * VS Code extension, CLI, or Web UI.
 */
export function detectRequestSource(req) {
  const header = String(req?.headers?.['x-kyra-source'] || req?.headers?.['x-kyra-client'] || '').trim().toLowerCase();
  if (header === 'vscode' || header === 'vs_code' || header === 'extension') return 'VS_CODE';
  if (header === 'cli') return 'CLI';
  if (header === 'web') return 'WEB';
  const ua = String(req?.headers?.['user-agent'] || '').toLowerCase();
  if (ua.includes('vscode') || ua.includes('kyra-extension')) return 'VS_CODE';
  return null;
}

/**
 * Resolve the effective source string ("VS_CODE" | "WEB" | "CLI").
 * When no explicit source was supplied, checks whether the project's active IDE
 * session belongs to this actor so existing extension calls that omit custom
 * headers are still attributed accurately.
 */
export async function resolveSyncSource(projectId, userId, explicitSource, client = prisma) {
  if (explicitSource && ['VS_CODE', 'WEB', 'CLI'].includes(explicitSource)) {
    return explicitSource;
  }
  if (projectId && userId) {
    const proj = await client.project.findUnique({
      where: { id: projectId },
      select: { extensionStatus: true, connectedUserId: true }
    });
    if (proj?.extensionStatus === 'CONNECTED' && proj.connectedUserId === userId) {
      return 'VS_CODE';
    }
  }
  return 'WEB';
}

/**
 * Persist a SyncActivityLog entry (inside an existing transaction if provided).
 */
export async function recordSyncActivity(
  {
    projectId,
    userId = null,
    action = 'PUSH',
    source = 'WEB',
    branch = 'main',
    commitHash = null,
    commitMessage = null,
    filesChanged = 0,
    details = null
  },
  client = prisma
) {
  const now = new Date();
  const entry = await client.syncActivityLog.create({
    data: {
      projectId,
      userId,
      action,
      source,
      branch: branch || 'main',
      commitHash,
      commitMessage,
      filesChanged: Number.isFinite(filesChanged) ? filesChanged : 0,
      details
    },
    include: { user: publicUser }
  });

  await client.project.update({
    where: { id: projectId },
    data: {
      updatedAt: now,
      ...(source === 'VS_CODE' ? { lastSyncedAt: now } : {})
    }
  });

  return entry;
}

/**
 * Record a sync event and broadcast it to the project's Socket.io room.
 */
export async function logAndPublishSync(input) {
  const source = await resolveSyncSource(input.projectId, input.userId, input.source);
  const entry = await recordSyncActivity({ ...input, source });
  realtime().toProject(entry.projectId, 'repo:sync_activity', entry);
  return entry;
}

/**
 * Broadcast an already-persisted sync log entry (for callers that wrote inside a tx).
 */
export function publishSyncActivity(entry) {
  if (entry?.projectId) {
    realtime().toProject(entry.projectId, 'repo:sync_activity', entry);
  }
  return entry;
}
