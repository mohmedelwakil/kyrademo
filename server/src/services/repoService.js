/**
 * Kyra — workspace file ingestion and editing.
 *
 * Every path is normalized to a repo-relative POSIX path before it reaches the
 * database, and a path that tries to climb out of the project is rejected.
 */
import prisma from '../prisma.js';
import * as repoFiles from '../repositories/repoFileRepository.js';
import { can } from '../lib/roles.js';
import { badRequest, forbidden, notFound } from '../lib/http.js';
import { sanitizeRepoPath, basename } from '../lib/paths.js';
import { realtime } from '../realtime/bus.js';
import { logAndPublishSync } from './syncActivityService.js';

export function list(projectId) {
  return repoFiles.listMeta(projectId);
}

export async function read(projectId, rawPath) {
  const file = await repoFiles.findByPath(projectId, sanitizeRepoPath(rawPath));
  if (!file) throw notFound('File not found');
  return file;
}

export async function save(projectId, { path, content, isDirectory }, { actor, source } = {}) {
  const clean = sanitizeRepoPath(path);
  const file = await repoFiles.save(projectId, { path: clean, content, isDirectory });
  realtime().toProject(projectId, 'repo:file_saved', {
    id: file.id,
    path: file.path,
    name: file.name,
    isDirectory: file.isDirectory,
    size: file.size,
    updatedAt: file.updatedAt
  });
  if (actor?.user?.id && !isDirectory) {
    await logAndPublishSync({
      projectId,
      userId: actor.user.id,
      action: 'PUSH',
      source,
      branch: 'main',
      commitMessage: `Saved ${clean}`,
      filesChanged: 1
    });
  }
  return file;
}

export async function remove(projectId, rawPath, { actor, source } = {}) {
  const path = sanitizeRepoPath(rawPath);
  const file = await repoFiles.findByPath(projectId, path);
  if (!file) throw notFound('File not found');
  await repoFiles.removeByPath(projectId, path);
  realtime().toProject(projectId, 'repo:file_deleted', { path });
  if (actor?.user?.id) {
    await logAndPublishSync({
      projectId,
      userId: actor.user.id,
      action: 'PUSH',
      source,
      branch: 'main',
      commitMessage: `Deleted ${path}`,
      filesChanged: 1
    });
  }
  return { success: true, message: 'File deleted' };
}

export async function upload(projectId, uploadedFiles, folderPath, { actor, source } = {}) {
  if (uploadedFiles.length === 0) throw badRequest('No files uploaded');
  const folder = folderPath?.trim() ? sanitizeRepoPath(folderPath) : '';

  const prepared = uploadedFiles.map((file) => ({
    path: sanitizeRepoPath(folder ? `${folder}/${file.originalname}` : file.originalname),
    content: file.buffer.toString('utf8'),
    size: file.size,
    isDirectory: false
  }));

  await prisma.$transaction((tx) => repoFiles.saveMany(projectId, prepared, tx), { timeout: 30000 });
  realtime().toProject(projectId, 'repo:imported', { count: prepared.length });
  if (actor?.user?.id) {
    await logAndPublishSync({
      projectId,
      userId: actor.user.id,
      action: 'PUSH',
      source,
      branch: 'main',
      commitMessage: `Uploaded ${prepared.length} file(s)`,
      filesChanged: prepared.length
    });
  }
  return { message: `Successfully uploaded ${prepared.length} file(s)`, count: prepared.length };
}

/**
 * Batch-import a connected local workspace.
 * `replace` wipes the project's files first, which is an Owner/Admin action.
 */
export async function importWorkspace(actor, projectId, { files, replace }, { source } = {}) {
  if (replace && !can(actor.membership.role, 'repo:replace')) {
    throw forbidden('Only a Project Owner or Admin can replace the whole repository');
  }

  // Validate every path before writing anything, so a bad entry cannot leave
  // the import half-applied.
  const prepared = files.map((entry) => {
    const path = sanitizeRepoPath(entry.path);
    return {
      path,
      name: entry.name || basename(path),
      content: typeof entry.content === 'string' ? entry.content : '',
      size: entry.size,
      isDirectory: Boolean(entry.isDirectory)
    };
  });

  const stats = await prisma.$transaction(
    async (tx) => {
      if (replace) await repoFiles.removeAll(projectId, tx);
      return repoFiles.saveMany(projectId, prepared, tx);
    },
    { timeout: 30000 }
  );

  realtime().toProject(projectId, 'repo:imported', { count: prepared.length, ...stats });
  if (actor?.user?.id) {
    await logAndPublishSync({
      projectId,
      userId: actor.user.id,
      action: 'SYNC',
      source,
      branch: 'main',
      commitMessage: replace ? `Replaced repository (${prepared.length} files)` : `Synced ${prepared.length} workspace file(s)`,
      filesChanged: prepared.length
    });
  }
  return { count: prepared.length, ...stats };
}
