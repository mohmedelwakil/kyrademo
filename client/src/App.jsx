import React, { useState } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import { ProjectProvider, useProject } from './context/ProjectContext';

import Navbar from './components/common/Navbar';
import Sidebar from './components/common/Sidebar';
import KanbanBoard from './components/kanban/KanbanBoard';
import BacklogView from './components/kanban/BacklogView';
import TimelineView from './components/timeline/TimelineView';
import RepoExplorer from './components/code/RepoExplorer';
import CommitHistory from './components/code/CommitHistory';
import ActivityView from './components/activity/ActivityView';
import TeamChat from './components/chat/TeamChat';
import ProjectAnalytics from './components/analytics/ProjectAnalytics';
import ProfileView from './components/profile/ProfileView';
import SettingsView from './components/settings/SettingsView';
import ProjectMembersView from './components/project/ProjectMembersView';
import ProjectsView from './components/project/ProjectsView';

import TaskDetailModal from './components/kanban/TaskDetailModal';
import CreateTaskModal from './components/kanban/CreateTaskModal';
import CommitModal from './components/code/CommitModal';
import AiTaskGeneratorModal from './components/ai/AiTaskGeneratorModal';
import AiCopilotDrawer from './components/ai/AiCopilotDrawer';
import NewProjectModal from './components/project/NewProjectModal';
import LoginModal from './components/auth/LoginModal';
import LandingPage from './components/landing/LandingPage';
import { useAuth } from './context/AuthContext';

function MainLayout() {
  const { activeTab, loadingProjects, isNewProjectModalOpen, setIsNewProjectModalOpen } = useProject();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  if (loadingProjects) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-[var(--ice-bg)] text-slate-900 dark:text-zinc-100">
        <div className="glass-modal px-8 py-6 rounded-3xl flex flex-col items-center gap-3 animate-spring-modal">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-kyra-500 border-t-transparent"></div>
          <p className="text-xs text-slate-600 dark:text-zinc-400 font-medium">Launching kyraAI Workspace...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--ice-bg)] text-slate-900 dark:text-zinc-100 selection:bg-kyra-500/20 selection:text-slate-900 dark:selection:text-white transition-colors duration-300 relative">
      {/* Top Navbar */}
      <div className="z-30 relative">
        <Navbar
          isMobileMenuOpen={isMobileMenuOpen}
          onToggleMobileMenu={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          onOpenNewProjectModal={() => setIsNewProjectModalOpen(true)}
        />
      </div>

      <div className="flex flex-1 overflow-hidden relative z-10 px-4 pb-4 pt-3.5 gap-3.5">
        {/* Left Sidebar */}
        <div className="flex z-10 rounded-2xl overflow-hidden shrink-0">
          <Sidebar
            isMobileOpen={isMobileMenuOpen}
            onCloseMobile={() => setIsMobileMenuOpen(false)}
          />
        </div>

        {/* Main Content Area */}
        <main className="flex-1 overflow-hidden flex flex-col relative z-10 rounded-3xl glass-panel">
          {/* Active View Router */}
          <div className="flex-1 overflow-hidden relative z-10 rounded-3xl">
            {activeTab === 'projects' && <ProjectsView />}
            {activeTab === 'kanban' && <KanbanBoard />}
            {activeTab === 'backlog' && <BacklogView />}
            {activeTab === 'timeline' && <TimelineView />}
            {activeTab === 'members' && <ProjectMembersView />}
            {activeTab === 'repo' && <RepoExplorer />}
            {activeTab === 'commits' && <CommitHistory />}
            {activeTab === 'activity' && <ActivityView />}
            {activeTab === 'chat' && <TeamChat />}
            {activeTab === 'analytics' && <ProjectAnalytics />}
            {activeTab === 'profile' && <ProfileView />}
            {activeTab === 'settings' && <SettingsView />}
          </div>
        </main>
      </div>

      {/* Modals & Drawers */}
      <TaskDetailModal />
      <CreateTaskModal />
      <CommitModal />
      <AiTaskGeneratorModal />
      <AiCopilotDrawer />
      <LoginModal />
      <NewProjectModal
        isOpen={isNewProjectModalOpen}
        onClose={() => setIsNewProjectModalOpen(false)}
      />
    </div>
  );
}

function AppContent() {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-[var(--ice-bg)] text-slate-900 dark:text-zinc-100">
        <div className="glass-modal px-8 py-6 rounded-3xl flex flex-col items-center gap-3 animate-spring-modal">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-kyra-500 border-t-transparent"></div>
          <p className="text-xs text-slate-600 dark:text-zinc-400 font-medium">Connecting to kyraAI...</p>
        </div>
      </div>
    );
  }

  // Strict Authentication Guard: Unauthenticated visitors see the 3D Landing Page
  if (!isAuthenticated) {
    return (
      <>
        <LandingPage />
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
    <ThemeProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ThemeProvider>
  );
}
