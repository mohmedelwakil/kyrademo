/**
 * Kyra — project membership and role changes.
 *
 * Guard rails enforced here:
 *  - only an OWNER may grant OWNER, or modify/remove an existing OWNER;
 *  - a project must always keep at least one OWNER or ADMIN;
 *  - invite links are credentials, so only admins ever see them.
 */
import * as projects from '../repositories/projectRepository.js';
import * as users from '../repositories/userRepository.js';
import { emailService } from './emailService.js';
import { ROLES, ROLE_LABELS, ROLE_RANK, normalizeRole, roleLabel, permissionsFor } from '../lib/roles.js';
import { badRequest, forbidden, notFound, conflict } from '../lib/http.js';
import { realtime } from '../realtime/bus.js';
import { notify } from './notificationService.js';

export function formatMember(m, projectKey) {
  const displayName = m.user?.name || m.name || m.email.split('@')[0];
  const avatar = m.user?.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(displayName)}`;
  return {
    id: m.id,
    projectId: m.projectId,
    userId: m.userId,
    email: m.email,
    name: displayName,
    avatar,
    role: roleLabel(m.role),
    projectRole: normalizeRole(m.role),
    title: m.user?.role || null,
    specialization: m.user?.specialization ?? null,
    status: m.status,
    inviteUrl: m.inviteToken && projectKey ? emailService.buildInviteUrl(m.inviteToken, projectKey, m.email) : null,
    invitedAt: m.invitedAt,
    joinedAt: m.joinedAt,
    organization: m.user?.organization || 'University / Startup'
  };
}

export async function list(actor, projectId) {
  const project = await projects.findSummary(projectId);
  const members = await projects.listMembers(projectId);
  const isAdmin = permissionsFor(actor.membership.role).includes('members:manage');

  return members.map((m) => {
    const formatted = formatMember(m, isAdmin ? project.key : null);
    if (!isAdmin) delete formatted.inviteUrl;
    return formatted;
  });
}

/**
 * Refuse a change that would strip a project of its last administrator, or that
 * an ADMIN is not senior enough to make.
 * @param {string|undefined} nextRole undefined means "removing this member"
 */
async function assertCanModify(actor, projectId, target, nextRole) {
  const actorRole = actor.membership.role;
  const targetRole = normalizeRole(target.role);

  if (targetRole === ROLES.OWNER && actorRole !== ROLES.OWNER) {
    throw forbidden('Only a Project Owner can modify another Owner');
  }
  if (nextRole === ROLES.OWNER && actorRole !== ROLES.OWNER) {
    throw forbidden('Only a Project Owner can grant the Owner role');
  }

  const losesAdmin = ROLE_RANK[targetRole] >= ROLE_RANK.ADMIN && (nextRole === undefined || ROLE_RANK[nextRole] < ROLE_RANK.ADMIN);
  if (losesAdmin) {
    const others = (await projects.listMemberRoles(projectId)).filter(
      (m) => m.id !== target.id && ROLE_RANK[normalizeRole(m.role)] >= ROLE_RANK.ADMIN
    );
    if (others.length === 0) throw badRequest('A project must keep at least one Owner or Admin');
  }
}

async function loadTarget(projectId, memberId) {
  const member = await projects.findMember(memberId, projectId);
  if (!member) throw notFound('Member not found in this project');
  return member;
}

/** Invite by email, or add a registered user straight away by their User ID. */
export async function add(actor, projectId, { email, userId, name, role = ROLES.DEVELOPER }) {
  if (role === ROLES.OWNER && actor.membership.role !== ROLES.OWNER) {
    throw forbidden('Only a Project Owner can grant the Owner role');
  }
  const project = await projects.findSummary(projectId);

  let user = null;
  if (userId) {
    user = await users.findById(userId);
    if (!user) throw notFound('No user exists with that User ID');
  } else {
    user = await users.findByEmail(email);
  }
  const cleanEmail = (user?.email || email).toLowerCase();

  if (await projects.findExistingMember(projectId, { email: cleanEmail, userId: user?.id })) {
    throw conflict('This member is already part of the project');
  }

  const inviteToken = user ? null : emailService.generateInviteToken();
  const created = await projects.createMember({
    projectId,
    userId: user?.id ?? null,
    email: cleanEmail,
    name: name || user?.name || cleanEmail.split('@')[0],
    role,
    status: user ? 'ACTIVE' : 'INVITED',
    inviteToken,
    joinedAt: user ? new Date() : null
  });

  await emailService.sendProjectInviteEmail({
    toEmail: cleanEmail,
    inviterName: actor.user.name,
    projectTitle: project.title,
    projectKey: project.key,
    role: ROLE_LABELS[role],
    inviteToken
  });

  const formatted = formatMember(created, project.key);
  realtime().toProject(projectId, 'member:added', formatted);
  if (user) {
    await notify([user.id], {
      type: 'ROLE_CHANGED',
      title: `You were added to ${project.title}`,
      body: `Role: ${ROLE_LABELS[role]}`,
      projectId
    }, actor.user.id);
  }
  return formatted;
}

export async function changeRole(actor, projectId, memberId, nextRole) {
  const target = await loadTarget(projectId, memberId);
  await assertCanModify(actor, projectId, target, nextRole);

  const updated = await projects.updateMember(target.id, { role: nextRole });
  const formatted = formatMember(updated, null);

  realtime().toProject(projectId, 'member:role_changed', formatted);
  if (updated.userId) {
    await notify([updated.userId], {
      type: 'ROLE_CHANGED',
      title: 'Your project role changed',
      body: `You are now ${ROLE_LABELS[nextRole]}`,
      projectId
    }, actor.user.id);
  }
  return formatted;
}

export async function remove(actor, projectId, memberId) {
  const target = await loadTarget(projectId, memberId);
  await assertCanModify(actor, projectId, target, undefined);
  await projects.removeMember(target.id);

  realtime().toProject(projectId, 'member:removed', { memberId: target.id, userId: target.userId });
  // Drop the removed user's sockets so they stop receiving this project's events.
  realtime().evictUser(target.userId, projectId);
}

export async function resendInvite(actor, projectId, memberId) {
  const target = await loadTarget(projectId, memberId);
  if (target.status !== 'INVITED') throw badRequest('This member has already joined');

  const project = await projects.findSummary(projectId);
  const token = target.inviteToken || emailService.generateInviteToken();
  if (!target.inviteToken) await projects.updateMember(target.id, { inviteToken: token });

  const result = await emailService.sendProjectInviteEmail({
    toEmail: target.email,
    inviterName: actor.user.name,
    projectTitle: project.title,
    projectKey: project.key,
    role: roleLabel(target.role),
    inviteToken: token
  });
  return { message: 'Invitation email resent successfully', inviteUrl: result.inviteUrl };
}
