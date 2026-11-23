/**
 * Kyra — Copilot chat.
 *
 * The context handed to the model is assembled SERVER-SIDE from what the caller
 * is actually a member of. The client sends ids, never context, so it cannot
 * make the assistant read another project's tasks or another user's details.
 */
import prisma from '../prisma.js';
import { publicUser } from '../lib/selects.js';
import { notFound } from '../lib/http.js';
import { findMembership } from '../middleware/project.js';
import { generateAiChatResponse } from './aiService.js';

async function buildContext(user, projectId, taskId) {
  const context = { activeUser: { id: user.id, name: user.name } };
  if (!projectId) return context;

  const membership = await findMembership(projectId, user.id);
  if (!membership) throw notFound('Project not found');

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { title: true, key: true }
  });
  context.projectName = project?.title;
  context.projectKey = project?.key;
  context.role = membership.role;

  if (taskId) {
    const task = await prisma.task.findFirst({
      where: { id: taskId, projectId },
      select: {
        key: true,
        title: true,
        description: true,
        status: true,
        priority: true,
        type: true,
        storyPoints: true,
        assignee: publicUser
      }
    });
    if (task) context.currentTask = task;
  }
  return context;
}

export async function chat(user, { message, projectId, taskId }, aiConfig) {
  const context = await buildContext(user, projectId, taskId);
  const reply = await generateAiChatResponse({ message, context, ...aiConfig });
  return { reply, provider: aiConfig.provider, isLive: true };
}
