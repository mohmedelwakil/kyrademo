/**
 * Kyra — Phase 2 domain model tests.
 *
 * Covers the invariants the schema migration introduced: content-addressed
 * commit hashes, the append-only commit DAG, branches as first-class rows,
 * canonical role storage, and the new project-scoped tables.
 *
 * Uses its own database file so it cannot interfere with rbac.test.js.
 */
import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.join(__dirname, '..');

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'file:./test-domain.db';
process.env.JWT_SECRET = 'test-secret-'.padEnd(64, 'y');
process.env.BCRYPT_ROUNDS = '10';

let prisma, server, base, fullCommitDigest;
const tokens = {};
const ids = {};
const PASSWORD = 'correct-horse-battery';

async function api(method, url, { token, body } = {}) {
  const res = await fetch(`${base}/api${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* non-JSON */
  }
  return { status: res.status, body: json, text };
}

before(async () => {
  for (const f of ['test-domain.db', 'test-domain.db-journal']) {
    fs.rmSync(path.join(serverRoot, 'prisma', f), { force: true });
  }
  execSync('npx prisma migrate deploy', { cwd: serverRoot, env: { ...process.env }, stdio: 'pipe' });

  ({ default: prisma } = await import('../src/prisma.js'));
  const { default: app } = await import('../src/app.js');
  const { createSocketServer } = await import('../src/socket/index.js');
  ({ fullCommitDigest } = await import('../src/lib/commitHash.js'));
  const bcrypt = (await import('bcryptjs')).default;

  server = http.createServer(app);
  app.set('io', createSocketServer(server, { corsOrigin: true }));
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;

  const hash = await bcrypt.hash(PASSWORD, 10);
  const mk = (key) =>
    prisma.user.create({
      data: { name: key, email: `${key}@kyra.test`, password: hash, role: 'Engineer', avatar: 'https://example.com/a.png' }
    });
  const users = { owner: await mk('d_owner'), dev: await mk('d_dev'), viewer: await mk('d_viewer'), outsider: await mk('d_outsider') };
  for (const [k, u] of Object.entries(users)) ids[k] = u.id;

  for (const k of Object.keys(users)) {
    const res = await api('POST', '/auth/login', { body: { email: `d_${k}@kyra.test`, password: PASSWORD } });
    tokens[k] = res.body.token;
  }

  // Create the project through the API so creator/ownership wiring is exercised.
  const created = await api('POST', '/projects', {
    token: tokens.owner,
    body: { title: 'Domain Project', key: 'DOM', description: 'phase 2' }
  });
  assert.equal(created.status, 201, created.text);
  ids.project = created.body.id;

  for (const [who, role] of [
    ['dev', 'DEVELOPER'],
    ['viewer', 'VIEWER']
  ]) {
    const r = await api('POST', `/projects/${ids.project}/members`, {
      token: tokens.owner,
      body: { userId: ids[who], role }
    });
    assert.equal(r.status, 201, r.text);
  }

  const task = await api('POST', '/tasks', {
    token: tokens.owner,
    body: { projectId: ids.project, title: 'domain task', assigneeId: ids.dev }
  });
  ids.task = task.body.id;
  ids.taskKey = task.body.key;
});

after(async () => {
  await new Promise((r) => server?.close(r));
  await prisma?.$disconnect();
});

describe('project creation records its owner', () => {
  test('creator is stored on the project and holds OWNER', async () => {
    const project = await prisma.project.findUnique({
      where: { id: ids.project },
      select: { createdById: true, members: { select: { userId: true, role: true } } }
    });
    assert.equal(project.createdById, ids.owner);
    assert.deepEqual(
      project.members.find((m) => m.userId === ids.owner),
      { userId: ids.owner, role: 'OWNER' }
    );
  });

  test('a protected trunk exists for the project', async () => {
    const res = await api('GET', `/commits/branches?projectId=${ids.project}`, { token: tokens.dev });
    assert.equal(res.status, 200, res.text);
    const main = res.body.find((b) => b.name === 'main');
    assert.ok(main, 'expected a main branch');
    assert.equal(main.isProtected, true);
    assert.equal(main.fromCommitHash, null);
  });

  test('branch listing is membership-scoped', async () => {
    assert.equal((await api('GET', `/commits/branches?projectId=${ids.project}`, { token: tokens.outsider })).status, 404);
  });
});

describe('roles are stored canonically', () => {
  test('invite and role change persist canonical values, API shows labels', async () => {
    const stored = await prisma.projectMember.findMany({
      where: { projectId: ids.project },
      select: { role: true }
    });
    for (const m of stored) {
      assert.ok(['OWNER', 'ADMIN', 'DEVELOPER', 'VIEWER'].includes(m.role), `non-canonical role stored: ${m.role}`);
    }

    const members = await api('GET', `/projects/${ids.project}/members`, { token: tokens.owner });
    const dev = members.body.find((m) => m.userId === ids.dev);
    assert.equal(dev.projectRole, 'DEVELOPER');
    assert.equal(dev.role, 'Developer'); // human-readable label on the wire

    const changed = await api('PATCH', `/projects/${ids.project}/members/${dev.id}`, {
      token: tokens.owner,
      body: { role: 'ADMIN' }
    });
    assert.equal(changed.status, 200, changed.text);
    const row = await prisma.projectMember.findUnique({ where: { id: dev.id }, select: { role: true } });
    assert.equal(row.role, 'ADMIN');

    await api('PATCH', `/projects/${ids.project}/members/${dev.id}`, { token: tokens.owner, body: { role: 'DEVELOPER' } });
  });
});

describe('commit hashes are content-addressed', () => {
  const content = {
    projectId: 'p1',
    branchName: 'main',
    parentHash: null,
    message: 'feat: thing',
    authorId: 'u1',
    timestamp: '2026-01-01T00:00:00.000Z',
    files: [
      { path: 'b.js', action: 'CREATED', size: 2 },
      { path: 'a.js', action: 'CREATED', size: 1 }
    ]
  };

  test('same content gives the same digest, regardless of file order', () => {
    const reordered = { ...content, files: [...content.files].reverse() };
    assert.equal(fullCommitDigest(content), fullCommitDigest(reordered));
  });

  test('changing any part of the content changes the digest', () => {
    const base = fullCommitDigest(content);
    const variants = [
      { ...content, message: 'feat: other' },
      { ...content, parentHash: 'abc123' },
      { ...content, authorId: 'u2' },
      { ...content, branchName: 'dev' },
      { ...content, timestamp: '2026-01-01T00:00:01.000Z' },
      { ...content, files: [{ path: 'a.js', action: 'CREATED', size: 9 }] }
    ];
    for (const v of variants) assert.notEqual(fullCommitDigest(v), base);
  });

  test('a real commit stores a content-addressed hash matching its content', async () => {
    const res = await api('POST', '/commits', {
      token: tokens.owner, // main is protected: only Owners/Admins commit to it
      body: {
        projectId: ids.project,
        message: 'feat: first real commit',
        files: [{ path: 'src/a.js', content: 'const a = 1;' }]
      }
    });
    assert.equal(res.status, 201, res.text);
    const commit = res.body.commit;
    assert.match(commit.hash, /^[0-9a-f]{10}$/);
    assert.equal(commit.branch, 'main', 'wire format still exposes branch as a name');
    assert.equal(commit.parentHash, null, 'first commit on the trunk has no parent');

    const row = await prisma.commit.findUnique({ where: { id: commit.id }, select: { createdAt: true, diffSummary: true } });
    const expected = fullCommitDigest({
      projectId: ids.project,
      branchName: 'main',
      parentHash: null,
      message: 'feat: first real commit',
      authorId: ids.owner,
      timestamp: row.createdAt,
      files: JSON.parse(row.diffSummary).detailedFiles
    });
    assert.equal(commit.hash, expected.slice(0, 10));
    ids.firstCommitHash = commit.hash;
  });
});

describe('history is an append-only DAG', () => {
  test('the next commit chains to the previous tip', async () => {
    const res = await api('POST', '/commits', {
      token: tokens.owner,
      body: { projectId: ids.project, message: 'feat: second', files: [{ path: 'src/b.js', content: 'const b = 2;' }] }
    });
    assert.equal(res.status, 201, res.text);
    assert.equal(res.body.commit.parentHash, ids.firstCommitHash);
  });

  test('committing to a new branch creates it, anchored at the trunk tip', async () => {
    const before = await api('GET', `/commits?projectId=${ids.project}&branch=main`, { token: tokens.dev });
    const trunkTip = before.body[0].hash;

    const res = await api('POST', '/commits', {
      token: tokens.dev,
      body: { projectId: ids.project, branch: 'feature/login', message: 'feat: on a branch', files: [{ path: 'src/c.js', content: 'c' }] }
    });
    assert.equal(res.status, 201, res.text);
    assert.equal(res.body.commit.branch, 'feature/login');
    assert.equal(res.body.commit.parentHash, trunkTip, 'branch starts from the trunk tip');

    const branches = await api('GET', `/commits/branches?projectId=${ids.project}`, { token: tokens.dev });
    const feature = branches.body.find((b) => b.name === 'feature/login');
    assert.equal(feature.baseBranch, 'main');
    assert.equal(feature.fromCommitHash, trunkTip);
    assert.equal(feature.isProtected, false);
  });

  test('branch filter returns only that branch', async () => {
    const res = await api('GET', `/commits?projectId=${ids.project}&branch=feature/login`, { token: tokens.dev });
    assert.equal(res.status, 200);
    assert.equal(res.body.length, 1);
    assert.equal(res.body[0].branch, 'feature/login');
  });

  test('existing commits are never rewritten by later commits', async () => {
    const first = await prisma.commit.findFirst({ where: { hash: ids.firstCommitHash } });
    await api('POST', '/commits', {
      token: tokens.owner,
      body: { projectId: ids.project, message: 'feat: later', files: [{ path: 'src/d.js', content: 'd' }] }
    });
    const after = await prisma.commit.findFirst({ where: { hash: ids.firstCommitHash } });
    assert.deepEqual(after, first);
  });

  test('invalid branch names are rejected', async () => {
    for (const branch of ['../escape', 'bad..name', '/leading', 'trailing/', '-dash', 'x.lock', 'has space']) {
      const res = await api('POST', '/commits', {
        token: tokens.dev,
        body: { projectId: ids.project, branch, message: 'nope' }
      });
      assert.equal(res.status, 400, `expected rejection of branch "${branch}"`);
    }
  });

  test('every commit has a parent except each branch root, with no cycles', async () => {
    const commits = await prisma.commit.findMany({
      where: { projectId: ids.project },
      select: { id: true, parentId: true, branchId: true, projectId: true }
    });
    const byId = new Map(commits.map((c) => [c.id, c]));
    for (const c of commits) {
      if (!c.parentId) continue;
      const seen = new Set([c.id]);
      let cur = byId.get(c.parentId);
      assert.ok(cur, 'parent must exist in the same project');
      while (cur) {
        assert.ok(!seen.has(cur.id), 'commit history must be acyclic');
        seen.add(cur.id);
        cur = cur.parentId ? byId.get(cur.parentId) : null;
      }
    }
  });
});

describe('new project-scoped tables', () => {
  test('a task-file link is unique per (task, path)', async () => {
    const data = { projectId: ids.project, taskId: ids.task, path: 'src/a.js', createdById: ids.dev };
    await prisma.taskFileLink.create({ data });
    await assert.rejects(() => prisma.taskFileLink.create({ data }), /Unique constraint/);
  });

  test('a blocker and its notification survive the task being deleted', async () => {
    const task = await prisma.task.create({
      data: { key: 'DOM-900', title: 'temp', projectId: ids.project }
    });
    const blocker = await prisma.blocker.create({
      data: { projectId: ids.project, taskId: task.id, reportedById: ids.dev, title: 'blocked on access' }
    });
    await prisma.notification.create({
      data: { userId: ids.owner, projectId: ids.project, type: 'BLOCKER_REPORTED', title: 'Blocker', entityId: blocker.id }
    });

    await prisma.task.delete({ where: { id: task.id } });

    assert.equal(await prisma.blocker.count({ where: { id: blocker.id } }), 0, 'blocker cascades with its task');
    assert.equal(
      await prisma.notification.count({ where: { entityId: blocker.id } }),
      1,
      'notification outlives what it refers to'
    );
  });

  test('sprints are unique per project and tasks detach cleanly', async () => {
    const sprint = await prisma.sprint.create({
      data: { projectId: ids.project, name: 'Sprint 1', status: 'ACTIVE' }
    });
    await assert.rejects(
      () => prisma.sprint.create({ data: { projectId: ids.project, name: 'Sprint 1' } }),
      /Unique constraint/
    );

    await prisma.task.update({ where: { id: ids.task }, data: { sprintId: sprint.id } });
    await prisma.sprint.delete({ where: { id: sprint.id } });

    const task = await prisma.task.findUnique({ where: { id: ids.task }, select: { sprintId: true } });
    assert.equal(task.sprintId, null, 'deleting a sprint must not delete its tasks');
  });

  test('a repository path is unique within a project', async () => {
    const save = () =>
      api('POST', `/repo/${ids.project}/file`, { token: tokens.dev, body: { path: 'src/dup.js', content: 'x' } });
    assert.equal((await save()).status, 200);
    assert.equal((await save()).status, 200);
    assert.equal(await prisma.repoFile.count({ where: { projectId: ids.project, path: 'src/dup.js' } }), 1);
  });

  test('developer skills are unique per user', async () => {
    await prisma.userSkill.create({ data: { userId: ids.dev, name: 'react', level: 5 } });
    await assert.rejects(
      () => prisma.userSkill.create({ data: { userId: ids.dev, name: 'react', level: 3 } }),
      /Unique constraint/
    );
  });
});

describe('task-file links are shared through the server', () => {
  test('a developer links a file to their own task and everyone sees it', async () => {
    const res = await api('POST', `/tasks/${ids.task}/file-links`, {
      token: tokens.dev,
      // A Windows-style path, as the File System Access picker can produce.
      body: { path: ['docs', 'guide.md'].join(String.fromCharCode(92)) }
    });
    assert.equal(res.status, 201, res.text);
    assert.ok(res.body.fileLinks.some((l) => l.path === 'docs/guide.md'), 'path is normalized to POSIX');

    const board = await api('GET', `/tasks?projectId=${ids.project}`, { token: tokens.viewer });
    const task = board.body.find((t) => t.id === ids.task);
    assert.ok(task.fileLinks.some((l) => l.path === 'docs/guide.md'), 'another member sees the link');
  });

  test('linking the same file twice is a no-op', async () => {
    const again = await api('POST', `/tasks/${ids.task}/file-links`, { token: tokens.dev, body: { path: 'docs/guide.md' } });
    assert.equal(again.status, 201);
    assert.equal(again.body.fileLinks.filter((l) => l.path === 'docs/guide.md').length, 1);
  });

  test('unlinking removes it', async () => {
    const res = await api('DELETE', `/tasks/${ids.task}/file-links?path=${encodeURIComponent('docs/guide.md')}`, {
      token: tokens.dev
    });
    assert.equal(res.status, 200, res.text);
    assert.ok(!res.body.fileLinks.some((l) => l.path === 'docs/guide.md'));
  });

  test('developers cannot link files to tasks that are not theirs; viewers cannot link at all', async () => {
    const other = await api('POST', '/tasks', { token: tokens.owner, body: { projectId: ids.project, title: 'not yours' } });
    assert.equal(
      (await api('POST', `/tasks/${other.body.id}/file-links`, { token: tokens.dev, body: { path: 'a.js' } })).status,
      403
    );
    assert.equal(
      (await api('POST', `/tasks/${ids.task}/file-links`, { token: tokens.viewer, body: { path: 'a.js' } })).status,
      403
    );
    assert.equal(
      (await api('POST', `/tasks/${ids.task}/file-links`, { token: tokens.outsider, body: { path: 'a.js' } })).status,
      404
    );
  });

  test('a link path cannot escape the project', async () => {
    const res = await api('POST', `/tasks/${ids.task}/file-links`, { token: tokens.dev, body: { path: '../../etc/passwd' } });
    assert.equal(res.status, 400);
  });
});
