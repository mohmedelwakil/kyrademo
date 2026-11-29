import React, { lazy, memo, Suspense, useCallback, useState } from 'react';
import { MotionConfig, motion } from 'framer-motion';
import { ENTER } from './lib/motion';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ProjectProvider, useWorkspace, useProjectUI, useProjectActions } from './context/ProjectContext';

import NavbarView from './components/common/Navbar';
import SidebarView from './components/common/Sidebar';
import KanbanBoardView from './components/kanban/KanbanBoard';
import LoginModalView from './components/auth/LoginModal';
import { useOpenedOnce } from './hooks/useOpenedOnce';

// Memoised so MainLayout re-rendering on a UI change (a modal opening) does not
// cascade into the whole workspace; each subtree still updates from the context
// slices it reads.
const Navbar = memo(NavbarView);
const Sidebar = memo(SidebarView);
const KanbanBoard = memo(KanbanBoardView);
const LoginModal = memo(LoginModalView);

// Everything except the default board view loads on first use.
const view = (load) => memo(lazy(load));
const ProjectsView = view(() => import('./components/project/ProjectsView'));
const BacklogView = view(() => import('./components/kanban/BacklogView'));
const TimelineView = view(() => import('./components/timeline/TimelineView'));
const ProjectMembersView = view(() => import('./components/project/ProjectMembersView'));
const RepositoriesView = view(() => import('./components/repositories/RepositoriesView'));
const RepoExplorer = view(() => import('./components/code/RepoExplorer'));
const CommitHistory = view(() => import('./components/code/CommitHistory'));
const ActivityView = view(() => import('./components/activity/ActivityView'));
const TeamChat = view(() => import('./components/chat/TeamChat'));
const ProjectAnalytics = view(() => import('./components/analytics/ProjectAnalytics'));
const ProfileView = view(() => import('./components/profile/ProfileView'));
const SettingsView = view(() => import('./components/settings/SettingsView'));

const TaskDetailModal = lazy(() => import('./components/kanban/TaskDetailModal'));
const CreateTaskModal = lazy(() => import('./components/kanban/CreateTaskModal'));
const CommitModal = lazy(() => import('./components/code/CommitModal'));
const AiTaskGeneratorModal = lazy(() => import('./components/ai/AiTaskGeneratorModal'));
const AiCopilotDrawer = lazy(() => import('./components/ai/AiCopilotDrawer'));
const NewProjectModal = lazy(() => import('./components/project/NewProjectModal'));
const LandingPage = lazy(() => import('./components/landing/LandingPage'));

const VIEWS = {
  projects: ProjectsView,
  kanban: KanbanBoard,
  backlog: BacklogView,
  timeline: TimelineView,
  members: ProjectMembersView,
  repositories: RepositoriesView,
  repo: RepoExplorer,
  commits: CommitHistory,
  activity: ActivityView,
  chat: TeamChat,
  analytics: ProjectAnalytics,
  profile: ProfileView,
  settings: SettingsView
};

/** Startup placeholder: the workspace frame in skeleton glass, so nothing jumps when it loads. */
function FullScreenStatus({ message }) {
  return (
    <div className="flex h-screen w-full flex-col gap-3.5 bg-[var(--ice-bg)] p-4" aria-busy="true">
      <div className="glass-skeleton h-14 rounded-2xl" />
      <div className="flex flex-1 gap-3.5">
        <div className="glass-skeleton hidden w-56 rounded-2xl md:block" />
        <div className="glass-skeleton flex flex-1 items-center justify-center rounded-3xl">
          <p role="status" className="relative z-10 text-xs font-medium text-slate-600 dark:text-zinc-400">{message}</p>
        </div>
      </div>
    </div>
  );
}

/** Placeholder while a view's code downloads. */
function ViewSkeleton() {
  return (
    <div className="h-full p-5 space-y-3" aria-busy="true" aria-label="Loading view">
      <div className="glass-skeleton h-8 w-1/3 rounded-xl" />
      <div className="glass-skeleton h-full rounded-2xl" />
    </div>
  );
}

function MainLayout() {
  const { loadingProjects } = useWorkspace();
  const {
    activeTab,
    selectedTask,
    isCreateTaskModalOpen,
    isCommitModalOpen,
    isAiGeneratorOpen,
    isAiCopilotOpen,
    isNewProjectModalOpen
  } = useProjectUI();
  const { setIsNewProjectModalOpen } = useProjectActions();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Stable so the memoised Navbar and Sidebar are not re-rendered by MainLayout.
  const toggleMobileMenu = useCallback(() => setIsMobileMenuOpen((open) => !open), []);
  const closeMobileMenu = useCallback(() => setIsMobileMenuOpen(false), []);
  const openNewProject = useCallback(() => setIsNewProjectModalOpen(true), [setIsNewProjectModalOpen]);
  const closeNewProject = useCallback(() => setIsNewProjectModalOpen(false), [setIsNewProjectModalOpen]);

  const showTaskDetail = useOpenedOnce(Boolean(selectedTask));
  const showCreateTask = useOpenedOnce(isCreateTaskModalOpen);
  const showCommit = useOpenedOnce(isCommitModalOpen);
  const showAiGenerator = useOpenedOnce(isAiGeneratorOpen);
  const showCopilot = useOpenedOnce(isAiCopilotOpen);
  const showNewProject = useOpenedOnce(isNewProjectModalOpen);

  if (loadingProjects) return <FullScreenStatus message="Launching kyraAI Workspace..." />;

  const ActiveView = VIEWS[activeTab];

  return (
    <div className="flex min-h-screen flex-col bg-[var(--ice-bg)] text-slate-900 dark:text-zinc-100 selection:bg-kyra-500/20 selection:text-slate-900 dark:selection:text-white transition-colors duration-300 relative">
      {/* Top Navbar */}
      <div className="z-30 relative">
        <Navbar
          isMobileMenuOpen={isMobileMenuOpen}
          onToggleMobileMenu={toggleMobileMenu}
          onOpenNewProjectModal={openNewProject}
        />
      </div>

      <div className="flex flex-1 overflow-hidden relative z-10 px-4 pb-4 pt-3.5 gap-3.5">
        {/* Left Sidebar */}
        <div className="flex z-10 rounded-2xl overflow-hidden shrink-0">
          <Sidebar isMobileOpen={isMobileMenuOpen} onCloseMobile={closeMobileMenu} />
        </div>

        {/* Main Content Area */}
        <main className="flex-1 overflow-hidden flex flex-col relative z-10 rounded-3xl glass-panel">
          <div className="flex-1 overflow-hidden relative z-10 rounded-3xl">
            <Suspense fallback={<ViewSkeleton />}>
              {/* Each view settles in on its own (keyed remount): no exit, so switching never waits. */}
              {ActiveView && (
                <motion.div key={activeTab} className="h-full" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={ENTER}>
                  <ActiveView />
                </motion.div>
              )}
            </Suspense>
          </div>
        </main>
      </div>

      {/* Modals & drawers: downloaded on first open */}
      <Suspense fallback={null}>
        {showTaskDetail && <TaskDetailModal />}
        {showCreateTask && <CreateTaskModal />}
        {showCommit && <CommitModal />}
        {showAiGenerator && <AiTaskGeneratorModal />}
        {showCopilot && <AiCopilotDrawer />}
        {showNewProject && <NewProjectModal isOpen={isNewProjectModalOpen} onClose={closeNewProject} />}
      </Suspense>
      <LoginModal />
    </div>
  );
}

function AppContent() {
  const { isAuthenticated, loading } = useAuth();

  if (loading) return <FullScreenStatus message="Connecting to kyraAI..." />;

  // Unauthenticated visitors see the landing page; signed-in users never download it.
  if (!isAuthenticated) {
    return (
      <>
        <Suspense fallback={null}>
          <LandingPage />
        </Suspense>
        <LoginModal />
      </>
    );
  }

  return (
    <ProjectProvider>
      <MainLayout />
    </ProjectProvider>
  );
}

export default function App() {
  return (
    // reducedMotion="user": framer-motion drops transform/layout animation when the OS asks for less motion.
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <AuthProvider>
          <AppContent />
        </AuthProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}
