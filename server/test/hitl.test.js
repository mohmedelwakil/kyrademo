/**
 * Kyra — Phase 7 human-in-the-loop tests.
 *
 * Stored notifications, blockers, the sprint lifecycle, the workload
 * rebalancer (suggest, then apply only what was kept), merges with a reviewed
 * combined version, and the syntax check behind it. Uses its own database file.
 */
import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { plan } from '../src/services/rebalanceService.js';
import { checkSyntax } from '../src/lib/syntaxCheck.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.join(__dirname, '..');

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'file:./test-hitl.db';
process.env.JWT_SECRET = 'test-secret-'.padEnd(64, 'h');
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

const newTask = async (title, extra = {}) =>
  (await api('POST', '/tasks', { token: tokens.owner, body: { projectId: ids.project, title, ...extra } })).body;

before(async () => {
  for (const f of ['test-hitl.db', 'test-hitl.db-journal']) fs.rmSync(path.join(serverRoot, 'prisma', f), { force: true });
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
  for (const key of ['owner', 'dev', 'dev2', 'viewer']) {
    const u = await prisma.user.create({
      data: { name: `h_${key}`, email: `h_${key}@kyra.test`, password: hash, role: 'Engineer', avatar: 'https://example.com/a.png' }
    });
    ids[key] = u.id;
    tokens[key] = (await api('POST', '/auth/login', { body: { email: `h_${key}@kyra.test`, password: PASSWORD } })).body.token;
  }
  await prisma.userSkill.create({ data: { userId: ids.dev2, name: 'Postgres', level: 4 } });

  ids.project = (await api('POST', '/projects', { token: tokens.owner, body: { title: 'HITL', key: 'HTL', description: '' } })).body.id;
  for (const [who, role] of [['dev', 'DEVELOPER'], ['dev2', 'DEVELOPER'], ['viewer', 'VIEWER']]) {
    await api('POST', `/projects/${ids.project}/members`, { token: tokens.owner, body: { userId: ids[who], role } });
  }
});

after(async () => {
  await new Promise((r) => server?.close(r));
  await prisma?.$disconnect();
});

describe('notifications are stored', () => {
  test('an assignment survives a reload and can be marked read', async () => {
    await newTask('stored notice', { assigneeId: ids.dev });
    const list = await api('GET', '/notifications', { token: tokens.dev });
    assert.equal(list.status, 200);
    const notice = list.body.items.find((n) => n.type === 'TASK_ASSIGNED');
    assert.ok(notice, 'assignment notification persisted');
    assert.ok(list.body.unread >= 1);

    // Someone else cannot mark it read; its recipient can.
    await api('POST', '/notifications/read', { token: tokens.owner, body: { ids: [notice.id] } });
    assert.equal((await prisma.notification.findUnique({ where: { id: notice.id } })).readAt, null);
    const read = await api('POST', '/notifications/read', { token: tokens.dev, body: { ids: [notice.id] } });
    assert.equal(read.body.updated, 1);
  });
});

describe('blockers', () => {
  test('a developer reports, admins and the assignee are told, a viewer cannot report', async () => {
    const task = await newTask('blocked work', { assigneeId: ids.dev2 });
    const viewer = await api('POST', '/blockers', { token: tokens.viewer, body: { projectId: ids.project, title: 'cannot see' } });
    assert.equal(viewer.status, 403);

    const res = await api('POST', '/blockers', {
      token: tokens.dev,
      body: { projectId: ids.project, taskId: task.id, title: 'Staging DB is down', severity: 'high' }
    });
    assert.equal(res.status, 201, res.text);
    assert.equal(res.body.severity, 'HIGH');
    ids.blocker = res.body.id;

    for (const who of ['owner', 'dev2']) {
      const n = await prisma.notification.findFirst({ where: { userId: ids[who], type: 'BLOCKER_REPORTED' } });
      assert.ok(n, `${who} was notified`);
    }
    assert.equal(await prisma.notification.count({ where: { userId: ids.dev, type: 'BLOCKER_REPORTED' } }), 0, 'reporter is not notified');
  });

  test('only the reporter, assignee or an admin resolves, and only once', async () => {
    const res = await api('POST', `/blockers/${ids.blocker}/resolve`, { token: tokens.viewer });
    assert.equal(res.status, 403);

    const ok = await api('POST', `/blockers/${ids.blocker}/resolve`, { token: tokens.dev2 });
    assert.equal(ok.status, 200, ok.text);
    assert.equal(ok.body.status, 'RESOLVED');
    assert.equal((await api('POST', `/blockers/${ids.blocker}/resolve`, { token: tokens.owner })).status, 409);
    assert.ok(await prisma.notification.findFirst({ where: { userId: ids.dev, type: 'BLOCKER_RESOLVED' } }));
  });
});

describe('sprint lifecycle', () => {
  test('admins manage sprints; one active at a time; unfinished work carries over', async () => {
    const dev = await api('POST', '/sprints', { token: tokens.dev, body: { projectId: ids.project, name: 'nope' } });
    assert.equal(dev.status, 403);

    const s1 = (await api('POST', '/sprints', { token: tokens.owner, body: { projectId: ids.project, name: 'Sprint 1', goal: 'Auth' } })).body;
    const s2 = (await api('POST', '/sprints', { token: tokens.owner, body: { projectId: ids.project, name: 'Sprint 2' } })).body;
    assert.equal(s1.status, 'PLANNED');

    const done = await newTask('shipped');
    const open = await newTask('not finished');
    for (const t of [done, open]) {
      const r = await api('PUT', `/tasks/${t.id}`, { token: tokens.owner, body: { sprintId: s1.id } });
      assert.equal(r.status, 200, r.text);
    }
    assert.equal((await api('PUT', `/tasks/${open.id}`, { token: tokens.dev, body: { sprintId: s2.id } })).status, 403, 'devs cannot plan sprints');
    await api('PUT', `/tasks/${done.id}`, { token: tokens.owner, body: { status: 'DONE' } });

    assert.equal((await api('POST', `/sprints/${s1.id}/start`, { token: tokens.owner })).body.status, 'ACTIVE');
    assert.equal((await api('POST', `/sprints/${s2.id}/start`, { token: tokens.owner })).status, 409, 'second active sprint refused');
    assert.equal((await api('DELETE', `/sprints/${s1.id}`, { token: tokens.owner })).status, 409, 'active sprint cannot be deleted');

    const completed = await api('POST', `/sprints/${s1.id}/complete`, { token: tokens.owner, body: { carryOverTo: s2.id } });
    assert.equal(completed.status, 200, completed.text);
    assert.equal(completed.body.carriedOver, 1);
    assert.equal((await prisma.task.findUnique({ where: { id: open.id } })).sprintId, s2.id);
    assert.equal((await prisma.task.findUnique({ where: { id: done.id } })).sprintId, s1.id, 'shipped work stays with its sprint');
    assert.equal((await api('PUT', `/tasks/${open.id}`, { token: tokens.owner, body: { sprintId: s1.id } })).status, 400, 'completed sprint is closed');
  });
});

describe('workload rebalancer', () => {
  test('plan() fills unowned work by skill and evens out unstarted work only', () => {
    const members = [
      { userId: 'a', name: 'A', skills: [] },
      { userId: 'b', name: 'B', skills: ['postgres'] }
    ];
    const tasks = [
      { id: '1', key: 'T-1', title: 'big', status: 'TODO', storyPoints: 8, assigneeId: 'a' },
      { id: '2', key: 'T-2', title: 'more', status: 'TODO', storyPoints: 5, assigneeId: 'a' },
      { id: '3', key: 'T-3', title: 'started', status: 'IN_PROGRESS', storyPoints: 3, assigneeId: 'a' },
      { id: '4', key: 'T-4', title: 'Tune Postgres indexes', status: 'TODO', storyPoints: 2, assigneeId: null }
    ];
    const { moves, members: after } = plan(members, tasks);
    assert.equal(moves[0].taskId, '4');
    assert.equal(moves[0].toUserId, 'b', 'skill match wins the unowned task');
    assert.ok(!moves.some((m) => m.taskId === '3'), 'started work is never moved');
    const spread = Math.abs(after[0].after - after[1].after);
    assert.ok(spread <= 3, `loads end close: ${JSON.stringify(after)}`);
  });

  test('work owned by a former member is suggested with its real owner', () => {
    const members = [{ userId: 'a', name: 'A', skills: [] }];
    const { moves } = plan(members, [{ id: '1', key: 'T-1', title: 'x', status: 'TODO', storyPoints: 3, assigneeId: 'gone' }]);
    assert.equal(moves[0].fromUserId, 'gone', 'apply() must be able to match the current assignee');
    assert.equal(moves[0].toUserId, 'a');
  });

  test('apply reports a move it cannot make instead of stopping halfway', async () => {
    const t = await newTask('reassign me', { assigneeId: ids.dev, storyPoints: 2 });
    const outsider = await prisma.user.create({ data: { name: 'h_out', email: 'h_out@kyra.test', password: 'x', role: 'Engineer', avatar: '' } });
    const t2 = await newTask('then me', { assigneeId: ids.dev, storyPoints: 2 });
    const res = await api('POST', `/projects/${ids.project}/rebalance`, {
      token: tokens.owner,
      body: {
        moves: [
          { taskId: t.id, fromUserId: ids.dev, toUserId: outsider.id },
          { taskId: t2.id, fromUserId: ids.dev, toUserId: ids.dev2 }
        ]
      }
    });
    assert.equal(res.status, 200, res.text);
    assert.deepEqual(res.body.applied, [t2.key]);
    assert.equal(res.body.skipped[0].taskKey, t.key);
    assert.equal((await prisma.task.findUnique({ where: { id: t.id } })).assigneeId, ids.dev);
  });

  test('suggest is admin-only and writes nothing; apply skips stale moves', async () => {
    const a = await newTask('heavy one', { assigneeId: ids.dev, storyPoints: 8 });
    const b = await newTask('heavy two', { assigneeId: ids.dev, storyPoints: 8 });
    assert.equal((await api('GET', `/projects/${ids.project}/rebalance`, { token: tokens.dev })).status, 403);

    const before = await prisma.task.findMany({ where: { projectId: ids.project }, select: { id: true, assigneeId: true } });
    const suggestion = await api('GET', `/projects/${ids.project}/rebalance`, { token: tokens.owner });
    assert.equal(suggestion.status, 200, suggestion.text);
    const after = await prisma.task.findMany({ where: { projectId: ids.project }, select: { id: true, assigneeId: true } });
    assert.deepEqual(after, before, 'a suggestion changes nothing');

    const move = suggestion.body.moves.find((m) => m.fromUserId === ids.dev);
    assert.ok(move, JSON.stringify(suggestion.body));
    // A move whose "from" no longer matches: the task is still with dev, not dev2.
    const stale = { taskId: move.taskId === a.id ? b.id : a.id, fromUserId: ids.dev2, toUserId: ids.owner };
    const applied = await api('POST', `/projects/${ids.project}/rebalance`, {
      token: tokens.owner,
      body: { moves: [{ taskId: move.taskId, fromUserId: move.fromUserId, toUserId: move.toUserId }, stale] }
    });
    assert.equal(applied.status, 200, applied.text);
    assert.equal(applied.body.applied.length, 1);
    assert.equal(applied.body.skipped.length, 1);
    assert.equal((await prisma.task.findUnique({ where: { id: move.taskId } })).assigneeId, move.toUserId);
  });
});

describe('merging with a reviewed combined version', () => {
  test('invalid combined JS is refused; valid is merged as written', async () => {
    const commit = (branch, content) =>
      api('POST', '/commits', { token: tokens.owner, body: { projectId: ids.project, branch, message: `edit ${branch}`, files: [{ path: 'src/app.js', content }] } });
    assert.equal((await commit('main', 'export const a = 1;\n')).status, 201);
    const branch = (await api('POST', '/branches', { token: tokens.owner, body: { projectId: ids.project, name: 'feature/b' } })).body;
    assert.equal((await commit('feature/b', 'export const a = 1;\nexport const b = 2;\n')).status, 201);
    assert.equal((await commit('main', 'export const a = 1;\nexport const c = 3;\n')).status, 201);

    const conflictRes = await api('POST', `/branches/${branch.id}/merge`, { token: tokens.owner, body: {} });
    assert.equal(conflictRes.status, 409);

    const bad = await api('POST', `/branches/${branch.id}/merge`, {
      token: tokens.owner,
      body: { resolutions: { 'src/app.js': { content: 'export const a = ;\n' } } }
    });
    assert.equal(bad.status, 400);
    assert.match(bad.body.error, /does not parse/);

    const combined = 'export const a = 1;\nexport const b = 2;\nexport const c = 3;\n';
    const ok = await api('POST', `/branches/${branch.id}/merge`, { token: tokens.owner, body: { resolutions: { 'src/app.js': { content: combined } } } });
    assert.equal(ok.status, 200, ok.text);
    assert.deepEqual(ok.body.combinedVersion, ['src/app.js']);
    const file = await prisma.repoFile.findUnique({ where: { projectId_path: { projectId: ids.project, path: 'src/app.js' } } });
    assert.equal(file.content, combined);
  });

  test('a file holding a secret is never sent to the AI', async () => {
    const commit = (branch, content) =>
      api('POST', '/commits', { token: tokens.owner, body: { projectId: ids.project, branch, message: `env ${branch}`, files: [{ path: '.env', content }] } });
    await commit('main', 'PORT=1\n');
    const branch = (await api('POST', '/branches', { token: tokens.owner, body: { projectId: ids.project, name: 'feature/env' } })).body;
    await commit('feature/env', 'PORT=1\nSTRIPE_SECRET=sk_live_' + 'x'.repeat(24) + '\n');
    await commit('main', 'PORT=2\n');
    const res = await api('POST', `/ai/merge-proposal/${branch.id}`, { token: tokens.owner, body: { path: '.env' } });
    assert.equal(res.status, 422, res.text);
    assert.match(res.body.error, /secrets/);
  });

  test('a developer cannot ask the AI for a merge proposal', async () => {
    const branch = await prisma.branch.findFirst({ where: { projectId: ids.project, name: 'feature/b' } });
    const res = await api('POST', `/ai/merge-proposal/${branch.id}`, { token: tokens.dev, body: { path: 'src/app.js' } });
    assert.equal(res.status, 403);
  });
});

describe('syntax check', () => {
  test('parses JSX, ESM, CommonJS and JSON; skips unknown types', () => {
    assert.ok(checkSyntax('a.jsx', 'export default () => <div className="x">{1}</div>;').ok);
    assert.ok(checkSyntax('a.cjs', 'module.exports = { a: 1 };').ok);
    assert.equal(checkSyntax('a.js', 'const = 1').ok, false);
    assert.equal(checkSyntax('a.json', '{"a":}').ok, false);
    assert.deepEqual(checkSyntax('a.py', 'def x(:'), { checked: false, ok: true, language: null });
  });
});
