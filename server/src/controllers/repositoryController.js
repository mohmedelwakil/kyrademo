/**
 * Kyra — GitHub-style Repositories HTTP controller.
 */
import * as repositoryService from '../services/repositoryService.js';
import * as branchService from '../services/branchService.js';
import * as extensionService from '../services/extensionService.js';
import { detectRequestSource } from '../services/syncActivityService.js';
import { can } from '../lib/roles.js';
import { forbidden } from '../lib/http.js';

export const list = async (req, res) => {
  const { filter, search } = req.validatedQuery || req.query;
  res.json(await repositoryService.listForUser(req.user, { filter, search }));
};

export const create = async (req, res) => {
  res.status(201).json(await repositoryService.createRepository({ user: req.user }, req.body));
};

export const acceptInvite = async (req, res) => {
  res.json(await repositoryService.acceptInvitation(req.user, req.params.id));
};

export const declineInvite = async (req, res) => {
  res.json(await repositoryService.declineInvitation(req.user, req.params.id));
};

export const detail = async (req, res) => {
  const { branch } = req.validatedQuery || req.query;
  res.json(await repositoryService.detail(req.actor, req.projectId, { branch }));
};

export const update = async (req, res) => {
  res.json(await repositoryService.updateRepository(req.actor, req.projectId, req.body));
};

export const remove = async (req, res) => {
  res.json(await repositoryService.deleteRepository(req.actor, req.projectId));
};

// ── Code & Files ─────────────────────────────────────────────────────────────

export const listFiles = async (req, res) => {
  const { branch } = req.validatedQuery || req.query;
  res.json(await repositoryService.listFiles(req.projectId, { branch }));
};

export const readFile = async (req, res) => {
  const { path, branch } = req.validatedQuery || req.query;
  res.json(await repositoryService.readFile(req.projectId, { path, branch }));
};

export const saveFile = async (req, res) => {
  res.json(
    await repositoryService.saveFile(req.actor, req.projectId, req.body, {
      source: detectRequestSource(req)
    })
  );
};

export const removeFile = async (req, res) => {
  const { path } = req.validatedQuery || req.query;
  res.json(
    await repositoryService.removeFile(req.actor, req.projectId, { path }, {
      source: detectRequestSource(req)
    })
  );
};

// ── Branches ─────────────────────────────────────────────────────────────────

export const createBranch = async (req, res) => {
  res.status(201).json(await branchService.createBranch(req.actor, req.projectId, req.body));
};

// ── Push / Pull & Extension Sync ─────────────────────────────────────────────

export const pull = async (req, res) => {
  res.json(
    await repositoryService.pull(req.actor, req.projectId, req.body || {}, {
      source: detectRequestSource(req)
    })
  );
};

export const push = async (req, res) => {
  res.status(201).json(
    await repositoryService.push(req.actor, req.projectId, req.body, {
      source: detectRequestSource(req)
    })
  );
};

export const syncAction = async (req, res) => {
  const action = String(req.body.action || '').toUpperCase();
  const source = req.body.source || detectRequestSource(req);
  if (action === 'PULL') {
    if (!can(req.membership.role, 'repo:pull')) {
      throw forbidden('Your repository role does not permit pulling code');
    }
    return res.json(await repositoryService.pull(req.actor, req.projectId, req.body, { source }));
  }
  if (!can(req.membership.role, 'repo:push')) {
    throw forbidden('Read-only Viewers cannot push changes to this repository');
  }
  return res.status(201).json(await repositoryService.push(req.actor, req.projectId, req.body, { source }));
};

export const regenerateSyncCode = async (req, res) => {
  res.json(await extensionService.regenerateCode(req.projectId));
};

// ── Pull Requests & Activity ─────────────────────────────────────────────────

export const listPullRequests = async (req, res) => {
  const { status } = req.validatedQuery || req.query;
  res.json(await repositoryService.listPullRequests(req.projectId, { status }));
};

export const getPullRequest = async (req, res) => {
  res.json(await repositoryService.getPullRequestDetail(req.projectId, req.params.prId));
};

export const createPullRequest = async (req, res) => {
  res.status(201).json(await repositoryService.createPullRequest(req.actor, req.projectId, req.body));
};

export const mergePullRequest = async (req, res) => {
  res.json(await repositoryService.mergePullRequest(req.actor, req.projectId, req.params.prId, req.body));
};

export const closePullRequest = async (req, res) => {
  res.json(await repositoryService.closePullRequest(req.actor, req.projectId, req.params.prId));
};

export const listActivity = async (req, res) => {
  const { limit, action } = req.validatedQuery || req.query;
  res.json(await repositoryService.listSyncActivity(req.projectId, { limit, action }));
};

// ── Collaborators & Access ───────────────────────────────────────────────────

export const listCollaborators = async (req, res) => {
  res.json(await repositoryService.listCollaborators(req.actor, req.projectId));
};

export const inviteCollaborator = async (req, res) => {
  res.status(201).json(await repositoryService.inviteCollaborator(req.actor, req.projectId, req.body));
};

export const updateCollaboratorRole = async (req, res) => {
  res.json(
    await repositoryService.changeCollaboratorRole(
      req.actor,
      req.projectId,
      req.params.memberId,
      req.body.role
    )
  );
};

export const removeCollaborator = async (req, res) => {
  res.json(await repositoryService.removeCollaborator(req.actor, req.projectId, req.params.memberId));
};
