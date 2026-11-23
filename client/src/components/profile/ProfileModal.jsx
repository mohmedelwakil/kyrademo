import React, { useState, useEffect } from 'react';
import ModalPresence from '../common/ModalPresence';
import { createPortal } from 'react-dom';
import {
  X,
  User,
  Check,
  Trash2,
  RefreshCw
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const AVATAR_PRESETS = [
  'https://api.dicebear.com/7.x/bottts/svg?seed=alex',
  'https://api.dicebear.com/7.x/bottts/svg?seed=sarah',
  'https://api.dicebear.com/7.x/bottts/svg?seed=mohamed',
  'https://api.dicebear.com/7.x/bottts/svg?seed=devhero',
  'https://api.dicebear.com/7.x/bottts/svg?seed=cyberpilot',
  'https://api.dicebear.com/7.x/bottts/svg?seed=starrunner'
];

export default function ProfileModal({ isOpen, onClose }) {
  const { user, updateProfile, deleteAccount } = useAuth();

  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [organization, setOrganization] = useState('');
  const [bio, setBio] = useState('');
  const [avatar, setAvatar] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (user && isOpen) {
      setName(user.name || '');
      setRole(user.role || 'Fullstack Developer');
      setOrganization(user.organization || 'University Project Team');
      setBio(user.bio || '');
      setAvatar(user.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${user.name || 'user'}`);
      setSaveSuccess(false);
      setIsConfirmingDelete(false);
    }
  }, [user, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'unset';
    };
  }, [isOpen, onClose]);

  if (!isOpen || !user) return createPortal(<ModalPresence open={false} />, document.body);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;

    try {
      setIsSaving(true);
      await updateProfile({
        name: name.trim(),
        role: role.trim(),
        organization: organization.trim(),
        bio: bio.trim(),
        avatar: avatar.trim()
      });
      setSaveSuccess(true);
      setTimeout(() => {
        setSaveSuccess(false);
        onClose();
      }, 900);
    } catch (err) {
      console.error('Failed to update profile:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetAvatar = () => {
    setAvatar(`https://api.dicebear.com/7.x/bottts/svg?seed=${name || 'user'}`);
  };

  const handleDeleteProfile = async () => {
    try {
      setIsDeleting(true);
      await deleteAccount();
      onClose();
    } catch (err) {
      console.error('Failed to delete account:', err);
      setIsDeleting(false);
    }
  };

  return createPortal(
    <ModalPresence open>
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center p-4 sm:p-6 bg-black/45 backdrop-blur-md overflow-y-auto animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="glass-modal relative my-auto w-full max-w-lg rounded-3xl overflow-hidden flex flex-col max-h-[85vh] animate-spring-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="glass-column-header flex items-center justify-between px-5 py-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="glass-badge flex h-8 w-8 items-center justify-center rounded-xl">
              <User className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100">My Profile</h2>
              <p className="text-[11px] text-slate-600 dark:text-zinc-400">Edit identity, avatar logo, and account details</p>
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
            <label className="text-xs font-bold text-slate-800 dark:text-zinc-200 uppercase tracking-wider block mb-3">
              Profile Logo & Avatar
            </label>

            <div className="flex flex-col sm:flex-row items-center gap-4">
              <div className="relative group shrink-0">
                <img
                  src={avatar || 'https://api.dicebear.com/7.x/bottts/svg?seed=user'}
                  alt={name}
                  className="h-20 w-20 rounded-2xl object-cover ring-2 ring-white/80 dark:ring-white/20 shadow-glass-sm"
                />
                <button
                  type="button"
                  onClick={handleResetAvatar}
                  className="absolute -top-2 -right-2 rounded-full bg-ice-navy dark:bg-sky-600 text-white p-1.5 shadow hover:opacity-90 transition-colors border border-white/60"
                  title="Regenerate avatar based on name"
                >
                  <RefreshCw className="h-3 w-3" />
                </button>
              </div>

              <div className="flex-1 space-y-2.5 w-full">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-600 dark:text-zinc-400 font-medium">Quick Presets:</span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {AVATAR_PRESETS.map((preset, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setAvatar(preset)}
                        className={`h-7 w-7 rounded-lg overflow-hidden border transition-all glass-subpanel ${
                          avatar === preset
                            ? 'border-kyra-600 dark:border-sky-400 scale-110 ring-2 ring-kyra-400/40'
                            : 'border-white/70 dark:border-white/15 opacity-80 hover:opacity-100'
                        }`}
                      >
                        <img src={preset} alt={`Preset ${idx + 1}`} className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <input
                    type="url"
                    placeholder="Or paste an image / SVG logo URL..."
                    value={avatar}
                    onChange={(e) => setAvatar(e.target.value)}
                    className="app-input py-1.5 text-xs"
                  />
                </div>
              </div>
            </div>
          </div>

          <form id="profile-form" onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="text-xs font-semibold text-slate-800 dark:text-zinc-200 block mb-1">
                  Full Name <span className="text-kyra-700 dark:text-sky-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Alex Chen"
                  className="app-input py-2 text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-800 dark:text-zinc-200 block mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  disabled
                  value={user.email}
                  className="app-input py-2 text-xs opacity-65 cursor-not-allowed"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="text-xs font-semibold text-slate-800 dark:text-zinc-200 block mb-1">
                  Role / Position
                </label>
                <input
                  type="text"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  placeholder="e.g. Fullstack Engineer"
                  className="app-input py-2 text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-800 dark:text-zinc-200 block mb-1">
                  University / Organization
                </label>
                <input
                  type="text"
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  placeholder="e.g. Faculty of Engineering"
                  className="app-input py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-800 dark:text-zinc-200 block mb-1">
                Bio / Status Description
              </label>
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Briefly describe what you're working on..."
                className="app-input py-2 text-xs resize-none"
              />
            </div>
          </form>

          <div className="rounded-2xl border border-kyra-800/20 dark:border-white/10 bg-kyra-900/10 dark:bg-white/[0.04] p-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-bold text-slate-900 dark:text-zinc-100">
                  Delete Profile & Account
                </h4>
                <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">
                  Permanently remove your account and credentials from this workspace.
                </p>
              </div>

              {!isConfirmingDelete ? (
                <button
                  type="button"
                  onClick={() => setIsConfirmingDelete(true)}
                  className="glass-control inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete Profile</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDeleteProfile}
                    disabled={isDeleting}
                    className="app-btn-primary rounded-xl px-3 py-1.5 text-xs"
                  >
                    {isDeleting ? 'Deleting...' : 'Confirm Delete'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsConfirmingDelete(false)}
                    className="app-btn-secondary rounded-xl px-2.5 py-1.5 text-xs"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="glass-column-header flex items-center justify-between border-t glass-divider px-5 py-3.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="app-btn-secondary rounded-xl px-4 py-2 text-xs"
          >
            Cancel
          </button>

          <button
            type="submit"
            form="profile-form"
            disabled={isSaving}
            className="app-btn-primary rounded-xl px-5 py-2 text-xs disabled:opacity-50"
          >
            {saveSuccess ? (
              <>
                <Check className="h-4 w-4" />
                <span>Saved!</span>
              </>
            ) : (
              <span>{isSaving ? 'Saving...' : 'Save Profile'}</span>
            )}
          </button>
        </div>
      </div>
    </div>
    </ModalPresence>,
    document.body
  );
}
