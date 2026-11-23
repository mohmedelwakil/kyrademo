import React, { useState } from 'react';
import ModalPresence from '../common/ModalPresence';
import { createPortal } from 'react-dom';
import {
  X,
  FolderPlus,
  Users,
  UserPlus,
  Mail,
  Trash2,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  Shield,
  Layers
} from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../api';

const ROLES = ['Lead', 'Developer', 'Designer', 'QA Engineer', 'Product Owner', 'Viewer'];

export default function NewProjectModal({ isOpen, onClose }) {
  const { setProjects, setActiveProject, refreshMembers } = useProject();
  const { user: currentUser } = useAuth();

  const [activeTab, setActiveTab] = useState('details');

  const [title, setTitle] = useState('');
  const [key, setKey] = useState('');
  const [category, setCategory] = useState('College Capstone Project');
  const [description, setDescription] = useState('');

  const [invitedMembers, setInvitedMembers] = useState([]);
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState('Developer');
  const [memberName, setMemberName] = useState('');
  const [memberError, setMemberError] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  if (!isOpen) return createPortal(<ModalPresence open={false} />, document.body);

  const handleTitleChange = (e) => {
    const val = e.target.value;
    setTitle(val);
    if (!key || key.length <= 4) {
      const generatedKey = val
        .toUpperCase()
        .replace(/[^A-Z]/g, '')
        .slice(0, 6);
      setKey(generatedKey || 'PROJ');
    }
  };

  const handleAddInvitedMember = (e) => {
    e.preventDefault();
    setMemberError('');
    if (!memberEmail.trim() || !memberEmail.includes('@')) {
      setMemberError('Please enter a valid email address');
      return;
    }

    const cleanEmail = memberEmail.trim().toLowerCase();
    if (cleanEmail === currentUser?.email?.toLowerCase()) {
      setMemberError('You are already the Project Lead (Creator).');
      return;
    }

    if (invitedMembers.some((m) => m.email.toLowerCase() === cleanEmail)) {
      setMemberError('This teammate has already been added to the invite list.');
      return;
    }

    setInvitedMembers([
      ...invitedMembers,
      {
        email: cleanEmail,
        name: memberName.trim() || cleanEmail.split('@')[0],
        role: memberRole
      }
    ]);

    setMemberEmail('');
    setMemberName('');
    setMemberRole('Developer');
  };

  const handleRemoveInvitedMember = (indexToRemove) => {
    setInvitedMembers(invitedMembers.filter((_, i) => i !== indexToRemove));
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!title.trim() || !key.trim()) {
      setActiveTab('details');
      setSubmitError('Project title and key prefix are required.');
      return;
    }

    try {
      setIsSubmitting(true);
      setSubmitError('');

      const created = await api.createProject({
        title: title.trim(),
        key: key.trim().toUpperCase(),
        category,
        description: description.trim(),
        creatorEmail: currentUser?.email,
        members: invitedMembers
      });

      const allProjects = await api.getProjects();
      setProjects(allProjects);
      setActiveProject(created);
      refreshMembers();
      onClose();

      setTitle('');
      setKey('');
      setDescription('');
      setInvitedMembers([]);
      setActiveTab('details');
    } catch (err) {
      console.error('Failed to create project:', err);
      setSubmitError(err.message || 'Failed to initialize project. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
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
        className="glass-modal relative my-auto w-full max-w-xl rounded-3xl overflow-hidden flex flex-col max-h-[88vh] animate-spring-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="glass-column-header flex items-center justify-between px-6 py-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="glass-badge flex h-9 w-9 items-center justify-center rounded-xl p-2">
              <FolderPlus className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-zinc-100">Create New Project Workspace</h3>
              <p className="text-[11px] text-slate-600 dark:text-zinc-400">Initialize a capstone or agile sprint workspace.</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-600 dark:text-zinc-400 glass-hover hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex border-b glass-divider px-6 bg-white/15 dark:bg-white/[0.02] shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('details')}
            className={`flex items-center gap-2 py-3 px-4 text-xs font-bold border-b-2 transition-all ${
              activeTab === 'details'
                ? 'border-kyra-600 dark:border-sky-400 text-slate-900 dark:text-zinc-100 glass-active rounded-t-xl border-b-2'
                : 'border-transparent text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>1. Project Details</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('members')}
            className={`flex items-center gap-2 py-3 px-4 text-xs font-bold border-b-2 transition-all ${
              activeTab === 'members'
                ? 'border-kyra-600 dark:border-sky-400 text-slate-900 dark:text-zinc-100 glass-active rounded-t-xl border-b-2'
                : 'border-transparent text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>2. Team Members & Invites</span>
            {invitedMembers.length > 0 && (
              <span className="rounded-full bg-ice-navy dark:bg-sky-700 text-white text-[10px] px-1.5 py-0.2 font-bold">
                {invitedMembers.length}
              </span>
            )}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 text-xs space-y-4">
          {submitError && (
            <div className="rounded-xl bg-kyra-900/12 dark:bg-sky-500/15 border border-kyra-800/25 dark:border-sky-400/30 p-3 text-kyra-950 dark:text-sky-200 font-medium">
              {submitError}
            </div>
          )}

          {activeTab === 'details' && (
            <div className="space-y-4 animate-fade-in">
              <div>
                <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1.5">
                  Project Title <span className="text-kyra-700 dark:text-sky-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Smart Energy Grid Telemetry"
                  value={title}
                  onChange={handleTitleChange}
                  className="app-input text-xs py-2.5"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1.5">
                    Key Prefix <span className="text-kyra-700 dark:text-sky-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    placeholder="e.g. ENERGY"
                    value={key}
                    onChange={(e) => setKey(e.target.value.toUpperCase())}
                    className="app-input text-xs py-2.5 font-mono font-bold uppercase"
                  />
                  <span className="text-[10px] text-slate-600 dark:text-zinc-400 mt-1 block">Used for task keys e.g. #{key || 'PROJ'}-101</span>
                </div>

                <div>
                  <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1.5">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="glass-control w-full rounded-xl px-3 py-2.5 focus:outline-none text-xs"
                  >
                    <option value="College Capstone Project">College Capstone Project</option>
                    <option value="Startup MVP">Startup MVP</option>
                    <option value="Software Engineering">Software Engineering</option>
                    <option value="Research & AI">Research & AI</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1.5">Description</label>
                <textarea
                  rows={3}
                  placeholder="Goal of the project, target deliverables, or academic scope..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="app-input text-xs py-2.5 resize-none"
                />
              </div>

              <div className="app-card-subtle p-3 flex items-start gap-2.5 text-slate-800 dark:text-zinc-200">
                <Sparkles className="h-4 w-4 text-kyra-700 dark:text-sky-400 shrink-0 mt-0.5" />
                <p className="text-[11px] leading-relaxed">
                  Next, switch to the <strong>Team Members & Invites</strong> tab to invite colleagues and assign roles. Invitation emails with one-click access links will be sent automatically.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'members' && (
            <div className="space-y-4 animate-fade-in">
              <div className="app-card-subtle p-3 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="glass-badge flex h-9 w-9 items-center justify-center rounded-xl font-bold">
                    <Shield className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 dark:text-zinc-100">
                        {currentUser?.name || 'You'}
                      </span>
                      <span className="glass-badge rounded text-[10px] font-bold px-1.5 py-0.2">
                        Creator / Lead
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-zinc-400">
                      {currentUser?.email || 'admin@kyra.local'}
                    </p>
                  </div>
                </div>
                <span className="glass-badge text-[10px] font-semibold px-2 py-0.5 rounded">
                  Active Member
                </span>
              </div>

              <div className="app-card-subtle p-3.5 space-y-2.5">
                <div className="flex items-center gap-2">
                  <UserPlus className="h-4 w-4 text-kyra-700 dark:text-sky-400" />
                  <span className="font-bold text-slate-900 dark:text-zinc-100 text-xs">
                    Invite Teammate via Email
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <div className="sm:col-span-6">
                    <input
                      type="email"
                      placeholder="colleague@university.edu"
                      value={memberEmail}
                      onChange={(e) => setMemberEmail(e.target.value)}
                      className="app-input py-2 text-xs"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <select
                      value={memberRole}
                      onChange={(e) => setMemberRole(e.target.value)}
                      className="glass-control w-full rounded-xl px-3 py-2 text-xs focus:outline-none font-medium"
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <button
                      type="button"
                      onClick={handleAddInvitedMember}
                      className="app-btn-primary w-full py-2 text-xs rounded-xl"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      <span>Add to List</span>
                    </button>
                  </div>
                </div>

                {memberError && (
                  <p className="text-[11px] text-kyra-950 dark:text-sky-300 font-semibold">
                    {memberError}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-slate-600 dark:text-zinc-400 text-[11px] font-semibold uppercase tracking-wider">
                  <span>Pending Email Invites ({invitedMembers.length})</span>
                  <span>Dispatched on creation</span>
                </div>

                {invitedMembers.length === 0 ? (
                  <div className="glass-subpanel rounded-xl border-dashed p-4 text-center text-slate-600 dark:text-zinc-400 text-[11px]">
                    No teammates added yet. You can also invite team members at any time after creating the project.
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-44 overflow-y-auto">
                    {invitedMembers.map((m, idx) => (
                      <div
                        key={idx}
                        className="glass-card-surface flex items-center justify-between rounded-xl px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Mail className="h-3.5 w-3.5 text-kyra-700 dark:text-sky-400 shrink-0" />
                          <span className="font-semibold text-slate-900 dark:text-zinc-100 truncate">
                            {m.email}
                          </span>
                          <span className="glass-badge rounded text-[10px] font-bold px-1.5 py-0.2 shrink-0">
                            {m.role}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemoveInvitedMember(idx)}
                          className="rounded-lg p-1 text-slate-600 dark:text-zinc-400 glass-hover hover:text-slate-900 dark:hover:text-white transition-colors"
                          title="Remove from invite list"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="glass-column-header flex items-center justify-between border-t glass-divider px-6 py-4 shrink-0">
          <div>
            {activeTab === 'members' ? (
              <button
                type="button"
                onClick={() => setActiveTab('details')}
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Details</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="text-xs font-semibold text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                Cancel
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {activeTab === 'details' && (
              <button
                type="button"
                onClick={() => {
                  if (!title.trim() || !key.trim()) {
                    setSubmitError('Project title and key prefix are required.');
                    return;
                  }
                  setSubmitError('');
                  setActiveTab('members');
                }}
                className="app-btn-secondary px-4 py-2 rounded-xl text-xs"
              >
                <span>Next: Add Members</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="app-btn-primary px-5 py-2 rounded-xl text-xs"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>
                {isSubmitting
                  ? 'Initializing...'
                  : invitedMembers.length > 0
                  ? `Create Project & Send (${invitedMembers.length}) Invites`
                  : 'Initialize Project'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
    </ModalPresence>,
    document.body
  );
}
