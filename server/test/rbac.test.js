/**
 * Kyra — RBAC & security integration tests.
 *
 * Runs the real Express app + Socket.io against an isolated SQLite database
 * (prisma/test.db, reset on every run). No mocks.
 *
 *   npm test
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
process.env.DATABASE_URL = 'file:./test.db';
process.env.JWT_SECRET = 'test-secret-'.padEnd(64, 'x');
process.env.BCRYPT_ROUNDS = '10';

let prisma, server, io, base, ioClient;
const tokens = {};
const ids = {};
const PASSWORD = 'correct-horse-battery';

async function api(method, url, { token, body, headers = {} } = {}) {
  const res = await fetch(`${base}/api${url}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers
    },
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
  // Fresh throwaway DB: remove our own test file, then create the schema.
  for (const f of ['test.db', 'test.db-journal']) fs.rmSync(path.join(serverRoot, 'prisma', f), { force: true });
  // migrate deploy (not db push) so every run also exercises the real migrations.
  execSync('npx prisma migrate deploy', {
    cwd: serverRoot,
    env: { ...process.env },
    stdio: 'pipe'
  });

  ({ default: prisma } = await import('../src/prisma.js'));
  const { default: app } = await import('../src/app.js');
  const { createSocketServer } = await import('../src/socket/index.js');
  ({ io: ioClient } = await import('socket.io-client'));
  const bcrypt = (await import('bcryptjs')).default;

  server = http.createServer(app);
  io = createSocketServer(server, { corsOrigin: true });
  app.set('io', io);
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;

  const hash = await bcrypt.hash(PASSWORD, 10);
  const mk = (key, title) =>
    prisma.user.create({
      data: { name: key, email: `${key}@kyra.test`, password: hash, role: title, avatar: 'https://example.com/a.png' }
    });
  const users = {
    owner: await mk('owner', 'Tech Lead'),
    admin: await mk('admin', 'Engineering Manager'),
    dev: await mk('dev', 'Admin'), // job title "Admin" must NOT grant project admin
    dev2: await mk('dev2', 'Backend Engineer'),
    viewer: await mk('viewer', 'QA'),
    outsider: await mk('outsider', 'Owner')
  };
  for (const [k, u] of Object.entries(users)) ids[k] = u.id;

  const project = await prisma.project.create({
    data: { key: 'RBAC', title: 'RBAC Project', description: '', repoName: 'rbac', connectionCode: 'KYRA-RBAC-AAAA' }
  });
  const other = await prisma.project.create({
    data: { key: 'OTHER', title: 'Other Project', description: '', repoName: 'other', connectionCode: 'KYRA-THRB-BBBB' }
  });
  ids.project = project.id;
  ids.other = other.id;

  // Canonical values are what the database stores post-Phase-2; the legacy
  // spellings here prove normalizeRole() still covers older rows.
  const roles = { owner: 'OWNER', admin: 'Lead', dev: 'DEVELOPER', dev2: 'Developer', viewer: 'QA' };
  for (const [k, role] of Object.entries(roles)) {
    await prisma.projectMember.create({
      data: { projectId: project.id, userId: users[k].id, email: users[k].email, name: k, role, status: 'ACTIVE' }
    });
  }
  await prisma.projectMember.create({
    data: { projectId: other.id, userId: users.outsider.id, email: users.outsider.email, name: 'outsider', role: 'Owner', status: 'ACTIVE' }
  });

  ids.devTask = (await prisma.task.create({ data: { key: 'RBAC-101', title: 'dev task', projectId: project.id, assigneeId: users.dev.id } })).id;
  ids.dev2Task = (await prisma.task.create({ data: { key: 'RBAC-102', title: 'dev2 task', projectId: project.id, assigneeId: users.dev2.id } })).id;
  ids.otherTask = (await prisma.task.create({ data: { key: 'OTHER-101', title: 'other', projectId: other.id } })).id;

  ids.members = Object.fromEntries(
    (await prisma.projectMember.findMany({ where: { projectId: project.id } })).map((m) => [m.name, m.id])
  );

  for (const k of Object.keys(users)) {
    const res = await api('POST', '/auth/login', { body: { email: `${k}@kyra.test`, password: PASSWORD } });
    assert.equal(res.status, 200, `login ${k}`);
    tokens[k] = res.body.token;
  }
});

after(async () => {
  io?.close();
  await new Promise((r) => server?.close(r));
  await prisma?.$disconnect();
});

describe('authentication', () => {
  test('protected routes reject missing tokens with 401', async () => {
    for (const url of ['/projects', `/tasks?projectId=${ids.project}`, '/users', `/chat/${ids.project}`]) {
      assert.equal((await api('GET', url)).status, 401, url);
    }
  });

  test('password-less demo login is gone', async () => {
    const res = await api('POST', '/auth/demo-login', { body: { email: 'owner@kyra.test' } });
    assert.notEqual(res.status, 200);
    assert.equal(res.body?.token, undefined);
  });

  test('wrong password is rejected', async () => {
    const res = await api('POST', '/auth/login', { body: { email: 'owner@kyra.test', password: 'nope-nope' } });
    assert.equal(res.status, 401);
  });

  test('forged token is rejected', async () => {
    const res = await api('GET', '/auth/me', { token: tokens.dev.slice(0, -4) + 'abcd' });
    assert.equal(res.status, 401);
  });

  test('responses never contain password hashes', async () => {
    const urls = ['/users', `/tasks?projectId=${ids.project}`, `/projects/${ids.project}`, `/projects/${ids.project}/members`, `/projects/${ids.project}/activity`];
    for (const url of urls) {
      const res = await api('GET', url, { token: tokens.owner });
      assert.equal(res.status, 200, url);
      assert.ok(!/\$2[aby]\$/.test(res.text), `bcrypt hash leaked from ${url}`);
      assert.ok(!res.text.includes('"password"'), `password field leaked from ${url}`);
    }
  });
});

describe('workspace isolation', () => {
  test('non-members get 404 on another project and its resources', async () => {
    const t = tokens.outsider;
    assert.equal((await api('GET', `/projects/${ids.project}`, { token: t })).status, 404);
    assert.equal((await api('GET', `/tasks?projectId=${ids.project}`, { token: t })).status, 404);
    assert.equal((await api('GET', `/tasks/${ids.devTask}`, { token: t })).status, 404);
    assert.equal((await api('GET', `/repo/${ids.project}/files`, { token: t })).status, 404);
    assert.equal((await api('GET', `/chat/${ids.project}`, { token: t })).status, 404);
  });

  test('project list only contains the caller’s projects', async () => {
    const res = await api('GET', '/projects', { token: tokens.outsider });
    assert.deepEqual(res.body.map((p) => p.key), ['OTHER']);
  });

  test('commits cannot link tasks from another project', async () => {
    const res = await api('POST', '/commits', {
      token: tokens.dev,
      body: { projectId: ids.project, message: 'x', taskId: ids.otherTask }
    });
    assert.equal(res.status, 400);
  });

  test('AI chat context cannot target a foreign project', async () => {
    const res = await api('POST', '/ai/chat', { token: tokens.outsider, body: { message: 'hi', projectId: ids.project } });
    assert.equal(res.status, 404);
  });
});

describe('DEVELOPER is denied admin actions (403)', () => {
  const t = () => tokens.dev;
  const cases = () => [
    ['change a member role', 'PATCH', `/projects/${ids.project}/members/${ids.members.dev2}`, { role: 'ADMIN' }],
    ['promote self', 'PATCH', `/projects/${ids.project}/members/${ids.members.dev}`, { role: 'ADMIN' }],
    ['invite a member', 'POST', `/projects/${ids.project}/members`, { email: 'new@kyra.test' }],
    ['remove a member', 'DELETE', `/projects/${ids.project}/members/${ids.members.dev2}`],
    ['update project settings', 'PUT', `/projects/${ids.project}`, { title: 'hacked' }],
    ['delete the project', 'DELETE', `/projects/${ids.project}`],
    ['create a task', 'POST', '/tasks', { projectId: ids.project, title: 'mine' }],
    ['delete a task', 'DELETE', `/tasks/${ids.devTask}`],
    ['assign work', 'PUT', `/tasks/${ids.devTask}`, { assigneeId: ids.dev2 }],
    ['edit task details', 'PUT', `/tasks/${ids.devTask}`, { title: 'renamed' }],
    ['extend a deadline', 'PUT', `/tasks/${ids.devTask}`, { dueDate: '2030-01-01' }],
    ['move someone else’s task', 'PUT', `/tasks/${ids.dev2Task}/status`, { status: 'DONE' }],
    ['approve AI tasks', 'POST', '/ai/breakdown/approve', { projectId: ids.project, tasks: [{ title: 'ai' }] }],
    ['replace the whole repository', 'POST', `/repo/${ids.project}/import`, { replace: true, files: [{ path: 'a.txt' }] }]
  ];

  test('every admin endpoint returns 403', async () => {
    for (const [label, method, url, body] of cases()) {
      const res = await api(method, url, { token: t(), body });
      assert.equal(res.status, 403, `developer should not ${label} (got ${res.status}: ${res.text})`);
    }
  });

  test('spoofed role headers are ignored', async () => {
    const res = await api('POST', '/tasks', {
      token: t(),
      headers: { 'x-user-role': 'admin', 'x-user-id': ids.owner },
      body: { projectId: ids.project, title: 'spoof', userRole: 'Owner' }
    });
    assert.equal(res.status, 403);
  });

  test('can progress their own assigned task', async () => {
    const res = await api('PUT', `/tasks/${ids.devTask}/status`, { token: t(), body: { status: 'IN_PROGRESS' } });
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'IN_PROGRESS');
  });

  test('can comment and manage subtasks on own task', async () => {
    assert.equal((await api('POST', `/tasks/${ids.devTask}/comments`, { token: t(), body: { content: 'on it' } })).status, 201);
    assert.equal((await api('POST', `/tasks/${ids.devTask}/subtasks`, { token: t(), body: { title: 'step' } })).status, 201);
    assert.equal((await api('POST', `/tasks/${ids.dev2Task}/subtasks`, { token: t(), body: { title: 'x' } })).status, 403);
  });

  test('comment author is the authenticated user, not a client-supplied id', async () => {
    const res = await api('POST', `/tasks/${ids.devTask}/comments`, { token: t(), body: { content: 'who am i', userId: ids.owner } });
    assert.equal(res.body.user.id, ids.dev);
  });

  test('commit to another dev’s task does not auto-resolve it', async () => {
    const res = await api('POST', '/commits', {
      token: t(),
      body: { projectId: ids.project, branch: 'feature/dev-work', message: 'touch #RBAC-102', files: [{ path: 'src/a.js', content: 'x' }] }
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.taskResolved, false);
    assert.equal(res.body.commit.author.id, ids.dev);
  });

  test('path traversal in file paths is rejected', async () => {
    for (const p of ['../../etc/passwd', 'src/../../x', '..\\..\\win.ini']) {
      const res = await api('POST', `/repo/${ids.project}/file`, { token: t(), body: { path: p, content: 'x' } });
      assert.equal(res.status, 400, p);
    }
  });

  test('a job title of "Admin" grants nothing', async () => {
    const res = await api('GET', `/projects/${ids.project}/permissions`, { token: t() });
    assert.equal(res.body.role, 'DEVELOPER');
    assert.ok(!res.body.permissions.includes('members:manage'));
  });
});

describe('VIEWER is read-only', () => {
  test('can read but cannot write', async () => {
    const t = tokens.viewer;
    assert.equal((await api('GET', `/tasks?projectId=${ids.project}`, { token: t })).status, 200);
    assert.equal((await api('POST', `/tasks/${ids.devTask}/comments`, { token: t, body: { content: 'x' } })).status, 403);
    assert.equal((await api('POST', '/commits', { token: t, body: { projectId: ids.project, message: 'x' } })).status, 403);
    assert.equal((await api('POST', `/repo/${ids.project}/file`, { token: t, body: { path: 'a.txt' } })).status, 403);
    assert.equal((await api('PUT', `/tasks/${ids.devTask}/status`, { token: t, body: { status: 'DONE' } })).status, 403);
  });
});

describe('ADMIN / OWNER succeed', () => {
  test('admin creates and assigns a task to a member', async () => {
    const res = await api('POST', '/tasks', {
      token: tokens.admin,
      body: { projectId: ids.project, title: 'assigned by admin', assigneeId: ids.dev, storyPoints: 5, type: 'story' }
    });
    assert.equal(res.status, 201, res.text);
    assert.equal(res.body.assignee.id, ids.dev);
    assert.equal(res.body.type, 'STORY');
  });

  test('cannot assign work to a non-member', async () => {
    const res = await api('POST', '/tasks', {
      token: tokens.admin,
      body: { projectId: ids.project, title: 'bad', assigneeId: ids.outsider }
    });
    assert.equal(res.status, 400);
  });

  test('admin changes a developer role and back', async () => {
    const url = `/projects/${ids.project}/members/${ids.members.dev2}`;
    const up = await api('PATCH', url, { token: tokens.admin, body: { role: 'VIEWER' } });
    assert.equal(up.status, 200, up.text);
    assert.equal(up.body.projectRole, 'VIEWER');
    assert.equal((await api('PATCH', url, { token: tokens.admin, body: { role: 'DEVELOPER' } })).status, 200);
  });

  test('admin cannot modify the owner or grant owner', async () => {
    assert.equal(
      (await api('PATCH', `/projects/${ids.project}/members/${ids.members.owner}`, { token: tokens.admin, body: { role: 'DEVELOPER' } })).status,
      403
    );
    assert.equal(
      (await api('PATCH', `/projects/${ids.project}/members/${ids.members.dev2}`, { token: tokens.admin, body: { role: 'OWNER' } })).status,
      403
    );
  });

  test('member ids from another project cannot be targeted', async () => {
    const foreign = await prisma.projectMember.findFirst({ where: { projectId: ids.other } });
    const res = await api('DELETE', `/projects/${ids.project}/members/${foreign.id}`, { token: tokens.owner });
    assert.equal(res.status, 404);
  });

  test('admin invites a registered user by User ID', async () => {
    const res = await api('POST', `/projects/${ids.project}/members`, {
      token: tokens.admin,
      body: { userId: ids.outsider, role: 'VIEWER' }
    });
    assert.equal(res.status, 201, res.text);
    assert.equal(res.body.status, 'ACTIVE');
    assert.equal((await api('GET', `/projects/${ids.project}`, { token: tokens.outsider })).status, 200);
  });

  test('AI preview never writes; admin approval persists exactly the reviewed tasks', async () => {
    const before = await prisma.task.count({ where: { projectId: ids.project } });
    const reviewed = [
      { title: 'Reviewed A', priority: 'HIGH', type: 'BUG', storyPoints: 4, subtasks: ['one'] },
      { title: 'Reviewed B' }
    ];
    const res = await api('POST', '/ai/breakdown/approve', { token: tokens.admin, body: { projectId: ids.project, tasks: reviewed } });
    assert.equal(res.status, 201, res.text);
    assert.deepEqual(res.body.tasks.map((t) => t.title), ['Reviewed A', 'Reviewed B']);
    assert.equal(res.body.tasks[0].storyPoints, 5); // snapped to Fibonacci
    assert.equal(await prisma.task.count({ where: { projectId: ids.project } }), before + 2);
  });

  test('task keys stay unique after deletions', async () => {
    const a = await api('POST', '/tasks', { token: tokens.admin, body: { projectId: ids.project, title: 'k1' } });
    await api('DELETE', `/tasks/${a.body.id}`, { token: tokens.admin });
    const b = await api('POST', '/tasks', { token: tokens.admin, body: { projectId: ids.project, title: 'k2' } });
    assert.equal(b.status, 201, b.text);
  });

  test('project must keep an owner/admin', async () => {
    // Demote the admin so the owner is the only one left, then try to demote the owner.
    await api('PATCH', `/projects/${ids.project}/members/${ids.members.admin}`, { token: tokens.owner, body: { role: 'DEVELOPER' } });
    const res = await api('PATCH', `/projects/${ids.project}/members/${ids.members.owner}`, { token: tokens.owner, body: { role: 'DEVELOPER' } });
    assert.equal(res.status, 400);
    await api('PATCH', `/projects/${ids.project}/members/${ids.members.admin}`, { token: tokens.owner, body: { role: 'ADMIN' } });
  });
});

describe('AI provider safety', () => {
  test('Ollama URL is restricted to allowlisted hosts (no SSRF)', async () => {
    const res = await api('POST', '/ai/test-ollama', {
      token: tokens.dev,
      body: { baseUrl: 'http://169.254.169.254/latest/meta-data' }
    });
    assert.equal(res.status, 400);
  });
});

describe('Socket.io authorization', () => {
  const connect = (token) =>
    new Promise((resolve) => {
      const s = ioClient(base, { auth: { token }, transports: ['websocket'], reconnection: false, forceNew: true });
      s.on('connect', () => resolve({ socket: s, ok: true }));
      s.on('connect_error', (err) => resolve({ socket: s, ok: false, err }));
    });
  const join = (s, projectId) => new Promise((r) => s.emit('join:project', projectId, r));

  test('handshake without a valid token is refused', async () => {
    const { socket, ok } = await connect('garbage');
    socket.close();
    assert.equal(ok, false);
  });

  test('members can join their project room; non-members cannot', async () => {
    const dev = await connect(tokens.dev);
    const stranger = await connect(tokens.dev2);
    assert.ok(dev.ok && stranger.ok);
    const joined = await join(dev.socket, ids.project);
    assert.equal(joined.ok, true);
    assert.equal(joined.role, 'DEVELOPER');
    // Resync metadata lets a reconnecting client tell whether it missed events.
    assert.equal(typeof joined.seq, 'number');
    assert.equal(typeof joined.epoch, 'string');
    const denied = await join(stranger.socket, ids.other);
    assert.equal(denied.ok, false);
    dev.socket.close();
    stranger.socket.close();
  });

  test('room members receive mutations; non-members do not', async () => {
    const member = await connect(tokens.dev);
    const outsider = await connect(tokens.dev2); // dev2 is not in OTHER
    await join(member.socket, ids.project);
    await join(outsider.socket, ids.other);

    let leaked = false;
    outsider.socket.on('task:created', () => (leaked = true));
    const received = new Promise((r) => member.socket.once('task:created', r));

    await api('POST', '/tasks', { token: tokens.admin, body: { projectId: ids.project, title: 'broadcast' } });
    const evt = await received;
    assert.equal(evt.title, 'broadcast');
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(leaked, false);
    member.socket.close();
    outsider.socket.close();
  });
});
