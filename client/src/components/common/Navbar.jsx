import React, { lazy, Suspense, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Sparkles,
  Plus,
  Bot,
  ChevronDown,
  Menu,
  X,
  Check,
  FolderPlus,
  User,
  Settings,
  LogOut,
  LogIn,
  Users,
} from 'lucide-react';
import { useWorkspace, useProjectUI, useProjectActions } from '../../context/ProjectContext';
import { Can } from '../../features/auth/Can';
import { useAuth } from '../../context/AuthContext';
import ThemeSwitcher from './ThemeSwitcher';
import NotificationBell from './NotificationBell';
import FileMenuDropdown from './FileMenuDropdown';
import { useOpenedOnce } from '../../hooks/useOpenedOnce';

const ProfileModal = lazy(() => import('../profile/ProfileModal'));
const SettingsModal = lazy(() => import('../profile/SettingsModal'));
const ProjectMembersModal = lazy(() => import('../project/ProjectMembersModal'));

/* ─────────────────────────────────────────────────────────────────────────────
   kyraAI Navbar — 3-Theme Frosted Glass Top App Shell Navigation
   ───────────────────────────────────────────────────────────────────────────── */

function KyraMark({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="kyraIceGrad" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2E78D2" />
          <stop offset="100%" stopColor="#1C4C8E" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="10" fill="url(#kyraIceGrad)" />
      <line x1="11" y1="10" x2="11" y2="30" stroke="white" strokeWidth="3.5" strokeLinecap="round" />
      <line x1="11" y1="20" x2="29" y2="10" stroke="white" strokeWidth="3.5" strokeLinecap="round" />
      <line x1="11" y1="20" x2="29" y2="30" stroke="white" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  );
}

export default function Navbar({ onToggleMobileMenu, isMobileMenuOpen, onOpenNewProjectModal }) {
  const { projects, activeProject, projectMembers } = useWorkspace();
  const { isAiCopilotOpen, isMembersModalOpen } = useProjectUI();
  const {
    setActiveProject,
    setIsCreateTaskModalOpen,
    setIsAiGeneratorOpen,
    setIsAiCopilotOpen,
    setActiveTab,
    setIsMembersModalOpen,
  } = useProjectActions();

  const { user, logout, setIsAuthModalOpen } = useAuth();

  const [isProjectDropdownOpen, setIsProjectDropdownOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen]               = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen]       = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen]     = useState(false);
  const showProfile = useOpenedOnce(isProfileModalOpen);
  const showSettings = useOpenedOnce(isSettingsModalOpen);
  const showMembers = useOpenedOnce(isMembersModalOpen);
  const [dropdownPos, setDropdownPos]                     = useState({ top: 0, left: 0 });

  const projectBtnRef = useRef(null);

  const openProjectDropdown = () => {
    if (projectBtnRef.current) {
      const rect = projectBtnRef.current.getBoundingClientRect();
      setDropdownPos({ top: rect.bottom + 10, left: rect.left });
    }
    setIsProjectDropdownOpen((prev) => !prev);
    setIsUserMenuOpen(false);
  };

  return (
    <>
      <header className="z-30 w-full mx-auto px-4 pt-3.5 relative">
        <div className="glass-shell flex h-14 items-center justify-between px-4 rounded-2xl">

          {/* ── Left: Logo + Project Switcher + Team ──────────────────────── */}
          <div className="flex items-center gap-2.5 sm:gap-3">

            <button
              onClick={onToggleMobileMenu}
              className="rounded-xl p-1.5 text-slate-600 dark:text-zinc-300 glass-hover lg:hidden transition-colors"
              aria-label="Toggle navigation"
            >
              {isMobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>

            <button
              onClick={() => setActiveTab('kanban')}
              className="flex items-center gap-2 select-none group transition-transform duration-200 active:scale-95"
              aria-label="Go to Kanban board"
            >
              <KyraMark size={28} />
              <span className="font-display font-bold text-lg text-slate-900 dark:text-zinc-100 tracking-tight hidden sm:block">
                kyraAI
              </span>
            </button>

            <div className="h-5 w-px bg-white/60 dark:bg-white/10 hidden sm:block" />

            {/* File Menu (Open File / Open Folder on hover) */}
            <FileMenuDropdown />

            {/* Project Switcher */}
            <div className="relative">
              <button
                ref={projectBtnRef}
                onClick={openProjectDropdown}
                className={`flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium ${
                  isProjectDropdownOpen
                    ? 'glass-active'
                    : 'glass-control text-slate-800 dark:text-zinc-200'
                }`}
              >
                <span className="glass-badge rounded-md px-1.5 py-0.5 text-[10px] font-bold font-mono">
                  {activeProject?.key || 'KY'}
                </span>
                <span className="max-w-[100px] truncate sm:max-w-[190px] font-semibold">
                  {activeProject?.title || 'Select Project'}
                </span>
                <ChevronDown className={`h-3.5 w-3.5 text-slate-600 dark:text-zinc-400 transition-transform duration-300 ${isProjectDropdownOpen ? 'rotate-180' : ''}`} />
              </button>
            </div>

            {/* Team Members Quick Button */}
            <button
              onClick={() => setIsMembersModalOpen(true)}
              className="glass-control hidden sm:flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-zinc-200"
              title="Manage Team Members"
            >
              <Users className="h-3.5 w-3.5 text-kyra-600 dark:text-sky-400" />
              <span className="font-semibold">Team</span>
              <span className="glass-badge rounded-full px-1.5 text-[10px] font-bold">
                {projectMembers?.length || 0}
              </span>
            </button>
          </div>

          {/* ── Right: Actions + User ──────────────────────────────────────── */}
          <div className="flex items-center gap-1.5 sm:gap-2">

            {/* 3-Theme Glass Switcher */}
            <ThemeSwitcher />

            <NotificationBell />

            {/* AI Decompose */}
            <button
              onClick={() => setIsAiGeneratorOpen(true)}
              className="glass-control hidden sm:flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-zinc-200"
            >
              <Sparkles className="h-3.5 w-3.5 text-kyra-600 dark:text-sky-400" />
              <span>AI</span>
            </button>

            {/* Create Task — admins only */}
            <Can perform="task:create">
              <button
                onClick={() => setIsCreateTaskModalOpen(true)}
                className="app-btn-primary px-3.5 py-1.5 text-xs rounded-xl"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Create</span>
              </button>
            </Can>

            {/* AI Copilot Toggle */}
            <button
              onClick={() => setIsAiCopilotOpen(!isAiCopilotOpen)}
              className={`relative flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all duration-200 ${
                isAiCopilotOpen
                  ? 'glass-active'
                  : 'glass-control text-slate-800 dark:text-zinc-200'
              }`}
              title="Toggle kyraAI Copilot"
            >
              <Bot className="h-3.5 w-3.5 text-kyra-700 dark:text-sky-400" />
              <span className="hidden md:inline">kyraAI</span>
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sky-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-sky-500" />
              </span>
            </button>

            {/* User Menu */}
            {user ? (
              <div className="relative">
                <button
                  onClick={() => { setIsUserMenuOpen(!isUserMenuOpen); setIsProjectDropdownOpen(false); }}
                  className={`flex items-center gap-2 rounded-2xl p-1 pl-2.5 transition-all duration-200 ${
                    isUserMenuOpen
                      ? 'glass-active'
                      : 'glass-control'
                  }`}
                >
                  <div className="hidden sm:flex flex-col text-right">
                    <span className="text-xs font-bold text-slate-900 dark:text-zinc-100 leading-tight max-w-[100px] truncate">
                      {user.name}
                    </span>
                    <span className="text-[10px] text-kyra-700 dark:text-sky-400 font-medium leading-none">
                      {user.role || 'Developer'}
                    </span>
                  </div>
                  <img
                    src={user.avatar || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(user.name)}&backgroundColor=2e78d2`}
                    alt={user.name}
                    className="h-7 w-7 rounded-xl object-cover ring-1 ring-white/80 dark:ring-white/15"
                  />
                  <ChevronDown className={`h-3.5 w-3.5 text-slate-600 dark:text-zinc-400 transition-transform duration-300 mr-1 ${isUserMenuOpen ? 'rotate-180' : ''}`} />
                </button>

                {isUserMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setIsUserMenuOpen(false)} />
                    <div
                      style={{ transformOrigin: 'top right' }}
                      className="glass-dropdown absolute right-0 mt-2.5 w-60 p-2 z-50 animate-spring-pop space-y-0.5"
                    >
                      <div className="glass-subpanel flex items-center gap-2.5 px-2.5 py-2.5 rounded-xl mb-1.5">
                        <img
                          src={user.avatar || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(user.name)}&backgroundColor=2e78d2`}
                          alt={user.name}
                          className="h-9 w-9 rounded-xl object-cover ring-1 ring-kyra-400/50 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-zinc-100 truncate">{user.name}</p>
                          <p className="text-[11px] text-slate-600 dark:text-zinc-400 truncate">{user.email}</p>
                        </div>
                      </div>

                      <button
                        onClick={() => { setIsUserMenuOpen(false); setIsProfileModalOpen(true); }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-zinc-200 glass-hover transition-all text-left"
                      >
                        <div className="glass-badge flex h-7 w-7 items-center justify-center rounded-lg">
                          <User className="h-3.5 w-3.5" />
                        </div>
                        <div>
                          <p className="font-semibold">Profile</p>
                          <p className="text-[10px] text-slate-600 dark:text-zinc-400">Edit identity & avatar</p>
                        </div>
                      </button>

                      <button
                        onClick={() => { setIsUserMenuOpen(false); setIsSettingsModalOpen(true); }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-zinc-200 glass-hover transition-all text-left"
                      >
                        <div className="glass-badge flex h-7 w-7 items-center justify-center rounded-lg">
                          <Settings className="h-3.5 w-3.5" />
                        </div>
                        <div>
                          <p className="font-semibold">Settings</p>
                          <p className="text-[10px] text-slate-600 dark:text-zinc-400">Themes & Gemini AI key</p>
                        </div>
                      </button>

                      <div className="my-1 border-t glass-divider" />

                      <button
                        onClick={() => { setIsUserMenuOpen(false); logout(); }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-slate-700 dark:text-zinc-300 glass-hover hover:text-slate-900 dark:hover:text-white transition-all text-left font-medium"
                      >
                        <div className="glass-subpanel flex h-7 w-7 items-center justify-center rounded-lg text-slate-700 dark:text-zinc-300">
                          <LogOut className="h-3.5 w-3.5" />
                        </div>
                        Sign out
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <button
                onClick={() => setIsAuthModalOpen(true)}
                className="glass-control flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold text-kyra-800 dark:text-sky-300"
              >
                <LogIn className="h-3.5 w-3.5" />
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      <Suspense fallback={null}>
        {showProfile && <ProfileModal isOpen={isProfileModalOpen} onClose={() => setIsProfileModalOpen(false)} />}
        {showSettings && <SettingsModal isOpen={isSettingsModalOpen} onClose={() => setIsSettingsModalOpen(false)} />}
        {showMembers && <ProjectMembersModal isOpen={isMembersModalOpen} onClose={() => setIsMembersModalOpen(false)} />}
      </Suspense>

      {/* ── Project Dropdown — rendered via Portal ── */}
      {isProjectDropdownOpen && createPortal(
        <>
          <div
            className="fixed inset-0 z-[9000]"
            onClick={() => setIsProjectDropdownOpen(false)}
          />
          <div
            className="glass-dropdown fixed z-[99999] w-72 p-2 space-y-0.5 animate-spring-pop"
            style={{ top: dropdownPos.top, left: dropdownPos.left, transformOrigin: 'top left' }}
          >
            <p className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-zinc-400">
              Projects ({projects.length})
            </p>
            <div className="max-h-56 space-y-1 overflow-y-auto">
              {projects.map((p) => {
                const isSelected = activeProject?.id === p.id;
                return (
                  <button
                    key={p.id}
                    onClick={() => { setActiveProject(p); setIsProjectDropdownOpen(false); }}
                    className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition-all duration-200 ${
                      isSelected
                        ? 'glass-active font-semibold'
                        : 'text-slate-700 dark:text-zinc-300 glass-hover border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <span className="glass-badge font-mono rounded px-1.5 py-0.5 text-[10px] shrink-0 font-bold">
                        {p.key}
                      </span>
                      <div className="truncate">
                        <p className="truncate font-semibold text-slate-900 dark:text-zinc-100">{p.title}</p>
                        <p className="text-[10px] text-slate-600 dark:text-zinc-400">{p.category}</p>
                      </div>
                    </div>
                    {isSelected && <Check className="h-3.5 w-3.5 text-kyra-700 dark:text-sky-400 shrink-0" />}
                  </button>
                );
              })}
            </div>
            <div className="pt-1 mt-1 border-t glass-divider">
              <button
                onClick={() => { setIsProjectDropdownOpen(false); onOpenNewProjectModal?.(); }}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs text-kyra-700 dark:text-sky-400 glass-hover transition-colors font-semibold"
              >
                <FolderPlus className="h-4 w-4" />
                New Project
              </button>
            </div>
          </div>
        </>,
        document.body
      )}
    </>
  );
}
