/**
 * Kyra — task HTTP layer.
 * Controllers translate between the request and the service; all rules live in
 * services/taskService.js.
 */
import * as taskService from '../services/taskService.js';

export const list = async (req, res) => {
  const { status, priority, assigneeId, search } = req.query;
  res.json(await taskService.list(req.projectId, { status, priority, assigneeId, search }));
};

export const detail = async (req, res) => {
  res.json(await taskService.detail(req.task.id));
};

export const create = async (req, res) => {
  const { projectId: _ignored, ...input } = req.body;
  res.status(201).json(await taskService.create(req.actor, req.projectId, input));
};

export const update = async (req, res) => {
  res.json(await taskService.update(req.actor, req.task, req.body));
};

export const changeStatus = async (req, res) => {
  res.json(await taskService.changeStatus(req.actor, req.task, req.body));
};

export const remove = async (req, res) => {
  await taskService.remove(req.actor, req.task);
  res.json({ success: true, message: 'Task deleted' });
};

export const addSubtask = async (req, res) => {
  res.status(201).json(await taskService.addSubtask(req.actor, req.task, req.body.title));
};

export const updateSubtask = async (req, res) => {
  res.json(await taskService.updateSubtask(req.actor, req.task, req.subtask.id, req.body));
};

export const removeSubtask = async (req, res) => {
  await taskService.removeSubtask(req.actor, req.task, req.subtask.id);
  res.json({ success: true });
};

export const addComment = async (req, res) => {
  res.status(201).json(await taskService.addComment(req.actor, req.task, req.body.content));
};

export const linkFile = async (req, res) => {
  res.status(201).json(await taskService.linkFile(req.actor, req.task, req.body.path));
};

export const unlinkFile = async (req, res) => {
  res.json(await taskService.unlinkFile(req.actor, req.task, req.query.path));
};
