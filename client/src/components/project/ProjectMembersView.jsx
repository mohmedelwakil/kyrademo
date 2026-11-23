import React, { useState } from 'react';
import {
  Users,
  Mail,
  Trash2,
  CheckCircle2,
  Copy,
  RefreshCw,
  Send,
  Clock,
  Search,
  Filter,
  Check
} from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../api';

import { useProjectPermissions, ROLE_LABELS, normalizeRole } from '../../features/auth/permissions';
import { AdminOnlyHint } from '../../features/auth/Can';

const ROLE_FILTERS = ['OWNER', 'ADMIN', 'DEVELOPER', 'VIEWER'];

export default function ProjectMembersView() {
  const {
    activeProject,
    projectMembers,
    refreshMembers,
    loadingMembers,
    tasks
  } = useProject();
  const { user: currentUser } = useAuth();
  const perms = useProjectPermissions();
  const canManage = perms.can('members:manage');
  // Admins cannot modify Owners; only Owners can grant Owner.
  const canEditMember = (m) => canManage && (normalizeRole(m.role) !== 'OWNER' || perms.role === 'OWNER');
  const roleOptionDisabled = (r) => r === 'OWNER' && perms.role !== 'OWNER';

  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState('DEVELOPER');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [inviteSuccess, setInviteSuccess] = useState(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [actionError, setActionError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const handleSendInvite = async (e) => {
    e.preventDefault();
    if (!email.trim()) {
      setActionError('Please enter a valid email address');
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
      setRole('DEVELOPER');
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
      console.error('Failed to update member role:', err);
    }
  };

  const handleRemoveMember = async (memberId, memberName) => {
    const confirm = window.confirm(
      `Remove ${memberName || 'this collaborator'} from ${activeProject?.title}?`
    );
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
      alert(`Invitation email resent! Direct invite link: ${res.inviteUrl}`);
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

  const filteredMembers = projectMembers.filter((member) => {
    const matchesSearch =
      member.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      member.email.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesRole = roleFilter === 'ALL' || (member.projectRole || normalizeRole(member.role)) === roleFilter;
    const matchesStatus = statusFilter === 'ALL' || member.status === statusFilter;
    return matchesSearch && matchesRole && matchesStatus;
  });

  const activeCount = projectMembers.filter((m) => m.status === 'ACTIVE').length;
  const pendingCount = projectMembers.filter((m) => m.status === 'INVITED').length;

  return (
    <div className="flex h-full flex-col p-4 sm:p-6 space-y-6 overflow-y-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b glass-divider pb-5">
        <div className="flex items-center gap-2.5">
          <div className="glass-badge flex h-9 w-9 items-center justify-center rounded-xl">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-slate-900 dark:text-zinc-100">
                Team Members & Collaborators
              </h1>
              <span className="glass-badge rounded px-2 py-0.5 text-xs font-mono font-bold">
                {activeProject?.key}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
              Manage roles, invite project members via email, and collaborate on {activeProject?.title}.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => refreshMembers()}
            disabled={loadingMembers}
            className="glass-control flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingMembers ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-card-surface rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600 dark:text-zinc-400 uppercase tracking-wider">
              Total Team Size
            </span>
            <div className="glass-badge rounded-lg p-2">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-zinc-100">
              {projectMembers.length}
            </span>
            <span className="text-xs text-slate-600 dark:text-zinc-400">members total</span>
          </div>
        </div>

        <div className="glass-card-surface rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-kyra-800 dark:text-sky-300 uppercase tracking-wider">
              Active Collaborators
            </span>
            <div className="glass-badge rounded-lg p-2">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-kyra-800 dark:text-sky-300">
              {activeCount}
            </span>
            <span className="text-xs text-slate-600 dark:text-zinc-400">joined & active</span>
          </div>
        </div>

        <div className="glass-card-surface rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 dark:text-zinc-300 uppercase tracking-wider">
              Pending Invites
            </span>
            <div className="glass-subpanel rounded-lg p-2 text-slate-700 dark:text-zinc-300">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-zinc-100">
              {pendingCount}
            </span>
            <span className="text-xs text-slate-600 dark:text-zinc-400">awaiting acceptance</span>
          </div>
        </div>
      </div>

      <div className="glass-column rounded-2xl p-5 sm:p-6">
        <div className="flex items-center gap-2.5 mb-4">
          <div className="glass-badge rounded-lg p-1.5">
            <Mail className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
              Invite New Team Member via Email
            </h2>
            <p className="text-xs text-slate-600 dark:text-zinc-400">
              kyraAI generates an instant workspace invite link and sends an email to your teammate.
            </p>
          </div>
        </div>

        {canManage ? (
        <form onSubmit={handleSendInvite} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                Collaborator Email <span className="text-kyra-700 dark:text-sky-400">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="Email or User ID"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="app-input py-2.5 text-xs"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                Full Name (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Alex Johnson"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="app-input py-2.5 text-xs"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                Project Role
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="glass-control w-full rounded-xl px-3.5 py-2.5 text-xs focus:outline-none font-medium"
              >
                {ROLE_FILTERS.map((r) => (
                  <option key={r} value={r} disabled={roleOptionDisabled(r)}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 flex items-end">
              <button
                type="submit"
                disabled={isSubmitting}
                className="app-btn-primary w-full py-2.5 text-xs rounded-xl"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{isSubmitting ? 'Sending...' : 'Send Invite'}</span>
              </button>
            </div>
          </div>

          {actionError && (
            <p className="text-xs text-kyra-950 dark:text-sky-300 font-semibold">
              {actionError}
            </p>
          )}

          {inviteSuccess && (
            <div className="glass-card-surface flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl p-3.5 text-xs text-slate-900 dark:text-zinc-100">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-kyra-700 dark:text-sky-400 shrink-0" />
                <div>
                  <span>
                    Invitation email successfully sent to <strong>{inviteSuccess.email}</strong> as{' '}
                    <strong>{inviteSuccess.role}</strong>!
                  </span>
                  <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">
                    Your colleague can join immediately via the email button or using the link below:
                  </p>
                </div>
              </div>

              {inviteSuccess.inviteUrl && (
                <button
                  type="button"
                  onClick={() => handleCopyInviteLink(inviteSuccess.inviteUrl)}
                  className="app-btn-primary px-3 py-1.5 text-xs rounded-lg shrink-0 self-start sm:self-center"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>{copiedLink ? 'Link Copied!' : 'Copy Invite Link'}</span>
                </button>
              )}
            </div>
          )}
        </form>
        ) : (
          <div className="py-2"><AdminOnlyHint label="Only Owners & Admins can invite members" /></div>
        )}
      </div>

      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-600 dark:text-zinc-400" />
            <input
              type="text"
              placeholder="Search members by name or email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="app-input pl-9 pr-3.5 py-2 text-xs"
            />
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5 text-xs">
              <Filter className="h-3.5 w-3.5 text-slate-600 dark:text-zinc-400" />
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="glass-control rounded-xl px-3 py-1.5 text-xs focus:outline-none"
              >
                <option value="ALL">All Roles</option>
                {ROLE_FILTERS.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="glass-control rounded-xl px-3 py-1.5 text-xs focus:outline-none"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active Only</option>
              <option value="INVITED">Pending Only</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredMembers.map((member) => {
            const memberTasksCount = tasks.filter(
              (t) => t.assigneeId === member.userId || t.assignee?.email === member.email
            ).length;

            return (
              <div
                key={member.id}
                className="glass-card-surface rounded-2xl p-4 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="relative">
                        <img
                          src={member.avatar}
                          alt={member.name}
                          className="h-11 w-11 rounded-xl object-cover ring-1 ring-white/80 dark:ring-white/20"
                        />
                        <span
                          className={`absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full ring-2 ring-white dark:ring-zinc-900 ${
                            member.status === 'ACTIVE' ? 'bg-sky-500' : 'bg-kyra-300 dark:bg-zinc-500'
                          }`}
                          title={member.status === 'ACTIVE' ? 'Active Member' : 'Pending Invite'}
                        />
                      </div>

                      <div className="min-w-0">
                        <h3 className="font-bold text-xs text-slate-900 dark:text-zinc-100 truncate">
                          {member.name}
                        </h3>
                        <p className="text-[11px] text-slate-600 dark:text-zinc-400 truncate">
                          {member.email}
                        </p>
                        {member.userId && (
                          <p className="font-mono text-[10px] text-slate-600 dark:text-zinc-400 truncate" title="Unique User ID">ID: {member.userId}</p>
                        )}
                      </div>
                    </div>

                    <div>
                      {member.status === 'ACTIVE' ? (
                        <span className="glass-badge inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold">
                          <Check className="h-2.5 w-2.5" />
                          Active
                        </span>
                      ) : (
                        <span className="glass-subpanel inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:text-zinc-300">
                          <Clock className="h-2.5 w-2.5" />
                          Invited
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between text-xs pt-3 border-t glass-divider">
                    <span className="text-[11px] text-slate-600 dark:text-zinc-400">Assigned Role:</span>
                    <select
                      value={member.projectRole || normalizeRole(member.role)}
                      onChange={(e) => handleRoleChange(member.id, e.target.value)}
                      disabled={!canEditMember(member)}
                      title={canEditMember(member) ? 'Change project role' : 'Only Owners & Admins can change roles'}
                      className="glass-control rounded-lg px-2 py-1 text-xs focus:outline-none font-semibold"
                    >
                      {ROLE_FILTERS.map((r) => (
                        <option key={r} value={r} disabled={roleOptionDisabled(r)}>
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-600 dark:text-zinc-400">
                    <span>Assigned Tasks:</span>
                    <span className="font-semibold text-slate-900 dark:text-zinc-100">
                      {memberTasksCount} tasks
                    </span>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t glass-divider flex items-center justify-between">
                  <div>
                    {canManage && member.status === 'INVITED' && (
                      <button
                        type="button"
                        onClick={() => handleResendInvite(member.id)}
                        className="flex items-center gap-1 text-[11px] font-semibold text-kyra-700 dark:text-sky-400 hover:underline"
                        title="Resend invitation email"
                      >
                        <RefreshCw className="h-3 w-3" />
                        <span>Resend Email</span>
                      </button>
                    )}
                  </div>

                  {canEditMember(member) && (
                  <button
                    type="button"
                    onClick={() => handleRemoveMember(member.id, member.name)}
                    className="flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                    title="Remove from project"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Remove</span>
                  </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {filteredMembers.length === 0 && (
          <div className="glass-subpanel rounded-2xl border-dashed p-8 text-center">
            <Users className="h-8 w-8 text-slate-600 dark:text-zinc-400 mx-auto mb-2" />
            <p className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
              No project members found matching your search.
            </p>
            <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-1">
              Try adjusting your role or status filter, or invite a new collaborator above.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
