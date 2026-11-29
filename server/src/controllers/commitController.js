/**
 * Kyra — commit HTTP layer.
 */
import * as commitService from '../services/commitService.js';
import { detectRequestSource } from '../services/syncActivityService.js';

export const list = async (req, res) => {
  const { taskId, branch, limit } = req.query;
  res.json(await commitService.list(req.projectId, { taskId, branch, limit }));
};

export const listBranches = async (req, res) => {
  res.json(await commitService.listBranches(req.projectId));
};

export const detail = async (req, res) => {
  res.json(await commitService.detail(req.commit.id));
};

export const create = async (req, res) => {
  const { projectId: _ignored, ...input } = req.body;
  res.status(201).json(await commitService.create(req.actor, req.projectId, input, { source: detectRequestSource(req) }));
};
