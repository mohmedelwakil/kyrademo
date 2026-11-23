/**
 * Kyra — repository file HTTP layer.
 */
import * as repoService from '../services/repoService.js';

export const list = async (req, res) => {
  res.json(await repoService.list(req.projectId));
};

export const read = async (req, res) => {
  res.json(await repoService.read(req.projectId, req.query.path));
};

export const save = async (req, res) => {
  res.json(await repoService.save(req.projectId, req.body));
};

export const remove = async (req, res) => {
  res.json(await repoService.remove(req.projectId, req.query.path));
};

export const upload = async (req, res) => {
  res.status(201).json(await repoService.upload(req.projectId, req.files || [], req.body.folderPath));
};

export const importWorkspace = async (req, res) => {
  res.status(201).json(await repoService.importWorkspace(req.actor, req.projectId, req.body));
};
