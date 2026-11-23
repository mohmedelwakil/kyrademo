/**
 * Kyra — human-in-the-loop AI task decomposition.
 *
 * Generation is a PREVIEW and never touches the database. Only an explicit
 * approval by an Owner/Admin persists tasks, and it persists exactly the items
 * the human reviewed — the suggestion is not regenerated at approval time.
 */
import prisma from '../prisma.js';
import * as taskRepo from '../repositories/taskRepository.js';
import * as projectRepo from '../repositories/projectRepository.js';
import { breakDownFeatureWithAi } from './aiService.js';
import { snapStoryPoints } from '../lib/taskRules.js';
import { badRequest } from '../lib/http.js';
import { serializeTasks } from '../lib/serialize.js';
import { realtime } from '../realtime/bus.js';
import { notify } from './notificationService.js';

export async function preview(projectId, featureDescription, aiConfig) {
  const project = await projectRepo.findSummary(projectId);
  const generated = await breakDownFeatureWithAi({
    featureDescription,
    projectKey: project.key,
    ...aiConfig
  });
  return {
    tasks: (generated || []).map((t) => ({ ...t, aiGenerated: true, approvalStatus: 'PENDING' })),
    autoCreated: false
  };
}

async function assertAssignable(projectId, userId) {
  if (!userId) return;
  if (!(await taskRepo.isActiveMember(projectId, userId))) {
    throw badRequest('Assignee must be an active member of this project');
  }
}

export async function approve(actor, projectId, { tasks, defaultAssigneeId }) {
  const assigneeIds = new Set([defaultAssigneeId, ...tasks.map((t) => t.assigneeId)].filter(Boolean));
  for (const id of assigneeIds) await assertAssignable(projectId, id);

  const created = await prisma.$transaction(
    async (tx) => {
      const project = await tx.project.findUnique({ where: { id: projectId }, select: { id: true, key: true } });
      // One key scan for the whole batch rather than one per task.
      const keys = await taskRepo.allocateKeys(project, tasks.length, tx);

      const out = [];
      for (const [i, item] of tasks.entries()) {
        out.push(
          await taskRepo.create(
            {
              key: keys[i],
              title: item.title,
              description: item.description || '',
              priority: item.priority,
              type: item.type,
              status: 'TODO',
              storyPoints: snapStoryPoints(item.storyPoints),
              projectId,
              assigneeId: item.assigneeId || defaultAssigneeId || null,
              subtasks: {
                create: item.subtasks.map((st) => ({ title: typeof st === 'string' ? st : st.title, completed: false }))
              }
            },
            tx
          )
        );
      }
      return out;
    },
    { timeout: 20000 }
  );

  const payload = serializeTasks(created);
  realtime().toProject(projectId, 'tasks:bulk_created', payload);
  for (const task of created) {
    if (task.assigneeId && task.assigneeId !== actor.user.id) {
      await notify([task.assigneeId], {
        type: 'TASK_ASSIGNED',
        title: `You were assigned ${task.key}`,
        body: task.title,
        entityId: task.id,
        projectId
      }, actor.user.id);
    }
  }
  return { tasks: payload, autoCreated: true };
}
