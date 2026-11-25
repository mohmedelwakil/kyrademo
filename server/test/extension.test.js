/**
 * Kyra — VS Code extension pairing: connection codes and the
 * /api/extension connect / heartbeat / disconnect handshake.
 * Uses its own database file.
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
process.env.DATABASE_URL = 'file:./test-extension.db';
process.env.JWT_SECRET = 'test-secret-'.padEnd(64, 'x');
process.env.BCRYPT_ROUNDS = '10';

const CODE = /^KYRA-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;
const PASSWORD = 'correct-horse-battery';

let prisma, server, base, project;
const tokens = {};
const ids = {};

async function api(method, url, { token, body } = {}) {
  const res = await fetch(`${base}/api${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

const as = (who) => (method, url, body) => api(method, url, { token: tokens[who], body });

before(async () => {
  for (const f of ['test-extension.db', 'test-extension.db-journal']) fs.rmSync(path.join(serverRoot, 'prisma', f), { force: true });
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
      data: { name: `x_${key}`, email: `x_${key}@kyra.test`, password: hash, role: 'Engineer', avatar: 'https://example.com/a.png' }
    });
    ids[key] = u.id;
    tokens[key] = (await api('POST', '/auth/login', { body: { email: `x_${key}@kyra.test`, password: PASSWORD } })).body.token;
  }

  project = (await as('owner')('POST', '/projects', { title: 'Extension', key: 'EXT', description: '' })).body;
  for (const [who, role] of [['dev', 'DEVELOPER'], ['viewer', 'VIEWER']]) {
    await as('owner')('POST', `/projects/${project.id}/members`, { userId: ids[who], role });
  }
  const open = (await as('owner')('POST', '/tasks', { projectId: project.id, title: 'open task' })).body;
  const done = (await as('owner')('POST', '/tasks', { projectId: project.id, title: 'done task' })).body;
  await as('owner')('PUT', `/tasks/${done.id}/status`, { status: 'DONE' });
  ids.openTask = open.id;
  ids.doneTask = done.id;
});

after(async () => {
  await new Promise((r) => server?.close(r));
  await prisma?.$disconnect();
});

test('a new project gets a unique KYRA-XXXX-XXXX code, disconnected', async () => {
  assert.match(project.connectionCode, CODE);
  assert.equal(project.extensionStatus, 'DISCONNECTED');
  const second = (await as('owner')('POST', '/projects', { title: 'Second', key: 'EXT2', description: '' })).body;
  assert.match(second.connectionCode, CODE);
  assert.notEqual(second.connectionCode, project.connectionCode);

  const listed = (await as('dev')('GET', '/projects')).body.find((p) => p.id === project.id);
  assert.equal(listed.connectionCode, project.connectionCode);
});

test('connect refuses bad input, outsiders, viewers and missing tokens', async () => {
  const code = project.connectionCode;
  assert.equal((await as('dev')('POST', '/extension/connect', { connectionCode: 'not-a-code' })).status, 400);
  assert.equal((await as('dev')('POST', '/extension/connect', { connectionCode: 'KYRA-AAAA-AAAA' })).status, 404);
  assert.equal((await as('outsider')('POST', '/extension/connect', { connectionCode: code })).status, 404);
  assert.equal((await as('viewer')('POST', '/extension/connect', { connectionCode: code })).status, 403);
  assert.equal((await api('POST', '/extension/connect', { body: { connectionCode: code } })).status, 401);
});

test('a developer connects and receives the project, branches and open tasks', async () => {
  // A pasted code with lowercase and spaces still matches.
  const loose = project.connectionCode.toLowerCase().replace(/-/g, ' ');
  const res = await as('dev')('POST', '/extension/connect', { connectionCode: ` ${loose} `, userId: ids.owner });
  assert.equal(res.status, 200);
  assert.equal(res.body.project.id, project.id);
  assert.equal(res.body.project.name, 'Extension');
  assert.equal(res.body.extension.extensionStatus, 'CONNECTED');
  // Identity comes from the JWT, never from a userId in the body.
  assert.equal(res.body.extension.connectedUser.id, ids.dev);
  assert.ok(res.body.extension.lastSyncedAt);
  assert.ok(res.body.branches.some((b) => b.name === 'main'));
  const taskIds = res.body.tasks.map((t) => t.id);
  assert.ok(taskIds.includes(ids.openTask));
  assert.ok(!taskIds.includes(ids.doneTask));

  const row = await prisma.project.findUnique({ where: { id: project.id } });
  assert.equal(row.extensionStatus, 'CONNECTED');
  assert.equal(row.connectedUserId, ids.dev);
});

test('heartbeat is accepted only from the linked developer', async () => {
  const code = project.connectionCode;
  assert.equal((await as('owner')('POST', '/extension/heartbeat', { connectionCode: code })).status, 409);
  const before = await prisma.project.findUnique({ where: { id: project.id } });
  const res = await as('dev')('POST', '/extension/heartbeat', { connectionCode: code });
  assert.equal(res.status, 200);
  assert.ok(new Date(res.body.lastSyncedAt) >= before.lastSyncedAt);
});

test('disconnect: others are refused, the linked developer succeeds, repeat is harmless', async () => {
  const code = project.connectionCode;
  assert.equal((await as('viewer')('POST', '/extension/disconnect', { connectionCode: code })).status, 403);
  const res = await as('dev')('POST', '/extension/disconnect', { connectionCode: code });
  assert.equal(res.status, 200);
  assert.equal(res.body.extensionStatus, 'DISCONNECTED');
  assert.equal(res.body.connectedUser, null);
  assert.equal((await as('dev')('POST', '/extension/disconnect', { connectionCode: code })).status, 200);
});

test('only the owner regenerates; the old code stops working and the IDE is dropped', async () => {
  const old = project.connectionCode;
  await as('dev')('POST', '/extension/connect', { connectionCode: old });

  assert.equal((await as('dev')('POST', `/projects/${project.id}/regenerate-code`)).status, 403);
  const res = await as('owner')('POST', `/projects/${project.id}/regenerate-code`);
  assert.equal(res.status, 200);
  assert.match(res.body.connectionCode, CODE);
  assert.notEqual(res.body.connectionCode, old);
  assert.equal(res.body.extensionStatus, 'DISCONNECTED');
  assert.equal(res.body.connectedUser, null);

  assert.equal((await as('dev')('POST', '/extension/connect', { connectionCode: old })).status, 404);
  assert.equal((await as('dev')('POST', '/extension/connect', { connectionCode: res.body.connectionCode })).status, 200);
});
