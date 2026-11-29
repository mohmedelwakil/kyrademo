/**
 * Kyra — GitHub-style Repositories, Pull Requests, Sync Activity Log,
 * VS Code extension push/pull, and 4-role RBAC integration tests.
 */
import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { useTestDatabase } from './helpers/testDatabase.js';

process.env.NODE_ENV = 'test';
const resetTestDatabase = useTestDatabase('repositories');
process.env.JWT_SECRET = 'test-secret-'.padEnd(64, 'g');
process.env.BCRYPT_ROUNDS = '10';

const PASSWORD = 'correct-horse-battery';

let prisma, server, base, ioClient;
const tokens = {};
const ids = {};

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

const as = (who) => (method, url, body, headers) =>
  api(method, url, { token: tokens[who], body, headers });

const connectSocket = (token) =>
  new Promise((resolve, reject) => {
    const s = ioClient(base, {
      auth: { token },
      transports: ['websocket'],
      reconnection: false,
      forceNew: true
    });
    s.on('connect', () => resolve(s));
    s.on('connect_error', reject);
  });

before(async () => {
  resetTestDatabase();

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
  const personas = [
    ['owner', 'RepoOwner'],
    ['maintainer', 'RepoMaintainer'],
    ['contributor', 'RepoContributor'],
    ['viewer', 'RepoViewer'],
    ['outsider', 'RepoOutsider']
  ];

  for (const [key, username] of personas) {
    const u = await prisma.user.create({
      data: {
        name: username,
        email: `${key}@kyra.test`,
        password: hash,
        role: 'Software Engineer',
        avatar: 'https://example.com/a.png'
      }
    });
    ids[key] = u.id;
    const login = await api('POST', '/auth/login', {
      body: { email: `${key}@kyra.test`, password: PASSWORD }
    });
    tokens[key] = login.body.token;
  }
});

after(async () => {
  await new Promise((r) => server?.close(r));
  await prisma?.$disconnect();
});

describe('repository creation & owned vs shared listing', () => {
  test('owner creates a repository with README, .gitignore, trunk, and pairing code', async () => {
    const res = await as('owner')('POST', '/repositories', {
      name: 'Quantum Mesh Engine',
      description: 'Distributed campus mesh runtime',
      visibility: 'PRIVATE',
      initializeWithReadme: true,
      gitignoreTemplate: 'Node'
    });
    assert.equal(res.status, 201, res.text);
    assert.equal(res.body.name, 'quantum-mesh-engine');
    assert.equal(res.body.visibility, 'PRIVATE');
    assert.equal(res.body.myRole, 'OWNER');
    assert.equal(res.body.roleLabel, 'Owner');
    assert.equal(res.body.isOwned, true);
    assert.ok(res.body.readme?.content.includes('# quantum-mesh-engine'));
    assert.match(res.body.sync.connectionCode, /^KYRA-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    assert.equal(res.body.counts.commits, 1);

    ids.repo = res.body.id;
    ids.connectionCode = res.body.sync.connectionCode;

    const owned = await as('owner')('GET', '/repositories?filter=owned');
    assert.equal(owned.status, 200);
    assert.equal(owned.body.length, 1);
    assert.equal(owned.body[0].id, ids.repo);

    const shared = await as('owner')('GET', '/repositories?filter=shared');
    assert.equal(shared.body.length, 0);
  });

  test('inviting collaborators by username and email automatically surfaces the repo in their Repositories list', async () => {
    const contributorSocket = await connectSocket(tokens.contributor);
    const inviteEvent = new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Expected repository:invited socket event')), 3000);
      contributorSocket.once('repository:invited', (payload) => {
        clearTimeout(t);
        resolve(payload);
      });
    });

    // Invite Maintainer by username (directAdd = true)
    const addMaintainer = await as('owner')('POST', `/repositories/${ids.repo}/collaborators`, {
      identifier: 'RepoMaintainer',
      role: 'Maintainer',
      directAdd: true
    });
    assert.equal(addMaintainer.status, 201, addMaintainer.text);
    assert.equal(addMaintainer.body.role, 'ADMIN');
    assert.equal(addMaintainer.body.roleLabel, 'Maintainer');
    assert.equal(addMaintainer.body.status, 'ACTIVE');

    // Invite Contributor by email (pending invite -> user accepts)
    const inviteContributor = await as('owner')('POST', `/repositories/${ids.repo}/collaborators`, {
      identifier: 'contributor@kyra.test',
      role: 'Contributor',
      directAdd: false
    });
    assert.equal(inviteContributor.status, 201, inviteContributor.text);
    assert.equal(inviteContributor.body.role, 'DEVELOPER');
    assert.equal(inviteContributor.body.status, 'INVITED');

    const pushedInvite = await inviteEvent;
    assert.equal(pushedInvite.repositoryId, ids.repo);
    assert.equal(pushedInvite.role, 'DEVELOPER');
    contributorSocket.close();

    // Maintainer invites Viewer by username (Maintainers are permitted to invite!)
    const inviteViewer = await as('maintainer')('POST', `/repositories/${ids.repo}/collaborators`, {
      identifier: 'RepoViewer',
      role: 'Viewer',
      directAdd: true
    });
    assert.equal(inviteViewer.status, 201, inviteViewer.text);
    assert.equal(inviteViewer.body.role, 'VIEWER');

    // Contributor immediately sees the pending invitation in Shared / Invited Repositories, with pairing code hidden until accepted
    const contributorShared = await as('contributor')('GET', '/repositories?filter=shared');
    assert.equal(contributorShared.status, 200);
    assert.equal(contributorShared.body.length, 1);
    assert.equal(contributorShared.body[0].membershipStatus, 'INVITED');
    assert.equal(contributorShared.body[0].connectionCode, null);

    // Contributor accepts invitation -> becomes ACTIVE
    const accepted = await as('contributor')('POST', `/repositories/${ids.repo}/accept-invite`);
    assert.equal(accepted.status, 200, accepted.text);
    assert.equal(accepted.body.myRole, 'DEVELOPER');
    assert.equal(accepted.body.sync.connectionCode, ids.connectionCode);
  });
});

describe('strict 4-role RBAC enforcement', () => {
  test('outsiders receive 404 across all repository endpoints', async () => {
    assert.equal((await as('outsider')('GET', `/repositories/${ids.repo}`)).status, 404);
    assert.equal((await as('outsider')('GET', `/repositories/${ids.repo}/files`)).status, 404);
    assert.equal((await as('outsider')('POST', `/repositories/${ids.repo}/pull`, {})).status, 404);
    assert.equal((await as('outsider')('GET', `/repositories/${ids.repo}/pull-requests`)).status, 404);
    assert.equal((await as('outsider')('GET', `/repositories/${ids.repo}/collaborators`)).status, 404);
  });

  test('Viewer can read files, README, PRs, activity, and pull — but cannot edit, push, open PRs, or manage settings', async () => {
    assert.equal((await as('viewer')('GET', `/repositories/${ids.repo}`)).status, 200);
    assert.equal((await as('viewer')('GET', `/repositories/${ids.repo}/files`)).status, 200);
    assert.equal((await as('viewer')('GET', `/repositories/${ids.repo}/file?path=README.md`)).status, 200);
    assert.equal((await as('viewer')('GET', `/repositories/${ids.repo}/pull-requests`)).status, 200);
    assert.equal((await as('viewer')('GET', `/repositories/${ids.repo}/activity`)).status, 200);

    // Viewer CAN pull code (both Web and VS Code extension)
    const webPull = await as('viewer')('POST', `/repositories/${ids.repo}/pull`, { branch: 'main' });
    assert.equal(webPull.status, 200, webPull.text);
    assert.ok(webPull.body.filesCount >= 1);

    const extPull = await as('viewer')('POST', '/extension/pull', {
      connectionCode: ids.connectionCode,
      branch: 'main'
    });
    assert.equal(extPull.status, 200, extPull.text);

    // Viewer CANNOT edit, push, create branches, open PRs, invite, update settings, or delete
    assert.equal(
      (await as('viewer')('POST', `/repositories/${ids.repo}/file`, { path: 'hack.js', content: 'x' })).status,
      403
    );
    assert.equal(
      (await as('viewer')('POST', `/repositories/${ids.repo}/push`, {
        branch: 'main',
        message: 'nope',
        files: [{ path: 'hack.js', content: 'x' }]
      })).status,
      403
    );
    assert.equal(
      (await as('viewer')('POST', '/extension/push', {
        connectionCode: ids.connectionCode,
        branch: 'main',
        message: 'nope',
        files: [{ path: 'hack.js', content: 'x' }]
      })).status,
      403
    );
    assert.equal(
      (await as('viewer')('POST', `/repositories/${ids.repo}/branches`, { name: 'feature/viewer' })).status,
      403
    );
    assert.equal(
      (await as('viewer')('PATCH', `/repositories/${ids.repo}`, { description: 'nope' })).status,
      403
    );
    assert.equal(
      (await as('viewer')('POST', `/repositories/${ids.repo}/collaborators`, { identifier: 'outsider@kyra.test' })).status,
      403
    );
    assert.equal((await as('viewer')('DELETE', `/repositories/${ids.repo}`)).status, 403);
  });

  test('Contributor can create branches, push files, and open PRs — but cannot merge PRs, manage collaborators, or delete repo', async () => {
    const br = await as('contributor')('POST', `/repositories/${ids.repo}/branches`, {
      name: 'feature/mesh-router'
    });
    assert.equal(br.status, 201, br.text);

    const pushed = await as('contributor')('POST', `/repositories/${ids.repo}/push`, {
      branch: 'feature/mesh-router',
      message: 'feat: implement mesh packet router and update docs',
      files: [
        { path: 'src/router.js', content: 'export const route = (pkt) => pkt;\n' },
        { path: 'README.md', content: '# quantum-mesh-engine\n\nUpdated with Mesh Packet Router.\n' }
      ]
    });
    assert.equal(pushed.status, 201, pushed.text);

    // Trunk README is still untouched until PR is merged
    const trunkDetail = await as('viewer')('GET', `/repositories/${ids.repo}?branch=main`);
    assert.ok(!trunkDetail.body.readme.content.includes('Mesh Packet Router'));

    // Feature branch README reflects branch changes
    const branchDetail = await as('viewer')('GET', `/repositories/${ids.repo}?branch=feature/mesh-router`);
    assert.ok(branchDetail.body.readme.content.includes('Mesh Packet Router'));

    // Contributor opens a Pull Request
    const pr = await as('contributor')('POST', `/repositories/${ids.repo}/pull-requests`, {
      title: 'Add Mesh Packet Router',
      description: 'Adds src/router.js and updates README documentation.',
      sourceBranch: 'feature/mesh-router',
      targetBranch: 'main'
    });
    assert.equal(pr.status, 201, pr.text);
    assert.equal(pr.body.number, 1);
    assert.equal(pr.body.status, 'OPEN');
    ids.prId = pr.body.id;

    // Contributor CANNOT merge PR, manage collaborators, update repo settings, or delete repo
    assert.equal(
      (await as('contributor')('POST', `/repositories/${ids.repo}/pull-requests/${ids.prId}/merge`, {})).status,
      403
    );
    assert.equal(
      (await as('contributor')('POST', `/repositories/${ids.repo}/collaborators`, { identifier: 'outsider@kyra.test' })).status,
      403
    );
    assert.equal(
      (await as('contributor')('PATCH', `/repositories/${ids.repo}`, { visibility: 'PUBLIC' })).status,
      403
    );
    assert.equal((await as('contributor')('DELETE', `/repositories/${ids.repo}`)).status, 403);
  });

  test('Maintainer merges PR (updating trunk files & README) and manages settings, but CANNOT delete repo or alter Owner', async () => {
    const inspect = await as('maintainer')('GET', `/repositories/${ids.repo}/pull-requests/${ids.prId}`);
    assert.equal(inspect.status, 200);
    assert.equal(inspect.body.changedFiles.length, 2);
    assert.equal(inspect.body.canCleanlyMerge, true);

    const merged = await as('maintainer')('POST', `/repositories/${ids.repo}/pull-requests/${ids.prId}/merge`, {});
    assert.equal(merged.status, 200, merged.text);
    assert.equal(merged.body.pullRequest.status, 'MERGED');
    assert.ok(merged.body.pullRequest.mergeCommitHash);

    // Trunk now has src/router.js and updated README.md
    const routerFile = await as('viewer')('GET', `/repositories/${ids.repo}/file?path=src/router.js`);
    assert.equal(routerFile.status, 200);
    assert.ok(routerFile.body.content.includes('export const route'));

    const detailAfter = await as('viewer')('GET', `/repositories/${ids.repo}`);
    assert.ok(detailAfter.body.readme.content.includes('Mesh Packet Router'));

    // Maintainer CAN update repository settings
    const updatedSettings = await as('maintainer')('PATCH', `/repositories/${ids.repo}`, {
      visibility: 'PUBLIC'
    });
    assert.equal(updatedSettings.status, 200);
    assert.equal(updatedSettings.body.visibility, 'PUBLIC');

    // Maintainer CANNOT modify Owner role or delete repository
    const collabs = (await as('maintainer')('GET', `/repositories/${ids.repo}/collaborators`)).body;
    const ownerMember = collabs.find((c) => c.userId === ids.owner);
    assert.equal(
      (await as('maintainer')('PATCH', `/repositories/${ids.repo}/collaborators/${ownerMember.id}`, { role: 'VIEWER' })).status,
      403
    );
    assert.equal((await as('maintainer')('DELETE', `/repositories/${ids.repo}`)).status, 403);
    assert.equal((await as('maintainer')('POST', `/repositories/${ids.repo}/regenerate-code`)).status, 403);
  });
});

describe('VS Code extension push/pull updates files, README, and Sync Activity Log', () => {
  test('pushing from VS Code updates repository files, README.md, extension status, and Sync Activity Log', async () => {
    const extPush = await as('contributor')('POST', '/extension/push', {
      connectionCode: ids.connectionCode,
      branch: 'main',
      message: 'feat(vscode): sync telemetry collector from IDE',
      files: [
        { path: 'src/telemetry.js', content: 'export const collect = () => true;\n' },
        { path: 'README.md', content: '# quantum-mesh-engine\n\nSynced live from **VS Code Extension**.\n' }
      ]
    });
    assert.equal(extPush.status, 201, extPush.text);
    assert.equal(extPush.body.extension.extensionStatus, 'CONNECTED');
    assert.equal(extPush.body.extension.connectedUser.id, ids.contributor);

    const detail = await as('viewer')('GET', `/repositories/${ids.repo}`);
    assert.ok(detail.body.readme.content.includes('Synced live from **VS Code Extension**'));

    const activity = await as('viewer')('GET', `/repositories/${ids.repo}/activity`);
    assert.equal(activity.status, 200);
    const vsCodePush = activity.body.find(
      (a) => a.action === 'PUSH' && a.source === 'VS_CODE' && a.commitMessage?.includes('sync telemetry collector')
    );
    assert.ok(vsCodePush, 'Expected VS_CODE PUSH entry in SyncActivityLog');
    assert.equal(vsCodePush.user.id, ids.contributor);

    const viewerPullEntry = activity.body.find((a) => a.action === 'PULL' && a.user?.id === ids.viewer);
    assert.ok(viewerPullEntry, 'Expected Viewer PULL entry in SyncActivityLog');
  });

  test('Owner can revoke collaborator access and delete a repository', async () => {
    const collabs = (await as('owner')('GET', `/repositories/${ids.repo}/collaborators`)).body;
    const viewerMember = collabs.find((c) => c.userId === ids.viewer);
    const revoked = await as('owner')('DELETE', `/repositories/${ids.repo}/collaborators/${viewerMember.id}`);
    assert.equal(revoked.status, 200);
    assert.equal((await as('viewer')('GET', `/repositories/${ids.repo}`)).status, 404);

    // Create a disposable repo and verify Owner deletion succeeds
    const temp = await as('owner')('POST', '/repositories', { name: 'disposable-repo' });
    assert.equal(temp.status, 201);
    const deleted = await as('owner')('DELETE', `/repositories/${temp.body.id}`);
    assert.equal(deleted.status, 200);
    assert.equal((await as('owner')('GET', `/repositories/${temp.body.id}`)).status, 404);
  });
});
