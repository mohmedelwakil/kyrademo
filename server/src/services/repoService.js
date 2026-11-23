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

export function list(projectId) {
  return repoFiles.listMeta(projectId);
}

export async function read(projectId, rawPath) {
  const file = await repoFiles.findByPath(projectId, sanitizeRepoPath(rawPath));
  if (!file) throw notFound('File not found');
  return file;
}

export async function save(projectId, { path, content, isDirectory }) {
  const clean = sanitizeRepoPath(path);
  const file = await repoFiles.save(projectId, { path: clean, content, isDirectory });
  realtime().toProject(projectId, 'repo:file_saved', {
    id: file.id,
    path: file.path,
    name: file.name,
    size: file.size,
    updatedAt: file.updatedAt
  });
  return file;
}

export async function remove(projectId, rawPath) {
  const path = sanitizeRepoPath(rawPath);
  const file = await repoFiles.findByPath(projectId, path);
  if (!file) throw notFound('File not found');
  await repoFiles.removeByPath(projectId, path);
  realtime().toProject(projectId, 'repo:file_deleted', { path });
  return { success: true, message: 'File deleted' };
}

export async function upload(projectId, uploadedFiles, folderPath) {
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
  return { message: `Successfully uploaded ${prepared.length} file(s)`, count: prepared.length };
}

/**
 * Batch-import a connected local workspace.
 * `replace` wipes the project's files first, which is an Owner/Admin action.
 */
export async function importWorkspace(actor, projectId, { files, replace }) {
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
  return { count: prepared.length, ...stats };
}
