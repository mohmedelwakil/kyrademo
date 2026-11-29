import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Users,
  UserPlus,
  Shield,
  Trash2,
  Save,
  Lock,
  Globe,
  CheckCircle2,
  Clock,
  AlertTriangle,
  X
} from 'lucide-react';
import { api } from '../../../api';
import { useAuth } from '../../../context/AuthContext';
import { useWorkspace } from '../../../context/ProjectContext';
import { normalizeRole, REPO_ROLE_LABELS } from '../../../features/auth/permissions';
import RoleBadge, { formatRelativeTime } from '../shared/RoleBadge';

const ROLE_DESCRIPTIONS = {
  OWNER: 'Full control including repository deletion, role changes, and pairing code rotation.',
  ADMIN: 'Maintainer: can edit files, push/pull, review & merge PRs, and manage collaborators.',
  DEVELOPER: 'Contributor: can pull, push, edit files, create branches, and open Pull Requests.',
  VIEWER: 'Read-only: can browse files, read README.md, inspect PRs/activity, and pull code.'
};

export default function RepoCollaboratorsTab({
  repository,
  refreshSignal = 0,
  onRepositoryUpdated,
  onRepositoryDeleted
}) {
  const { user: currentUser } = useAuth();
  const { users: knownUsers } = useWorkspace();

  const perms = useMemo(() => new Set(repository?.permissions || []), [repository?.permissions]);
  const myRole = normalizeRole(repository?.myRole);
  const canManageCollaborators = perms.has('repo:collaborators:manage');
  const canManageSettings = perms.has('repo:settings:manage');
  const canDeleteRepo = perms.has('repo:delete');

  const [collaborators, setCollaborators] = useState([]);
  const [loading, setLoading] = useState(true);

  // Invite form
  const [identifier, setIdentifier] = useState('');
  const [inviteRole, setInviteRole] = useState('DEVELOPER');
  const [directAdd, setDirectAdd] = useState(false);
  const [inviting, setInviting] = useState(false);

  // Repository general settings form
  const [repoName, setRepoName] = useState(repository?.name || '');
  const [description, setDescription] = useState(repository?.description || '');
  const [visibility, setVisibility] = useState(repository?.visibility || 'PUBLIC');
  const [savingSettings, setSavingSettings] = useState(false);

  // Delete confirmation (Owner only)
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);

  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setRepoName(repository?.name || '');
    setDescription(repository?.description || '');
    setVisibility(repository?.visibility || 'PUBLIC');
  }, [repository?.id, repository?.name, repository?.description, repository?.visibility]);

  const loadCollaborators = useCallback(async () => {
    if (!repository?.id) return;
    try {
      setLoading(true);
      const list = await api.getRepositoryCollaborators(repository.id);
      setCollaborators(list);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load collaborators');
    } finally {
      setLoading(false);
    }
  }, [repository?.id]);

  useEffect(() => {
    loadCollaborators();
  }, [loadCollaborators, refreshSignal]);

  const canModifyTarget = (member) => {
    if (!canManageCollaborators) return false;
    const targetRole = normalizeRole(member.role);
    if (targetRole === 'OWNER' && myRole !== 'OWNER') return false;
    return true;
  };

  const handleInvite = async (e) => {
    e.preventDefault();
    if (!canManageCollaborators || !identifier.trim()) return;
    try {
      setInviting(true);
      setErrorMsg('');
      setFeedback('');
      const added = await api.inviteRepositoryCollaborator(repository.id, {
        identifier: identifier.trim(),
        role: inviteRole,
        directAdd
      });
      setIdentifier('');
      setFeedback(
        added.status === 'ACTIVE'
          ? `${added.name} was added as ${added.roleLabel} and now sees this repository in their Repositories tab.`
          : `Invitation sent to ${added.name} (${added.email}) as ${added.roleLabel}. It now appears in their Repositories tab.`
      );
      await loadCollaborators();
      onRepositoryUpdated?.();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to invite collaborator');
    } finally {
      setInviting(false);
    }
  };

  const handleChangeRole = async (memberId, nextRole) => {
    try {
      setErrorMsg('');
      await api.updateRepositoryCollaboratorRole(repository.id, memberId, nextRole);
      setFeedback('Collaborator role updated.');
      await loadCollaborators();
      onRepositoryUpdated?.();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to update role');
    }
  };

  const handleRemoveCollaborator = async (member) => {
    if (!window.confirm(`Revoke ${member.name}'s access to ${repository.name}?`)) return;
    try {
      setErrorMsg('');
      await api.removeRepositoryCollaborator(repository.id, member.id);
      setFeedback(`Revoked access for ${member.name}.`);
      await loadCollaborators();
      onRepositoryUpdated?.();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to remove collaborator');
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    if (!canManageSettings) return;
    try {
      setSavingSettings(true);
      setErrorMsg('');
      const updated = await api.updateRepository(repository.id, {
        name: repoName.trim(),
        description: description.trim(),
        visibility
      });
      setFeedback('Repository settings saved.');
      onRepositoryUpdated?.(updated);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to update repository settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleDeleteRepository = async () => {
    if (!canDeleteRepo || deleteConfirmText !== repository.name) return;
    try {
      setDeleting(true);
      setErrorMsg('');
      await api.deleteRepository(repository.id);
      onRepositoryDeleted?.(repository.id);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to delete repository');
      setDeleting(false);
    }
  };

  const roleChoices = myRole === 'OWNER'
    ? ['OWNER', 'ADMIN', 'DEVELOPER', 'VIEWER']
    : ['ADMIN', 'DEVELOPER', 'VIEWER'];

  const candidateSuggestions = useMemo(() => {
    const existingEmails = new Set(collaborators.map((c) => c.email?.toLowerCase()));
    return (knownUsers || []).filter(
      (u) => u.id !== currentUser?.id && u.email && !existingEmails.has(u.email.toLowerCase())
    );
  }, [knownUsers, collaborators, currentUser?.id]);

  return (
    <div className="space-y-5">
      {errorMsg && (
        <div className="glass-subpanel rounded-2xl px-4 py-3 text-xs flex items-center justify-between gap-2">
          <span className="app-alert">{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {feedback && (
        <div className="glass-active rounded-2xl px-4 py-3 text-xs flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 font-semibold">
            <CheckCircle2 className="h-4 w-4 text-cyan-600 dark:text-cyan-300 shrink-0" />
            {feedback}
          </span>
          <button type="button" onClick={() => setFeedback('')}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Active Role Summary Banner */}
      <div className="glass-subpanel rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="glass-badge rounded-xl p-2.5">
            <Shield className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-900 dark:text-zinc-100">
                Your Repository Access:
              </span>
              <RoleBadge role={myRole} size="sm" />
            </div>
            <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">
              {ROLE_DESCRIPTIONS[myRole]}
            </p>
          </div>
        </div>
      </div>

      {/* Invite Collaborator Form (Owner & Maintainer ONLY) */}
      {canManageCollaborators ? (
        <form onSubmit={handleInvite} className="glass-card-surface rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-kyra-700 dark:text-cyan-300" />
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-zinc-100">
              Invite a Collaborator
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 dark:text-zinc-300 mb-1">
                Email Address or Username
              </label>
              <input
                type="text"
                required
                list="kyra-repo-user-suggestions"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="e.g. sarah@devorbit.local or Sarah Jenkins"
                className="app-input text-xs sm:text-sm"
              />
              <datalist id="kyra-repo-user-suggestions">
                {candidateSuggestions.map((u) => (
                  <option key={u.id} value={u.email}>
                    {u.name} ({u.email})
                  </option>
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-zinc-300 mb-1">
                Repository Role
              </label>
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value)}
                className="app-input text-xs sm:text-sm"
              >
                {roleChoices.map((r) => (
                  <option key={r} value={r}>
                    {REPO_ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={directAdd}
                onChange={(e) => setDirectAdd(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-sky-600"
              />
              <span>Grant immediate active access (skip pending acceptance step)</span>
            </label>

            <button type="submit" disabled={inviting} className="app-btn-primary text-xs shrink-0">
              <UserPlus className="h-3.5 w-3.5" />
              <span>{inviting ? 'Sending...' : directAdd ? 'Add Collaborator' : 'Send Invitation'}</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="glass-subpanel rounded-2xl px-4 py-3 text-xs text-slate-600 dark:text-zinc-400 flex items-center gap-2">
          <Lock className="h-3.5 w-3.5 shrink-0" />
          <span>
            Only Repository <strong>Owners</strong> and <strong>Maintainers</strong> can invite collaborators, modify roles, or change repository settings.
          </span>
        </div>
      )}

      {/* Collaborators Roster */}
      <div className="glass-column rounded-2xl overflow-hidden">
        <div className="glass-column-header px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-zinc-100">
            <Users className="h-4 w-4 text-kyra-700 dark:text-cyan-300" />
            <span>Collaborators & Pending Invitations ({collaborators.length})</span>
          </div>
        </div>

        {loading ? (
          <div className="p-6 space-y-2.5">
            <div className="glass-skeleton h-12 rounded-xl" />
            <div className="glass-skeleton h-12 rounded-xl" />
          </div>
        ) : (
          <div className="divide-y glass-divider">
            {collaborators.map((m) => {
              const editable = canModifyTarget(m);
              const isSelf = m.userId === currentUser?.id;

              return (
                <div
                  key={m.id}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={m.avatar}
                      alt={m.name}
                      className="h-8 w-8 rounded-full border border-white/60 dark:border-white/10 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-900 dark:text-zinc-100 truncate">
                          {m.name}
                        </span>
                        {isSelf && (
                          <span className="glass-badge rounded-full px-2 py-0.5 text-[10px] font-semibold">
                            You
                          </span>
                        )}
                        {m.status === 'INVITED' ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-cyan-500/40 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-semibold text-cyan-900 dark:text-cyan-200">
                            <Clock className="h-2.5 w-2.5" />
                            Pending Invite
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-500 dark:text-zinc-400">
                            Joined {formatRelativeTime(m.joinedAt || m.invitedAt)}
                          </span>
                        )}
                      </div>
                      <p className="font-mono text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                        {m.email}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0 pl-11 sm:pl-0">
                    {editable ? (
                      <>
                        <select
                          aria-label={`Change role for ${m.name}`}
                          value={normalizeRole(m.role)}
                          onChange={(e) => handleChangeRole(m.id, e.target.value)}
                          className="app-input w-auto py-1.5 px-2.5 text-xs font-semibold"
                        >
                          {roleChoices.map((r) => (
                            <option key={r} value={r}>
                              {REPO_ROLE_LABELS[r]}
                            </option>
                          ))}
                        </select>
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => handleRemoveCollaborator(m)}
                            className="glass-control rounded-xl p-2 text-slate-600 dark:text-zinc-300"
                            title="Revoke access"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </>
                    ) : (
                      <RoleBadge role={m.role} size="sm" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Repository General Settings (Owner & Maintainer) */}
      {canManageSettings && (
        <form onSubmit={handleSaveSettings} className="glass-card-surface rounded-2xl p-5 space-y-4">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-zinc-100">
            Repository Settings
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-zinc-300 mb-1">
                Repository Slug
              </label>
              <input
                type="text"
                required
                value={repoName}
                onChange={(e) => setRepoName(e.target.value)}
                className="app-input font-mono text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-zinc-300 mb-1">
                Visibility
              </label>
              <div className="flex gap-2">
                {[
                  { id: 'PUBLIC', label: 'Public', icon: Globe },
                  { id: 'PRIVATE', label: 'Private', icon: Lock }
                ].map((v) => {
                  const Icon = v.icon;
                  const active = visibility === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setVisibility(v.id)}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold ${
                        active ? 'glass-active font-bold' : 'glass-control'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{v.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 dark:text-zinc-300 mb-1">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="app-input text-xs resize-none"
            />
          </div>

          <div className="flex justify-end">
            <button type="submit" disabled={savingSettings} className="app-btn-primary text-xs">
              <Save className="h-3.5 w-3.5" />
              <span>{savingSettings ? 'Saving...' : 'Save Settings'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Danger Zone — STRICTLY OWNER ONLY */}
      {canDeleteRepo && (
        <div className="glass-subpanel rounded-2xl p-5 border border-slate-400/50 dark:border-cyan-400/25 space-y-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-kyra-800 dark:text-cyan-300" />
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-zinc-100">
              Danger Zone (Owner Only)
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-zinc-400">
            Deleting <code className="font-mono font-bold">{repository.name}</code> permanently removes all repository files, branches, commits, pull requests, and collaborator memberships.
          </p>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <input
              type="text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder={`Type "${repository.name}" to confirm`}
              className="app-input py-2 font-mono text-xs flex-1"
            />
            <button
              type="button"
              disabled={deleting || deleteConfirmText !== repository.name}
              onClick={handleDeleteRepository}
              className={`app-btn-primary py-2 px-4 text-xs shrink-0 ${
                deleteConfirmText !== repository.name ? 'opacity-45 cursor-not-allowed' : ''
              }`}
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{deleting ? 'Deleting...' : 'Delete Repository'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
