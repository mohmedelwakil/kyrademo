/**
 * Kyra — RBAC matrix (verification gate).
 *
 * Every protected project route, called as a Viewer, as a Developer (for
 * admin-only routes) and as a signed-in non-member. Expected: 403, 403, 404.
 * Calls that are correctly refused change nothing, so the table can run in any
 * order. Uses its own database file.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.join(__dirname, '..');

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'file:./test-matrix.db';
process.env.JWT_SECRET = 'test-secret-'.padEnd(64, 'm');
process.env.BCRYPT_ROUNDS = '10';

let prisma, server, base;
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
  for (const f of ['test-matrix.db', 'test-matrix.db-journal']) fs.rmSync(path.join(serverRoot, 'prisma', f), { force: true });
  execSync('npx prisma migrate deploy', { cwd: serverRoot, env: { ...process.env }, stdio: 'pipe' });

  ({ default: prisma } = await import('../src/prisma.js'));
  const { default: app } = await import('../src/app.js');
  const { createSocketServer } = await import('../src/socket/index.js');
  const bcrypt = (await import('bcryptjs')).default;

  server = http.createServer(app);
  app.set('io', createSocketServer(server, { corsOrigin: true }));
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;

  const hash = await bcrypt.hash(PASSWORD, 10);
  for (const key of ['owner', 'dev', 'viewer', 'outsider']) {
    const u = await prisma.user.create({
      data: { name: `m_${key}`, email: `m_${key}@kyra.test`, password: hash, role: 'Engineer', avatar: 'https://example.com/a.png' }
    });
    ids[key] = u.id;
    tokens[key] = (await api('POST', '/auth/login', { body: { email: `m_${key}@kyra.test`, password: PASSWORD } })).body.token;
  }

  const owner = (method, url, body) => api(method, url, { token: tokens.owner, body });
  ids.project = (await owner('POST', '/projects', { title: 'Matrix', key: 'MTX', description: '' })).body.id;
  for (const [who, role] of [['dev', 'DEVELOPER'], ['viewer', 'VIEWER']]) {
    await owner('POST', `/projects/${ids.project}/members`, { userId: ids[who], role });
  }
  // The task belongs to the owner, so the developer is not its assignee.
  const task = (await owner('POST', '/tasks', { projectId: ids.project, title: 'owned by owner', assigneeId: ids.owner, subtasks: ['step'] })).body;
  ids.task = task.id;
  ids.subtask = task.subtasks[0].id;
  ids.branch = (await owner('POST', '/branches', { projectId: ids.project, name: 'feature/matrix' })).body.id;
  await owner('POST', '/commits', { projectId: ids.project, branch: 'feature/matrix', message: 'feat: x', files: [{ path: 'a.js', content: 'x' }] });
  ids.sprint = (await owner('POST', '/sprints', { projectId: ids.project, name: 'S1' })).body.id;
});

after(async () => {
  await new Promise((r) => server?.close(r));
  await prisma?.$disconnect();
});

const P = () => ids.project;
const commitTo = (branch) => ({ projectId: P(), branch, message: 'm', files: [{ path: 'z.js', content: 'z' }] });

// [label, method, url, body] — admin-only: Viewer 403, Developer 403, outsider 404.
const ADMIN_ONLY = [
  ['update project', 'PUT', () => `/projects/${P()}`, { title: 'renamed' }],
  ['delete project', 'DELETE', () => `/projects/${P()}`],
  ['regenerate extension code', 'POST', () => `/projects/${P()}/regenerate-code`],
  ['add member', 'POST', () => `/projects/${P()}/members`, { email: 'new@kyra.test', role: 'DEVELOPER' }],
  ['create task', 'POST', () => '/tasks', () => ({ projectId: P(), title: 'x' })],
  ['edit task', 'PUT', () => `/tasks/${ids.task}`, { title: 'x' }],
  ['delete task', 'DELETE', () => `/tasks/${ids.task}`],
  ["move someone else's task", 'PUT', () => `/tasks/${ids.task}/status`, { status: 'IN_PROGRESS' }],
  ["add subtask to someone else's task", 'POST', () => `/tasks/${ids.task}/subtasks`, { title: 'x' }],
  ["tick someone else's subtask", 'PUT', () => `/tasks/subtasks/${ids.subtask}`, { completed: true }],
  ['create sprint', 'POST', () => '/sprints', () => ({ projectId: P(), name: 'S' })],
  ['edit sprint', 'PATCH', () => `/sprints/${ids.sprint}`, { name: 'S2' }],
  ['start sprint', 'POST', () => `/sprints/${ids.sprint}/start`],
  ['complete sprint', 'POST', () => `/sprints/${ids.sprint}/complete`, {}],
  ['delete sprint', 'DELETE', () => `/sprints/${ids.sprint}`],
  ['rebalance suggestion', 'GET', () => `/projects/${P()}/rebalance`],
  ['apply rebalance', 'POST', () => `/projects/${P()}/rebalance`, () => ({ moves: [{ taskId: ids.task, fromUserId: ids.owner, toUserId: ids.dev }] })],
  ['commit to main', 'POST', () => '/commits', () => commitTo('main')],
  ['merge into main', 'POST', () => `/branches/${ids.branch}/merge`, {}],
  ['AI merge proposal', 'POST', () => `/ai/merge-proposal/${ids.branch}`, { path: 'a.js' }],
  ['approve AI tasks', 'POST', () => '/ai/breakdown/approve', () => ({ projectId: P(), tasks: [{ title: 'x' }] })],
  ['replace repo files', 'POST', () => `/repo/${P()}/import`, { replace: true, files: [{ path: 'b.js', content: 'b' }] }]
];

// Contributor routes: Viewer 403, outsider 404 (Developers are allowed).
const CONTRIBUTOR = [
  ['comment', 'POST', () => `/tasks/${ids.task}/comments`, { content: 'hi' }],
  ['link file', 'POST', () => `/tasks/${ids.task}/file-links`, { path: 'a.js' }],
  ['report blocker', 'POST', () => '/blockers', () => ({ projectId: P(), title: 'blocked by x' })],
  ['create branch', 'POST', () => '/branches', () => ({ projectId: P(), name: 'feature/viewer' })],
  ['request merge', 'POST', () => `/branches/${ids.branch}/request-merge`],
  ['commit to a feature branch', 'POST', () => '/commits', () => commitTo('feature/matrix')],
  ['AI breakdown', 'POST', () => '/ai/breakdown', () => ({ projectId: P(), featureDescription: 'login page' })],
  ['save repo file', 'POST', () => `/repo/${P()}/file`, { path: 'c.js', content: 'c' }],
  ['delete repo file', 'DELETE', () => `/repo/${P()}/file?path=a.js`]
];

// Readable by every member, hidden (404) from everyone else.
const MEMBER_READS = [
  ['project', () => `/projects/${P()}`],
  ['members', () => `/projects/${P()}/members`],
  ['tasks', () => `/tasks?projectId=${P()}`],
  ['task', () => `/tasks/${ids.task}`],
  ['commits', () => `/commits?projectId=${P()}`],
  ['sprints', () => `/sprints?projectId=${P()}`],
  ['blockers', () => `/blockers?projectId=${P()}`],
  ['repo files', () => `/repo/${P()}/files`],
  ['chat', () => `/chat/${P()}`]
];

const call = (who, method, url, body) =>
  api(method, url(), { token: tokens[who], body: typeof body === 'function' ? body() : body });

test('admin-only routes refuse Viewers and Developers, and hide the project from outsiders', async () => {
  const failures = [];
  for (const [label, method, url, body] of ADMIN_ONLY) {
    for (const [who, want] of [['viewer', 403], ['dev', 403], ['outsider', 404]]) {
      const { status, text } = await call(who, method, url, body);
      if (status !== want) failures.push(`${label} as ${who}: ${status} (want ${want}) ${text.slice(0, 120)}`);
    }
  }
  assert.deepEqual(failures, []);
});

test('contributor routes refuse Viewers and hide the project from outsiders', async () => {
  const failures = [];
  for (const [label, method, url, body] of CONTRIBUTOR) {
    for (const [who, want] of [['viewer', 403], ['outsider', 404]]) {
      const { status, text } = await call(who, method, url, body);
      if (status !== want) failures.push(`${label} as ${who}: ${status} (want ${want}) ${text.slice(0, 120)}`);
    }
  }
  assert.deepEqual(failures, []);
});

test('members can read; outsiders get 404 everywhere', async () => {
  const failures = [];
  for (const [label, url] of MEMBER_READS) {
    for (const [who, want] of [['viewer', 200], ['outsider', 404]]) {
      const { status } = await call(who, 'GET', url);
      if (status !== want) failures.push(`${label} as ${who}: ${status} (want ${want})`);
    }
  }
  assert.deepEqual(failures, []);
});

test('the refused calls above changed nothing', async () => {
  const task = await prisma.task.findUnique({ where: { id: ids.task }, include: { subtasks: true, comments: true } });
  assert.equal(task.title, 'owned by owner');
  assert.equal(task.status, 'TODO');
  assert.equal(task.subtasks.length, 1);
  assert.equal(task.subtasks[0].completed, false);
  assert.equal(task.comments.length, 0);
  assert.equal((await prisma.sprint.findUnique({ where: { id: ids.sprint } })).status, 'PLANNED');
  assert.equal(await prisma.blocker.count(), 0);
  assert.equal((await prisma.project.findUnique({ where: { id: ids.project } })).title, 'Matrix');
});
