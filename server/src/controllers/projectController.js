/**
 * Kyra — project and membership HTTP layer.
 */
import * as projectService from '../services/projectService.js';
import * as memberService from '../services/memberService.js';

export const list = async (req, res) => {
  res.json(await projectService.listForUser(req.user.id));
};

export const detail = async (req, res) => {
  res.json(await projectService.detail(req.actor, req.projectId));
};

export const permissions = async (req, res) => {
  res.json(projectService.permissions(req.actor, req.projectId));
};

export const create = async (req, res) => {
  res.status(201).json(await projectService.create({ user: req.user }, req.body));
};

export const update = async (req, res) => {
  res.json(await projectService.update(req.projectId, req.body));
};

export const remove = async (req, res) => {
  await projectService.remove(req.projectId);
  res.json({ success: true, message: 'Project deleted' });
};

export const timeline = async (req, res) => {
  res.json(await projectService.timeline(req.projectId));
};

export const activity = async (req, res) => {
  res.json(await projectService.activity(req.projectId));
};

// ── Members ──────────────────────────────────────────────────────────────────

export const listMembers = async (req, res) => {
  res.json(await memberService.list(req.actor, req.projectId));
};

export const addMember = async (req, res) => {
  res.status(201).json(await memberService.add(req.actor, req.projectId, req.body));
};

export const changeMemberRole = async (req, res) => {
  res.json(await memberService.changeRole(req.actor, req.projectId, req.params.memberId, req.body.role));
};

export const removeMember = async (req, res) => {
  await memberService.remove(req.actor, req.projectId, req.params.memberId);
  res.json({ message: 'Member removed from project successfully' });
};

export const resendInvite = async (req, res) => {
  res.json(await memberService.resendInvite(req.actor, req.projectId, req.params.memberId));
};
