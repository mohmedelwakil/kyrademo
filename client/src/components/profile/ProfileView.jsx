import React, { useState, useEffect } from 'react';
import {
  School,
  Mail,
  Shield,
  CheckCircle2,
  GitCommit,
  TrendingUp,
  Save,
  Sparkles
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useProject } from '../../context/ProjectContext';

export default function ProfileView() {
  const { user, updateProfile } = useAuth();
  const { tasks, commits, setSelectedTask } = useProject();

  const [name, setName] = useState(user?.name || '');
  const [role, setRole] = useState(user?.role || '');
  const [organization, setOrganization] = useState(user?.organization || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [avatar, setAvatar] = useState(user?.avatar || '');
  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setRole(user.role || '');
      setOrganization(user.organization || '');
      setBio(user.bio || '');
      setAvatar(user.avatar || '');
    }
  }, [user]);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      setIsSaving(true);
      await updateProfile({ name, role, organization, bio, avatar });
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    } catch (err) {
      console.error('Failed to update profile:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const myTasks = tasks.filter((t) => t.assigneeId === user?.id);
  const completedTasks = myTasks.filter((t) => t.status === 'DONE');
  const myCommits = commits.filter((c) => c.authorId === user?.id);
  const pointsDelivered = completedTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);

  return (
    <div className="flex h-full flex-col p-4 sm:p-6 space-y-6 overflow-y-auto">
      <div className="glass-column relative overflow-hidden rounded-3xl p-6">
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
          <div className="relative group">
            <img
              src={avatar || 'https://api.dicebear.com/7.x/bottts/svg?seed=user'}
              alt={name}
              className="h-20 w-20 rounded-2xl object-cover ring-2 ring-white/80 dark:ring-white/20 shadow-glass-sm"
            />
            <button
              type="button"
              onClick={() => setAvatar(`https://api.dicebear.com/7.x/bottts/svg?seed=${Date.now()}`)}
              className="glass-control absolute bottom-1 right-1 rounded-lg p-1.5 text-kyra-700 dark:text-sky-300"
              title="Generate new avatar"
            >
              <Sparkles className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex-1 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mb-1">
              <h2 className="text-xl font-bold text-slate-900 dark:text-zinc-100">{name || 'Team Member'}</h2>
              <span className="glass-badge rounded-full px-2.5 py-0.5 text-[10px] font-semibold">
                {role || 'Developer'}
              </span>
            </div>

            <p className="text-xs text-slate-600 dark:text-zinc-400 flex flex-wrap items-center justify-center sm:justify-start gap-3 mt-1">
              <span className="flex items-center gap-1">
                <School className="h-3.5 w-3.5 text-slate-500 dark:text-zinc-400" />
                {organization || 'University Team'}
              </span>
              <span className="flex items-center gap-1">
                <Mail className="h-3.5 w-3.5 text-slate-500 dark:text-zinc-400" />
                {user?.email}
              </span>
            </p>

            <p className="text-xs text-slate-700 dark:text-zinc-300 mt-2 max-w-xl italic">
              "{bio || 'Building innovative capstone and startup projects.'}"
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
        <div className="glass-card-surface rounded-2xl p-4">
          <div className="flex items-center justify-between text-slate-600 dark:text-zinc-400 mb-1">
            <span>Tasks Completed</span>
            <CheckCircle2 className="h-4 w-4 text-kyra-600 dark:text-sky-400" />
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-zinc-100">{completedTasks.length}</p>
          <p className="text-[10px] text-slate-600 dark:text-zinc-400 mt-1">of {myTasks.length} assigned tasks</p>
        </div>

        <div className="glass-card-surface rounded-2xl p-4">
          <div className="flex items-center justify-between text-slate-600 dark:text-zinc-400 mb-1">
            <span>Story Points</span>
            <TrendingUp className="h-4 w-4 text-kyra-700 dark:text-sky-400" />
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-zinc-100">{pointsDelivered}</p>
          <p className="text-[10px] text-kyra-700 dark:text-sky-300 mt-1 font-semibold">pts delivered to project</p>
        </div>

        <div className="glass-card-surface rounded-2xl p-4">
          <div className="flex items-center justify-between text-slate-600 dark:text-zinc-400 mb-1">
            <span>Code Commits</span>
            <GitCommit className="h-4 w-4 text-sky-600 dark:text-sky-400" />
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-zinc-100">{myCommits.length}</p>
          <p className="text-[10px] text-sky-800 dark:text-sky-300 mt-1 font-semibold">deliverable commits pushed</p>
        </div>

        <div className="glass-card-surface rounded-2xl p-4">
          <div className="flex items-center justify-between text-slate-600 dark:text-zinc-400 mb-1">
            <span>Security Status</span>
            <Shield className="h-4 w-4 text-kyra-700 dark:text-sky-400" />
          </div>
          <p className="text-sm font-bold text-kyra-800 dark:text-sky-300 mt-1">JWT Verified</p>
          <p className="text-[10px] text-slate-600 dark:text-zinc-400">Active encrypted session</p>
        </div>
      </div>

      <div className="glass-column rounded-3xl p-6">
        <div className="flex items-center justify-between border-b glass-divider pb-3 mb-4">
          <h3 className="font-bold text-sm text-slate-900 dark:text-zinc-100">Edit Personal & Academic Details</h3>
          {savedSuccess && (
            <span className="text-xs text-kyra-800 dark:text-sky-300 flex items-center gap-1 font-semibold">
              <CheckCircle2 className="h-4 w-4" />
              Changes saved successfully!
            </span>
          )}
        </div>

        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">Display Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="app-input py-2 text-xs"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">Role Title</label>
              <input
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="e.g. Lead Developer, UI/UX Designer"
                className="app-input py-2 text-xs"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">University / Organization</label>
              <input
                type="text"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                placeholder="e.g. Stanford University CS Dept"
                className="app-input py-2 text-xs"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">Avatar Image URL</label>
              <input
                type="text"
                value={avatar}
                onChange={(e) => setAvatar(e.target.value)}
                placeholder="https://..."
                className="app-input py-2 font-mono text-[11px]"
              />
            </div>
          </div>

          <div>
            <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">Bio / Profile Description</label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell your team about your interests, technical stack, or project goals..."
              className="app-input py-2 text-xs resize-none"
            />
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={isSaving}
              className="app-btn-primary rounded-xl px-6 py-2.5 text-xs disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              <span>{isSaving ? 'Saving Changes...' : 'Save Profile'}</span>
            </button>
          </div>
        </form>
      </div>

      <div className="glass-column rounded-3xl p-6">
        <h3 className="font-bold text-sm text-slate-900 dark:text-zinc-100 mb-3">
          My Assigned Deliverables ({myTasks.length})
        </h3>

        {myTasks.length === 0 ? (
          <p className="text-xs text-slate-600 dark:text-zinc-400 italic">No tasks currently assigned to you.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {myTasks.map((t) => (
              <div
                key={t.id}
                onClick={() => setSelectedTask(t)}
                className="glass-card-surface flex items-center justify-between rounded-xl p-3 text-xs cursor-pointer"
              >
                <div className="flex items-center gap-2 truncate">
                  <span className="font-mono font-bold text-kyra-800 dark:text-sky-300 text-[11px]">{t.key}</span>
                  <span className="truncate text-slate-900 dark:text-zinc-100 font-medium">{t.title}</span>
                </div>
                <span className="glass-badge rounded-md px-2 py-0.5 text-[10px] font-semibold shrink-0">
                  {t.status.replace('_', ' ')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
