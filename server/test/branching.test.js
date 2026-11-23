/**
 * Kyra — Phase 5 branching tests.
 *
 * Protected trunk, feature-branch isolation, branch creation from any commit,
 * branch-aware task movement, merge requests, and merges with conflict review.
 * Uses its own database file.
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
process.env.DATABASE_URL = 'file:./test-branching.db';
process.env.JWT_SECRET = 'test-secret-'.padEnd(64, 'b');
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

const commit = (token, branch, message, files, extra = {}) =>
  api('POST', '/commits', { token, body: { projectId: ids.project, branch, message, files, ...extra } });

const repoFile = async (path) =>
  prisma.repoFile.findUnique({ where: { projectId_path: { projectId: ids.project, path } }, select: { content: true } });

const branchByName = (name) =>
  prisma.branch.findUnique({ where: { projectId_name: { projectId: ids.project, name } } });

const taskStatus = async (id) => (await prisma.task.findUnique({ where: { id }, select: { status: true } })).status;

before(async () => {
  for (const f of ['test-branching.db', 'test-branching.db-journal']) {
    fs.rmSync(path.join(serverRoot, 'prisma', f), { force: true });
  }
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
  for (const key of ['owner', 'dev', 'viewer']) {
    const u = await prisma.user.create({
      data: { name: `b_${key}`, email: `b_${key}@kyra.test`, password: hash, role: 'Engineer', avatar: 'https://example.com/a.png' }
    });
    ids[key] = u.id;
    tokens[key] = (await api('POST', '/auth/login', { body: { email: `b_${key}@kyra.test`, password: PASSWORD } })).body.token;
  }

  const project = await api('POST', '/projects', { token: tokens.owner, body: { title: 'Branching', key: 'BRN', description: '' } });
  ids.project = project.body.id;
  for (const [who, role] of [['dev', 'DEVELOPER'], ['viewer', 'VIEWER']]) {
    await api('POST', `/projects/${ids.project}/members`, { token: tokens.owner, body: { userId: ids[who], role } });
  }

  ids.task = (await api('POST', '/tasks', { token: tokens.owner, body: { projectId: ids.project, title: 'login form', assigneeId: ids.dev } })).body.id;

  // Two trunk commits so branches have history to fork from.
  ids.main1 = (await commit(tokens.owner, 'main', 'chore: init', [{ path: 'README.md', content: 'v1' }])).body.commit.hash;
  ids.main2 = (await commit(tokens.owner, 'main', 'chore: config', [{ path: 'config.js', content: 'export default {}' }])).body.commit.hash;
});

after(async () => {
  await new Promise((r) => server?.close(r));
  await prisma?.$disconnect();
});

describe('the trunk is protected', () => {
  test('a developer cannot commit to main; an owner can', async () => {
    const dev = await commit(tokens.dev, 'main', 'sneaky', [{ path: 'x.js', content: 'x' }]);
    assert.equal(dev.status, 403);
    assert.match(dev.body.error, /feature branch/);
    assert.equal(await repoFile('x.js'), null, 'a refused commit writes nothing');

    const owner = await commit(tokens.owner, 'main', 'feat: owner change', [{ path: 'owner.js', content: 'o' }]);
    assert.equal(owner.status, 201, owner.text);
    assert.equal((await repoFile('owner.js')).content, 'o', 'trunk commits update the shared files');
  });
});

describe('feature branches are isolated', () => {
  test("a branch commit stores its contents but does not touch main's files", async () => {
    const res = await commit(tokens.dev, 'feature/iso', 'feat: isolated work', [
      { path: 'config.js', content: 'branch config' },
      { path: 'new.js', content: 'new on branch' }
    ]);
    assert.equal(res.status, 201, res.text);
    assert.equal((await repoFile('config.js')).content, 'export default {}', 'main still has its own version');
    assert.equal(await repoFile('new.js'), null, "a branch's new file is not on main");

    const stored = await prisma.commitFile.findMany({ where: { commit: { hash: res.body.commit.hash } }, select: { path: true, content: true } });
    assert.deepEqual(
      stored.map((f) => [f.path, f.content]).sort(),
      [['config.js', 'branch config'], ['new.js', 'new on branch']]
    );
  });

  test('a file the branch already created is labelled UPDATED on its next commit', async () => {
    const res = await commit(tokens.dev, 'feature/iso', 'feat: edit', [{ path: 'new.js', content: 'edited' }]);
    const files = JSON.parse((await prisma.commit.findUnique({ where: { hash: res.body.commit.hash } })).diffSummary).detailedFiles;
    assert.equal(files[0].action, 'UPDATED');
  });
});

describe('creating branches', () => {
  test('a branch can fork from any historical trunk commit', async () => {
    const res = await api('POST', '/branches', { token: tokens.dev, body: { projectId: ids.project, name: 'feature/from-old', fromCommitHash: ids.main1 } });
    assert.equal(res.status, 201, res.text);
    assert.equal(res.body.baseBranch, 'main');
    assert.equal(res.body.fromCommitHash, ids.main1);
  });

  test('a branch can fork from a feature-branch commit, which becomes its base', async () => {
    const tip = (await api('GET', `/commits?projectId=${ids.project}&branch=feature/iso`, { token: tokens.dev })).body[0].hash;
    const res = await api('POST', '/branches', { token: tokens.dev, body: { projectId: ids.project, name: 'feature/nested', fromCommitHash: tip } });
    assert.equal(res.status, 201, res.text);
    assert.equal(res.body.baseBranch, 'feature/iso');
    assert.equal(res.body.fromCommitHash, tip);
  });

  test('bad requests are refused', async () => {
    const create = (token, body) => api('POST', '/branches', { token, body: { projectId: ids.project, ...body } });
    assert.equal((await create(tokens.dev, { name: 'feature/x', fromCommitHash: 'deadbeef00' })).status, 400, 'unknown origin');
    assert.equal((await create(tokens.dev, { name: 'main' })).status, 400, 'cannot recreate the trunk');
    assert.equal((await create(tokens.dev, { name: 'feature/from-old' })).status, 409, 'duplicate name');
    assert.equal((await create(tokens.dev, { name: '../escape' })).status, 400, 'invalid name');
    assert.equal((await create(tokens.viewer, { name: 'feature/viewer' })).status, 403, 'viewers are read-only');
  });
});

describe('tasks follow the code', () => {
  test('a branch commit moves its task to IN_PROGRESS, not DONE', async () => {
    const res = await commit(tokens.dev, 'feature/login', 'feat: login form', [{ path: 'login.js', content: 'form' }], { taskId: ids.task });
    assert.equal(res.status, 201, res.text);
    assert.equal(res.body.taskResolved, true);
    assert.equal(await taskStatus(ids.task), 'IN_PROGRESS');
  });

  test('requesting a merge moves it to REVIEW and notifies the admins', async () => {
    const branch = await branchByName('feature/login');
    const res = await api('POST', `/branches/${branch.id}/request-merge`, { token: tokens.dev });
    assert.equal(res.status, 200, res.text);
    assert.equal(res.body.status, 'MERGE_REQUESTED');
    assert.equal(await taskStatus(ids.task), 'REVIEW');

    const notices = await prisma.notification.findMany({ where: { userId: ids.owner, type: 'MERGE_REQUESTED', entityId: branch.id } });
    assert.equal(notices.length, 1);
    assert.equal(
      (await api('POST', `/branches/${branch.id}/request-merge`, { token: tokens.dev })).status,
      409,
      'cannot request twice'
    );
  });

  test('developers cannot merge into main', async () => {
    const branch = await branchByName('feature/login');
    assert.equal((await api('POST', `/branches/${branch.id}/merge`, { token: tokens.dev, body: {} })).status, 403);
  });

  test('an owner merge applies the files, records both parents, and completes the task', async () => {
    const branch = await branchByName('feature/login');
    const trunkTip = (await api('GET', `/commits?projectId=${ids.project}&branch=main`, { token: tokens.owner })).body[0].hash;
    const branchTip = (await api('GET', `/commits?projectId=${ids.project}&branch=feature/login`, { token: tokens.owner })).body[0].hash;

    const res = await api('POST', `/branches/${branch.id}/merge`, { token: tokens.owner, body: {} });
    assert.equal(res.status, 200, res.text);
    assert.equal(res.body.commit.branch, 'main');
    assert.equal(res.body.commit.parentHash, trunkTip);
    assert.equal(res.body.commit.mergeParentHash, branchTip);
    assert.equal(res.body.branch.status, 'MERGED');
    assert.equal((await repoFile('login.js')).content, 'form', 'branch files reach main on merge');
    assert.equal(await taskStatus(ids.task), 'DONE');
  });

  test('a merged branch cannot be merged again or committed to', async () => {
    const branch = await branchByName('feature/login');
    assert.equal((await api('POST', `/branches/${branch.id}/merge`, { token: tokens.owner, body: {} })).status, 409);
    assert.equal((await commit(tokens.dev, 'feature/login', 'late', [{ path: 'late.js', content: 'l' }])).status, 400);
  });

  test('a task never moves backwards', async () => {
    const res = await commit(tokens.dev, 'feature/after', 'fix: follow-up', [{ path: 'f.js', content: 'f' }], { taskId: ids.task });
    assert.equal(res.status, 201);
    assert.equal(res.body.taskResolved, false, 'already DONE: nothing to move');
    assert.equal(await taskStatus(ids.task), 'DONE');
  });
});

describe('merge conflicts need a human decision', () => {
  async function divergedBranch(name, branchContent, mainContent) {
    await commit(tokens.dev, name, `feat: ${name}`, [{ path: `${name}.shared.js`, content: 'base' }]);
    // Put the file on main too, then branch from there so both sides start equal.
    await commit(tokens.owner, 'main', `chore: base for ${name}`, [{ path: `${name}.shared.js`, content: 'base' }]);
    const fork = (await api('GET', `/commits?projectId=${ids.project}&branch=main`, { token: tokens.owner })).body[0].hash;
    const forkName = `${name}-work`;
    await api('POST', '/branches', { token: tokens.dev, body: { projectId: ids.project, name: forkName, fromCommitHash: fork } });
    await commit(tokens.dev, forkName, 'feat: branch side', [{ path: `${name}.shared.js`, content: branchContent }]);
    await commit(tokens.owner, 'main', 'feat: main side', [{ path: `${name}.shared.js`, content: mainContent }]);
    return { branch: await branchByName(forkName), path: `${name}.shared.js` };
  }

  test('a file changed differently on both sides stops the merge with both versions', async () => {
    const { branch, path: file } = await divergedBranch('c1', 'branch version', 'main version');
    const res = await api('POST', `/branches/${branch.id}/merge`, { token: tokens.owner, body: {} });
    assert.equal(res.status, 409, res.text);
    assert.deepEqual(res.body.details.conflicts, [{ path: file, mainContent: 'main version', branchContent: 'branch version' }]);

    assert.equal((await repoFile(file)).content, 'main version', 'nothing is applied before a decision');
    assert.notEqual((await branchByName(branch.name)).status, 'MERGED');
    ids.conflictBranch = branch;
    ids.conflictPath = file;
  });

  test("choosing 'main' keeps the trunk's version", async () => {
    const res = await api('POST', `/branches/${ids.conflictBranch.id}/merge`, {
      token: tokens.owner,
      body: { resolutions: { [ids.conflictPath]: 'main' } }
    });
    assert.equal(res.status, 200, res.text);
    assert.deepEqual(res.body.keptMainVersion, [ids.conflictPath]);
    assert.equal((await repoFile(ids.conflictPath)).content, 'main version');
  });

  test("choosing 'branch' takes the branch's version", async () => {
    const { branch, path: file } = await divergedBranch('c2', 'branch wins', 'main loses');
    const res = await api('POST', `/branches/${branch.id}/merge`, { token: tokens.owner, body: { resolutions: { [file]: 'branch' } } });
    assert.equal(res.status, 200, res.text);
    assert.equal((await repoFile(file)).content, 'branch wins');
  });

  test('the same change on both sides is not a conflict', async () => {
    const { branch } = await divergedBranch('c3', 'identical', 'identical');
    const res = await api('POST', `/branches/${branch.id}/merge`, { token: tokens.owner, body: {} });
    assert.equal(res.status, 200, res.text);
  });
});

describe('concurrency', () => {
  test('two simultaneous merges of one branch: exactly one wins', async () => {
    await commit(tokens.dev, 'feature/race', 'feat: race', [{ path: 'race.js', content: 'r' }]);
    const branch = await branchByName('feature/race');
    const results = await Promise.all([
      api('POST', `/branches/${branch.id}/merge`, { token: tokens.owner, body: {} }),
      api('POST', `/branches/${branch.id}/merge`, { token: tokens.owner, body: {} })
    ]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    const mergeCommits = await prisma.commit.count({ where: { mergeParentId: { not: null }, message: { contains: 'feature/race' } } });
    assert.equal(mergeCommits, 1, 'only one merge commit exists');
  });
});
