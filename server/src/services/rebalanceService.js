/**
 * Kyra — workload rebalancer (human-in-the-loop).
 *
 * suggest() proposes reassignments and writes nothing. Load is open story
 * points per contributor; only work nobody has started (TODO) is moved, and a
 * contributor whose skills appear in the task text is preferred. apply() takes
 * back only the moves an admin kept, and skips any task that changed since.
 */
import prisma from '../prisma.js';
import { CONTRIBUTOR_ROLES } from '../lib/roles.js';
import { badRequest } from '../lib/http.js';
import * as taskService from './taskService.js';

const BALANCED_GAP = 3; // a spread of one medium task or less is left alone
const MAX_MOVES = 20;

function skillHits(task, skills) {
  const text = `${task.title} ${task.description || ''}`.toLowerCase();
  return skills.filter((s) => s.length > 1 && text.includes(s));
}

/** Pure planning step, exported for tests. */
export function plan(members, tasks) {
  const load = new Map(members.map((m) => [m.userId, 0]));
  for (const t of tasks) if (load.has(t.assigneeId)) load.set(t.assigneeId, load.get(t.assigneeId) + t.storyPoints);
  const before = new Map(load);
  const owner = new Map(tasks.map((t) => [t.id, t.assigneeId && load.has(t.assigneeId) ? t.assigneeId : null]));
  const moves = [];
  const byId = new Map(members.map((m) => [m.userId, m]));

  const move = (task, toUserId, reason) => {
    const from = owner.get(task.id);
    if (from) load.set(from, load.get(from) - task.storyPoints);
    load.set(toUserId, load.get(toUserId) + task.storyPoints);
    owner.set(task.id, toUserId);
    moves.push({ taskId: task.id, taskKey: task.key, title: task.title, points: task.storyPoints,
      // The real assignee (possibly a former member), so apply() can confirm nothing changed.
      fromUserId: from ?? task.assigneeId ?? null, toUserId, reason });
  };

  // 1. Unstarted work nobody owns: biggest first, to whoever ends up least loaded (skills count as 3 points).
  const unowned = tasks.filter((t) => t.status === 'TODO' && !owner.get(t.id)).sort((a, b) => b.storyPoints - a.storyPoints);
  for (const task of unowned) {
    if (!members.length || moves.length >= MAX_MOVES) break;
    const best = members
      .map((m) => ({ m, hits: skillHits(task, m.skills), load: load.get(m.userId) }))
      .sort((a, b) => a.load - a.hits.length * 3 - (b.load - b.hits.length * 3))[0];
    move(task, best.m.userId, best.hits.length ? `${task.assigneeId ? 'Owner is no longer a contributor' : 'Unassigned'}; matches ${best.m.name}'s ${best.hits.join(', ')}` : `${task.assigneeId ? 'Owner is no longer a contributor' : 'Unassigned'}; ${best.m.name} has the lightest load`);
  }

  // 2. Even out: shift unstarted work from the heaviest to the lightest while it narrows the gap.
  const moved = new Set(moves.map((m) => m.taskId));
  while (moves.length < MAX_MOVES && members.length > 1) {
    const ranked = [...load.entries()].sort((a, b) => b[1] - a[1]);
    const [heavy, heavyLoad] = ranked[0];
    const [light, lightLoad] = ranked.at(-1);
    const gap = heavyLoad - lightLoad;
    if (gap <= BALANCED_GAP) break;
    const lightSkills = byId.get(light).skills;
    const pick = tasks
      .filter((t) => owner.get(t.id) === heavy && t.status === 'TODO' && !moved.has(t.id) && t.storyPoints < gap)
      .map((t) => ({ t, hits: skillHits(t, lightSkills) }))
      .sort((a, b) => b.hits.length - a.hits.length || Math.abs(a.t.storyPoints - gap / 2) - Math.abs(b.t.storyPoints - gap / 2))[0];
    if (!pick) break;
    moved.add(pick.t.id);
    move(
      pick.t,
      light,
      `${byId.get(heavy).name} has ${heavyLoad} open pts vs ${lightLoad} for ${byId.get(light).name}` +
        (pick.hits.length ? `; matches ${pick.hits.join(', ')}` : '')
    );
  }

  return {
    moves,
    members: members.map((m) => ({ userId: m.userId, name: m.name, before: before.get(m.userId), after: load.get(m.userId) }))
  };
}

export async function suggest(projectId) {
  const active = await prisma.sprint.findFirst({ where: { projectId, status: 'ACTIVE' }, select: { id: true, name: true } });
  const [memberRows, tasks] = await Promise.all([
    prisma.projectMember.findMany({
      where: { projectId, status: 'ACTIVE', role: { in: [...CONTRIBUTOR_ROLES] }, userId: { not: null } },
      select: { userId: true, user: { select: { name: true, skills: { select: { name: true } } } } }
    }),
    prisma.task.findMany({
      where: { projectId, status: { not: 'DONE' }, ...(active ? { sprintId: active.id } : {}) },
      select: { id: true, key: true, title: true, description: true, status: true, storyPoints: true, assigneeId: true }
    })
  ]);
  const members = memberRows.map((m) => ({
    userId: m.userId,
    name: m.user.name,
    skills: m.user.skills.map((s) => s.name.trim().toLowerCase())
  }));
  return { scope: active ? active.name : 'All open work', ...plan(members, tasks) };
}

/** @param {{ taskId: string, fromUserId: string|null, toUserId: string }[]} moves the ones a human kept */
export async function apply(actor, projectId, moves) {
  const applied = [];
  const skipped = [];
  for (const m of moves) {
    const task = await prisma.task.findFirst({
      where: { id: m.taskId, projectId },
      select: { id: true, key: true, projectId: true, assigneeId: true, status: true }
    });
    if (!task) throw badRequest('A suggested task is not part of this project');
    if (task.status !== 'TODO' || task.assigneeId !== (m.fromUserId ?? null)) {
      skipped.push({ taskKey: task.key, reason: 'Changed since the suggestion was made' });
      continue;
    }
    try {
      applied.push(await taskService.update(actor, task, { assigneeId: m.toUserId }));
    } catch (err) {
      // e.g. the new assignee left the project meanwhile: report it, keep going.
      if (err.status !== 400) throw err;
      skipped.push({ taskKey: task.key, reason: err.message });
    }
  }
  return { applied: applied.map((t) => t.key), skipped };
}
