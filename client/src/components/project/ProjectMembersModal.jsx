import React, { useState } from 'react';
import ModalPresence from '../common/ModalPresence';
import { createPortal } from 'react-dom';
import {
  X,
  Users,
  UserPlus,
  Trash2,
  CheckCircle2,
  Copy,
  RefreshCw,
  Send,
  Clock
} from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../api';

import { useProjectPermissions, ROLE_LABELS, normalizeRole } from '../../features/auth/permissions';
import { AdminOnlyHint } from '../../features/auth/Can';

const ROLE_FILTERS = ['OWNER', 'ADMIN', 'DEVELOPER', 'VIEWER'];

export default function ProjectMembersModal({ isOpen, onClose }) {
  const { activeProject, projectMembers, refreshMembers } = useProject();
  const { user: currentUser } = useAuth();
  const perms = useProjectPermissions();
  const canManage = perms.can('members:manage');
  // Admins cannot modify Owners; only Owners can grant Owner.
  const canEditMember = (m) => canManage && (normalizeRole(m.role) !== 'OWNER' || perms.role === 'OWNER');
  const roleOptionDisabled = (r) => r === 'OWNER' && perms.role !== 'OWNER';

  const [email, setEmail] = useState('');
  const [role, setRole] = useState('DEVELOPER');
  const [name, setName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [inviteSuccess, setInviteSuccess] = useState(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [actionError, setActionError] = useState('');

  if (!isOpen || !activeProject) return createPortal(<ModalPresence open={false} />, document.body);

  const handleSendInvite = async (e) => {
    e.preventDefault();
    if (!email.trim()) {
      setActionError('Please provide a valid email address');
      return;
    }

    try {
      setIsSubmitting(true);
      setActionError('');
      const res = await api.addProjectMember(activeProject.id, {
        // Invite by email, or by a registered user's unique User ID
        ...(email.includes('@') ? { email: email.trim().toLowerCase() } : { userId: email.trim() }),
        role,
        name: name.trim(),
        inviterName: currentUser?.name || 'Project Admin'
      });

      setInviteSuccess(res);
      setEmail('');
      setName('');
      refreshMembers();
    } catch (err) {
      setActionError(err.message || 'Failed to send invite');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRoleChange = async (memberId, newRole) => {
    try {
      await api.updateProjectMemberRole(activeProject.id, memberId, newRole);
      refreshMembers();
    } catch (err) {
      console.error('Failed to update role:', err);
    }
  };

  const handleRemoveMember = async (memberId, memberName) => {
    const confirm = window.confirm(`Remove ${memberName || 'this member'} from ${activeProject.title}?`);
    if (!confirm) return;

    try {
      await api.removeProjectMember(activeProject.id, memberId);
      refreshMembers();
    } catch (err) {
      console.error('Failed to remove member:', err);
    }
  };

  const handleResendInvite = async (memberId) => {
    try {
      const res = await api.resendProjectInvite(activeProject.id, memberId, {
        inviterName: currentUser?.name || 'Project Admin'
      });
      alert(`Invitation email resent! Invite link: ${res.inviteUrl}`);
    } catch (err) {
      console.error('Failed to resend invite:', err);
    }
  };

  const handleCopyInviteLink = (link) => {
    if (!link) return;
    navigator.clipboard.writeText(link);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  return createPortal(
    <ModalPresence open>
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-6 bg-black/45 backdrop-blur-md overflow-y-auto animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="glass-modal relative my-auto w-full max-w-2xl rounded-3xl overflow-hidden flex flex-col max-h-[88vh] animate-spring-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="glass-column-header flex items-center justify-between px-6 py-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="glass-badge flex h-9 w-9 items-center justify-center rounded-xl">
              <Users className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100">Project Members & Team</h2>
                <span className="glass-badge rounded px-2 py-0.5 text-[10px] font-mono font-bold">
                  {activeProject.key}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-zinc-400">
                Invite team members via email, manage roles, and collaborate on {activeProject.title}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-600 dark:text-zinc-400 glass-hover hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          <div className="app-card-subtle p-4 sm:p-5">
            <div className="flex items-center gap-2 mb-3">
              <UserPlus className="h-4 w-4 text-kyra-700 dark:text-sky-400" />
              <h3 className="text-xs font-bold text-slate-900 dark:text-zinc-100 uppercase tracking-wider">
                Invite New Member via Email
              </h3>
            </div>

            {canManage ? (
            <form onSubmit={handleSendInvite} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-6">
                  <input
                    type="text"
                    required
                    placeholder="Email or User ID"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="app-input py-2 text-xs"
                  />
                </div>

                <div className="sm:col-span-3">
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="glass-control w-full rounded-xl px-3 py-2 text-xs focus:outline-none font-medium"
                  >
                    {ROLE_FILTERS.map((r) => (
                      <option key={r} value={r} disabled={roleOptionDisabled(r)}>
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="app-btn-primary w-full py-2 text-xs rounded-xl"
                  >
                    <Send className="h-3 w-3" />
                    <span>{isSubmitting ? 'Sending...' : 'Send Invite'}</span>
                  </button>
                </div>
              </div>

              {actionError && (
                <p className="text-[11px] text-kyra-950 dark:text-sky-300 font-semibold">
                  {actionError}
                </p>
              )}

              {inviteSuccess && (
                <div className="glass-card-surface flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl p-3 text-xs text-slate-900 dark:text-zinc-100">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-kyra-700 dark:text-sky-400 shrink-0" />
                    <span>Invite sent to <strong>{inviteSuccess.email}</strong> as <strong>{inviteSuccess.role}</strong>!</span>
                  </div>
                  {inviteSuccess.inviteUrl && (
                    <button
                      type="button"
                      onClick={() => handleCopyInviteLink(inviteSuccess.inviteUrl)}
                      className="app-btn-primary px-2.5 py-1 text-[11px] rounded-lg shrink-0"
                    >
                      <Copy className="h-3 w-3" />
                      <span>{copiedLink ? 'Copied Link!' : 'Copy Invite Link'}</span>
                    </button>
                  )}
                </div>
              )}
            </form>
            ) : (
              <div className="py-2"><AdminOnlyHint label="Only Owners & Admins can invite members" /></div>
            )}
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between border-b glass-divider pb-2">
              <h3 className="text-xs font-bold text-slate-900 dark:text-zinc-100 uppercase tracking-wider">
                Project Roster ({projectMembers.length})
              </h3>
              <div className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-zinc-400 font-medium">
                <span>{projectMembers.filter((m) => m.status === 'ACTIVE').length} Active</span>
                <span>&bull;</span>
                <span>{projectMembers.filter((m) => m.status === 'INVITED').length} Pending</span>
              </div>
            </div>

            <div className="space-y-2">
              {projectMembers.map((member) => (
                <div
                  key={member.id}
                  className="glass-card-surface flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl p-3 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <img
                        src={member.avatar}
                        alt={member.name}
                        className="h-9 w-9 rounded-xl object-cover ring-1 ring-white/80 dark:ring-white/20"
                      />
                      <span
                        className={`absolute -bottom-1 -right-1 h-3 w-3 rounded-full ring-2 ring-white dark:ring-zinc-900 ${
                          member.status === 'ACTIVE' ? 'bg-sky-500' : 'bg-kyra-300 dark:bg-zinc-500'
                        }`}
                        title={member.status === 'ACTIVE' ? 'Active Member' : 'Pending Invite'}
                      />
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 dark:text-zinc-100 truncate">
                          {member.name}
                        </span>
                        {canManage && member.status === 'INVITED' && (
                          <span className="glass-badge inline-flex items-center gap-1 rounded px-1.5 py-0.2 text-[9px] font-bold">
                            <Clock className="h-2.5 w-2.5" />
                            Pending
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-zinc-400 truncate">
                        {member.email}
                      </p>
                      {member.userId && (
                        <p className="font-mono text-[10px] text-slate-600 dark:text-zinc-400 truncate" title="Unique User ID">ID: {member.userId}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={member.projectRole || normalizeRole(member.role)}
                      onChange={(e) => handleRoleChange(member.id, e.target.value)}
                      disabled={!canEditMember(member)}
                      title={canEditMember(member) ? 'Change project role' : 'Only Owners & Admins can change roles'}
                      className="glass-control rounded-lg px-2.5 py-1 text-xs focus:outline-none font-medium"
                    >
                      {ROLE_FILTERS.map((r) => (
                        <option key={r} value={r} disabled={roleOptionDisabled(r)}>
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>

                    {canManage && member.status === 'INVITED' && (
                      <button
                        type="button"
                        onClick={() => handleResendInvite(member.id)}
                        className="glass-control rounded-lg p-1.5 text-slate-600 dark:text-zinc-300 hover:text-kyra-800 dark:hover:text-sky-300"
                        title="Resend invitation email"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                      </button>
                    )}

                    {canEditMember(member) && (
                    <button
                      type="button"
                      onClick={() => handleRemoveMember(member.id, member.name)}
                      className="glass-control rounded-lg p-1.5 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                      title="Remove member from project"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="glass-column-header flex items-center justify-between border-t glass-divider px-6 py-3.5 shrink-0">
          <span className="text-[11px] text-slate-600 dark:text-zinc-400">
            Members can view project boards, contribute code commits, and collaborate in team chat.
          </span>

          <button
            type="button"
            onClick={onClose}
            className="app-btn-primary rounded-xl px-5 py-2 text-xs"
          >
            Done
          </button>
        </div>
      </div>
    </div>
    </ModalPresence>,
    document.body
  );
}
