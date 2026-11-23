/**
 * Kyra — repository file persistence.
 *
 * Phase 2 added a unique index on (projectId, path), which lets these writes use
 * a real upsert instead of the previous "findFirst, then create or update" pair.
 * Ingesting a workspace is now roughly one query per file rather than two, and
 * concurrent imports can no longer race into duplicate rows.
 */
import prisma from '../prisma.js';

export const fileMetaSelect = {
  id: true,
  path: true,
  name: true,
  isDirectory: true,
  size: true,
  lastCommitHash: true,
  updatedAt: true
};

export function listMeta(projectId, client = prisma) {
  return client.repoFile.findMany({
    where: { projectId },
    orderBy: [{ isDirectory: 'desc' }, { path: 'asc' }],
    select: fileMetaSelect
  });
}

export function findByPath(projectId, path, client = prisma) {
  return client.repoFile.findUnique({ where: { projectId_path: { projectId, path } } });
}

export function removeByPath(projectId, path, client = prisma) {
  return client.repoFile.delete({ where: { projectId_path: { projectId, path } } });
}

export function removeAll(projectId, client = prisma) {
  return client.repoFile.deleteMany({ where: { projectId } });
}

/** The rows behind a set of paths, for callers that need them before writing. */
export function findExisting(projectId, paths, client = prisma) {
  if (paths.length === 0) return Promise.resolve([]);
  return client.repoFile.findMany({
    where: { projectId, path: { in: paths } },
    select: { id: true, path: true, content: true, size: true }
  });
}

/**
 * Insert or update one file by its path.
 * @param {{path: string, name?: string, content?: string, size?: number, isDirectory?: boolean, lastCommitHash?: string}} file
 */
export function save(projectId, file, client = prisma) {
  const content = file.content ?? '';
  const size = Number.isFinite(file.size) ? file.size : Buffer.byteLength(content, 'utf8');
  const name = file.name || file.path.split('/').pop();
  const common = {
    content,
    size,
    isDirectory: Boolean(file.isDirectory),
    ...(file.lastCommitHash ? { lastCommitHash: file.lastCommitHash } : {})
  };
  return client.repoFile.upsert({
    where: { projectId_path: { projectId, path: file.path } },
    update: { ...common, updatedAt: new Date() },
    create: { projectId, path: file.path, name, ...common }
  });
}

/**
 * Write many files, preserving existing content when a file carries none
 * (a commit may list a path without resending its body).
 *
 * Reads the affected rows in ONE query, then creates the new ones in one
 * `createMany` and updates only those whose content actually differs — so an
 * unchanged re-import costs a single read instead of two writes per file.
 *
 * @returns {Promise<{created: number, updated: number, unchanged: number}>}
 */
export async function saveMany(projectId, files, client = prisma, prefetched = null) {
  if (files.length === 0) return { created: 0, updated: 0, unchanged: 0 };

  // Callers that already looked these rows up (the commit path needs to know
  // created-vs-updated before hashing) can pass them in to avoid a second read.
  const existing =
    prefetched ??
    (await client.repoFile.findMany({
      where: { projectId, path: files.map((f) => f.path).length ? { in: files.map((f) => f.path) } : undefined },
      select: { id: true, path: true, content: true, size: true }
    }));
  const byPath = new Map(existing.map((f) => [f.path, f]));

  const toCreate = [];
  const toUpdate = [];
  let unchanged = 0;

  for (const file of files) {
    const prior = byPath.get(file.path);
    const content = file.content !== undefined ? file.content : (prior?.content ?? '');
    const size = Number.isFinite(file.size) ? file.size : Buffer.byteLength(content, 'utf8');
    const row = {
      projectId,
      path: file.path,
      name: file.name || file.path.split('/').pop(),
      isDirectory: Boolean(file.isDirectory),
      content,
      size,
      ...(file.lastCommitHash ? { lastCommitHash: file.lastCommitHash } : {})
    };

    if (!prior) {
      toCreate.push(row);
    } else if (prior.content === content && prior.size === size && !file.lastCommitHash) {
      unchanged += 1;
    } else {
      toUpdate.push({ id: prior.id, data: { ...row, updatedAt: new Date() } });
    }
  }

  if (toCreate.length) await client.repoFile.createMany({ data: toCreate });
  for (const { id, data } of toUpdate) {
    const { projectId: _p, path: _path, ...rest } = data;
    await client.repoFile.update({ where: { id }, data: rest });
  }

  return { created: toCreate.length, updated: toUpdate.length, unchanged };
}
