/**
 * Kyra — real-time contract tests.
 *
 * Covers what Phase 3 changed: events carry sequencing metadata so a client can
 * detect that it missed something, task updates travel as deltas rather than
 * whole records, and a revoked membership stops the stream immediately.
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
process.env.DATABASE_URL = 'file:./test-realtime.db';
process.env.JWT_SECRET = 'test-secret-'.padEnd(64, 'r');
process.env.BCRYPT_ROUNDS = '10';

let prisma, server, base, ioClient;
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
  return { status: res.status, body: text ? JSON.parse(text) : null, text };
}

const connect = (token) =>
  new Promise((resolve, reject) => {
    const s = ioClient(base, { auth: { token }, transports: ['websocket'], reconnection: false, forceNew: true });
    s.on('connect', () => resolve(s));
    s.on('connect_error', reject);
  });

const join = (socket, projectId) => new Promise((r) => socket.emit('join:project', projectId, r));

/** Resolve with [payload, meta] for the next occurrence of `event`. */
function nextEvent(socket, event, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`timed out waiting for ${event}`));
    }, timeoutMs);
    const handler = (payload, meta) => {
      clearTimeout(timer);
      socket.off(event, handler);
      resolve([payload, meta]);
    };
    socket.on(event, handler);
  });
}

before(async () => {
  for (const f of ['test-realtime.db', 'test-realtime.db-journal']) {
    fs.rmSync(path.join(serverRoot, 'prisma', f), { force: true });
  }
  execSync('npx prisma migrate deploy', { cwd: serverRoot, env: { ...process.env }, stdio: 'pipe' });

  ({ default: prisma } = await import('../src/prisma.js'));
  const { default: app } = await import('../src/app.js');
  const { createSocketServer } = await import('../src/socket/index.js');
  ({ io: ioClient } = await import('socket.io-client'));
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
  const users = { owner: await mk('rt_owner'), dev: await mk('rt_dev') };
  for (const [k, u] of Object.entries(users)) ids[k] = u.id;
  for (const k of Object.keys(users)) {
    const res = await api('POST', '/auth/login', { body: { email: `rt_${k}@kyra.test`, password: PASSWORD } });
    tokens[k] = res.body.token;
  }

  const a = await api('POST', '/projects', { token: tokens.owner, body: { title: 'RT A', key: 'RTA', description: '' } });
  const b = await api('POST', '/projects', { token: tokens.owner, body: { title: 'RT B', key: 'RTB', description: '' } });
  ids.projectA = a.body.id;
  ids.projectB = b.body.id;

  for (const pid of [ids.projectA, ids.projectB]) {
    await api('POST', `/projects/${pid}/members`, { token: tokens.owner, body: { userId: ids.dev, role: 'DEVELOPER' } });
  }

  const task = await api('POST', '/tasks', {
    token: tokens.owner,
    body: { projectId: ids.projectA, title: 'realtime task', assigneeId: ids.dev }
  });
  ids.task = task.body.id;
});

after(async () => {
  await new Promise((r) => server?.close(r));
  await prisma?.$disconnect();
});

describe('event sequencing', () => {
  test('join acknowledges the current position in the stream', async () => {
    const socket = await connect(tokens.dev);
    const ack = await join(socket, ids.projectA);
    assert.equal(ack.ok, true);
    assert.equal(typeof ack.seq, 'number');
    assert.equal(typeof ack.epoch, 'string');
    socket.close();
  });

  test('each event carries an increasing sequence and a stable epoch', async () => {
    const socket = await connect(tokens.dev);
    const ack = await join(socket, ids.projectA);

    const first = nextEvent(socket, 'task:created');
    await api('POST', '/tasks', { token: tokens.owner, body: { projectId: ids.projectA, title: 'seq one' } });
    const [, meta1] = await first;

    const second = nextEvent(socket, 'task:created');
    await api('POST', '/tasks', { token: tokens.owner, body: { projectId: ids.projectA, title: 'seq two' } });
    const [, meta2] = await second;

    assert.equal(meta1.epoch, ack.epoch, 'epoch identifies the server process');
    assert.equal(meta2.epoch, meta1.epoch);
    assert.equal(meta1.projectId, ids.projectA);
    assert.ok(meta1.seq > ack.seq, 'sequence advances past the joined position');
    assert.equal(meta2.seq, meta1.seq + 1, 'no gaps between consecutive events');
    socket.close();
  });

  test('sequences are per project, not global', async () => {
    const a = await connect(tokens.dev);
    const b = await connect(tokens.dev);
    await join(a, ids.projectA);
    await join(b, ids.projectB);

    const onA = nextEvent(a, 'task:created');
    const onB = nextEvent(b, 'task:created');
    await api('POST', '/tasks', { token: tokens.owner, body: { projectId: ids.projectB, title: 'only in B' } });
    const [payloadB, metaB] = await onB;

    assert.equal(payloadB.title, 'only in B');
    assert.equal(metaB.projectId, ids.projectB);
    // Project A must not have seen it at all.
    await assert.rejects(() => Promise.race([onA, new Promise((_, rj) => setTimeout(() => rj(new Error('quiet')), 300))]));
    a.close();
    b.close();
  });
});

describe('payloads are deltas', () => {
  test('a task update sends only what changed', async () => {
    const socket = await connect(tokens.dev);
    await join(socket, ids.projectA);

    const received = nextEvent(socket, 'task:updated');
    await api('PUT', `/tasks/${ids.task}`, { token: tokens.owner, body: { priority: 'URGENT' } });
    const [payload, meta] = await received;

    assert.equal(payload.taskId, ids.task);
    assert.deepEqual(Object.keys(payload.changes), ['priority'], 'only the submitted field travels as a change');
    assert.equal(payload.changes.priority, 'URGENT');
    assert.ok(payload.task, 'the full record is still available as a fallback');
    assert.equal(typeof meta.seq, 'number');
    socket.close();
  });

  test('a status change carries the status and order, not a whole board', async () => {
    const socket = await connect(tokens.dev);
    await join(socket, ids.projectA);

    const received = nextEvent(socket, 'task:status_changed');
    await api('PUT', `/tasks/${ids.task}/status`, { token: tokens.dev, body: { status: 'IN_PROGRESS', order: 2 } });
    const [payload] = await received;

    assert.equal(payload.taskId, ids.task);
    assert.equal(payload.status, 'IN_PROGRESS');
    assert.equal(payload.order, 2);
    socket.close();
  });

  test('subtask changes are published to the room', async () => {
    const socket = await connect(tokens.dev);
    await join(socket, ids.projectA);

    const received = nextEvent(socket, 'subtask:changed');
    await api('POST', `/tasks/${ids.task}/subtasks`, { token: tokens.dev, body: { title: 'a step' } });
    const [payload] = await received;

    assert.equal(payload.taskId, ids.task);
    assert.equal(payload.subtask.title, 'a step');
    socket.close();
  });
});

describe('membership changes take effect immediately', () => {
  test('a removed member is evicted from the project room', async () => {
    const socket = await connect(tokens.dev);
    await join(socket, ids.projectB);

    let leaked = false;
    socket.on('task:created', () => (leaked = true));

    const members = await api('GET', `/projects/${ids.projectB}/members`, { token: tokens.owner });
    const devMember = members.body.find((m) => m.userId === ids.dev);
    const removed = await api('DELETE', `/projects/${ids.projectB}/members/${devMember.id}`, { token: tokens.owner });
    assert.equal(removed.status, 200, removed.text);

    await api('POST', '/tasks', { token: tokens.owner, body: { projectId: ids.projectB, title: 'after removal' } });
    await new Promise((r) => setTimeout(r, 200));

    assert.equal(leaked, false, 'a removed member must stop receiving project events');
    socket.close();
  });

  test('rejoining after removal is refused', async () => {
    const socket = await connect(tokens.dev);
    const ack = await join(socket, ids.projectB);
    assert.equal(ack.ok, false);
    socket.close();
  });
});
