import React, { useState, useRef } from 'react';
import {
  Sparkles,
  ArrowRight,
  Zap,
  FolderGit2,
  Cpu,
  CheckCircle2,
  Layers,
  Terminal,
  Bot,
  GitBranch,
  Check,
  ChevronRight,
  TrendingUp,
  Network,
  GitFork,
  FolderTree,
  Palette,
  FileCode,
  Download,
  MousePointerClick
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import ThemeSwitcher from '../common/ThemeSwitcher';

function KyraMark({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="kyraHeroGrad" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2E78D2" />
          <stop offset="100%" stopColor="#1C4C8E" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="10" fill="url(#kyraHeroGrad)" />
      <line x1="11" y1="10" x2="11" y2="30" stroke="white" strokeWidth="3.5" strokeLinecap="round" />
      <line x1="11" y1="20" x2="29" y2="10" stroke="white" strokeWidth="3.5" strokeLinecap="round" />
      <line x1="11" y1="20" x2="29" y2="30" stroke="white" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  );
}

function Gyroscope3D() {
  return (
    <div className="relative w-16 h-16 sm:w-20 sm:h-20 perspective-container preserve-3d animate-spin-3d">
      <div className="absolute inset-0 rounded-full border-2 border-kyra-500/60 dark:border-sky-400/50 shadow-[0_0_20px_rgba(46,120,210,0.25)] [transform:rotateX(60deg)_rotateY(20deg)]" />
      <div className="absolute inset-1.5 rounded-full border-2 border-sky-400/70 shadow-[0_0_20px_rgba(56,189,248,0.25)] [transform:rotateX(-45deg)_rotateY(45deg)]" />
      <div className="absolute inset-3 rounded-full bg-gradient-to-tr from-kyra-600 via-sky-400 to-kyra-200 opacity-85 blur-[1px] animate-pulse" />
      <div className="absolute inset-4 rounded-xl glass-subpanel [transform:rotateZ(45deg)]" />
    </div>
  );
}

export default function LandingPage() {
  const { openAuthModal } = useAuth();
  const [activeFeatureTab, setActiveFeatureTab] = useState('kanban');

  const heroRef = useRef(null);
  const [tilt, setTilt] = useState({ rx: 4, ry: -4, glareX: 50, glareY: 50 });

  const handleMouseMove = (e) => {
    if (!heroRef.current) return;
    const rect = heroRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const cx = rect.width / 2;
    const cy = rect.height / 2;

    const rx = ((y - cy) / cy) * -8;
    const ry = ((x - cx) / cx) * 8;
    const glareX = (x / rect.width) * 100;
    const glareY = (y / rect.height) * 100;

    setTilt({ rx, ry, glareX, glareY });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 3, ry: -3, glareX: 50, glareY: 50 });
  };

  return (
    <div className="min-h-screen bg-[var(--ice-bg)] text-slate-900 dark:text-zinc-100 font-sans selection:bg-kyra-500/20 relative overflow-x-hidden transition-colors duration-300">
      {/* ── Top Header (Frosted Glass Shell) ── */}
      <header className="sticky top-0 z-50 px-4 pt-3.5">
        <div className="glass-shell max-w-7xl mx-auto px-5 h-14 rounded-2xl flex items-center justify-between">
          <div className="flex items-center gap-2.5 cursor-pointer" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
            <KyraMark size={28} />
            <div className="flex items-center gap-2">
              <span className="font-display font-extrabold text-lg tracking-tight text-slate-900 dark:text-zinc-100">kyraAI</span>
              <span className="glass-badge hidden sm:inline-block text-[10px] font-mono px-2 py-0.5 rounded-full font-semibold">
                Workspace 2.0
              </span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-7 text-xs font-semibold text-slate-700 dark:text-zinc-300">
            <a href="#workflow" className="hover:text-slate-900 dark:hover:text-white transition-colors">Agile Workflow</a>
            <a href="#workflow" onClick={() => setActiveFeatureTab('git')} className="hover:text-slate-900 dark:hover:text-white transition-colors">Git Explorer</a>
            <a href="#workflow" onClick={() => setActiveFeatureTab('ai')} className="hover:text-slate-900 dark:hover:text-white transition-colors">Dual AI Engine</a>
            <a href="#architecture" className="hover:text-slate-900 dark:hover:text-white transition-colors">Architecture</a>
          </nav>

          <div className="flex items-center gap-2.5">
            <ThemeSwitcher />
            <button
              onClick={() => openAuthModal('login')}
              className="glass-control text-xs font-semibold px-3.5 py-1.5 rounded-xl"
            >
              Sign In
            </button>
            <button
              onClick={() => openAuthModal('register')}
              className="app-btn-primary rounded-xl px-4 py-1.5 text-xs"
            >
              <span>Get Started</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10">
        {/* ── Hero Section ── */}
        <section className="pt-14 pb-10 px-6 max-w-7xl mx-auto text-center">
          <div className="glass-control inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs mb-6">
            <span className="flex h-2 w-2 rounded-full bg-sky-500 animate-pulse" />
            <span className="font-bold text-slate-900 dark:text-zinc-100">kyraAI 2.0</span>
            <span className="text-slate-400 dark:text-zinc-500">•</span>
            <span className="text-kyra-800 dark:text-sky-300 font-semibold">Agile Kanban · Git Sync · Dual AI</span>
          </div>

          <h1 className="font-display text-3xl sm:text-5xl md:text-[3.25rem] font-extrabold tracking-tight leading-[1.15] text-slate-900 dark:text-zinc-100 max-w-4xl mx-auto mb-5">
            Orchestrate sprints, code, and local AI in{' '}
            <span className="bg-clip-text text-transparent bg-gradient-to-r from-kyra-800 via-kyra-600 to-sky-500 dark:from-sky-300 dark:via-kyra-300 dark:to-white">
              one frosted glass stream.
            </span>
          </h1>

          <p className="text-sm sm:text-base md:text-lg text-slate-700 dark:text-zinc-400 max-w-2xl mx-auto leading-relaxed mb-8">
            Stop switching tabs between Jira, GitHub, and AI assistants. kyraAI connects Kanban task delivery,
            built-in repository exploration, and native Ollama & Gemini intelligence in a fluid glass workspace.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 max-w-xl mx-auto mb-10">
            <button
              onClick={() => openAuthModal('register')}
              className="app-btn-primary w-full sm:w-auto px-6 py-3 rounded-xl text-xs sm:text-sm"
            >
              <span>Launch Workspace Free</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              onClick={() => openAuthModal('login')}
              className="app-btn-secondary w-full sm:w-auto px-5 py-3 rounded-xl text-xs sm:text-sm"
            >
              <span>Explore Demo Account</span>
            </button>
            <a
              href="/kyraAI_System_Analysis_and_Requirements_Report.pdf"
              download="kyraAI_System_Analysis_and_Requirements_Report.pdf"
              className="glass-control flex items-center justify-center gap-2 w-full sm:w-auto px-5 py-3 rounded-xl text-xs sm:text-sm font-semibold hover:text-cyan-600 dark:hover:text-cyan-300 transition-colors shadow-[0_0_15px_rgba(34,211,238,0.1)]"
            >
              <Download className="h-4 w-4 text-cyan-600 dark:text-cyan-300" />
              <span>Specs Report (PDF)</span>
            </a>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-8 text-xs text-slate-700 dark:text-zinc-300 font-medium">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-kyra-700 dark:text-sky-400" />
              100% Free & Open Source
            </span>
            <span className="flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5 text-kyra-700 dark:text-sky-400" />
              Ollama Local (`llama3.2`)
            </span>
            <span className="flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-kyra-700 dark:text-sky-400" />
              Google Gemini 2.5 Flash
            </span>
          </div>
        </section>

        {/* ── 3D Interactive Frosted Workspace Mockup ── */}
        <section className="px-6 py-6 max-w-6xl mx-auto perspective-container">
          <div
            ref={heroRef}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            className="relative preserve-3d transition-transform duration-200 ease-out cursor-default"
            style={{
              transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
              transformStyle: 'preserve-3d'
            }}
          >
            {/* 3D Floating Badge 1 */}
            <div
              className="glass-modal absolute -top-7 -left-3 sm:-left-6 z-30 hidden sm:flex items-center gap-3 rounded-2xl p-3.5 animate-float pointer-events-none"
              style={{ transform: 'translateZ(50px)' }}
            >
              <div className="glass-badge h-9 w-9 rounded-xl flex items-center justify-center">
                <TrendingUp className="h-4 w-4" />
              </div>
              <div className="text-left">
                <p className="text-[10px] uppercase tracking-wider text-slate-600 dark:text-zinc-400 font-bold">Active Sprint</p>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-zinc-100">84% Delivered</span>
                  <span className="text-[10px] text-kyra-800 dark:text-sky-300 font-mono font-bold">+12 pts ahead</span>
                </div>
                <div className="glass-track w-24 h-1.5 rounded-full overflow-hidden mt-1">
                  <div className="bg-gradient-to-r from-kyra-700 to-sky-400 h-full w-[84%]" />
                </div>
              </div>
            </div>

            {/* 3D Floating Badge 2 */}
            <div
              className="glass-modal absolute -top-8 -right-3 sm:-right-6 z-30 hidden sm:flex items-center gap-3 rounded-2xl p-3.5 animate-float-alt pointer-events-none"
              style={{ transform: 'translateZ(60px)' }}
            >
              <div className="glass-badge h-9 w-9 rounded-xl flex items-center justify-center">
                <Bot className="h-4 w-4" />
              </div>
              <div className="text-left">
                <div className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-sky-500 animate-pulse" />
                  <p className="text-[10px] uppercase tracking-wider text-kyra-800 dark:text-sky-300 font-bold">Ollama + Gemini</p>
                </div>
                <p className="text-xs font-mono font-bold text-slate-900 dark:text-zinc-100">llama3.2 · 46 tok/s</p>
                <p className="text-[10px] text-slate-600 dark:text-zinc-400">Dual AI Engine Ready</p>
              </div>
            </div>

            {/* 3D Floating Badge 3 */}
            <div
              className="glass-modal absolute -bottom-5 -right-2 sm:-right-5 z-30 hidden md:flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 animate-float-slow-alt pointer-events-none"
              style={{ transform: 'translateZ(40px)' }}
            >
              <GitBranch className="h-4 w-4 text-kyra-700 dark:text-sky-400" />
              <div className="text-left text-[11px]">
                <span className="text-slate-600 dark:text-zinc-400">Commit merged: </span>
                <span className="text-slate-900 dark:text-zinc-100 font-mono font-bold">auto-resolved KYRA-102</span>
              </div>
            </div>

            {/* Main Workspace Glass Window */}
            <div className="glass-panel rounded-[2rem] p-3 sm:p-4 relative overflow-hidden">
              <div
                className="absolute inset-0 pointer-events-none rounded-[2rem] transition-opacity duration-300"
                style={{
                  background: `radial-gradient(600px circle at ${tilt.glareX}% ${tilt.glareY}%, var(--glare-color), transparent 60%)`
                }}
              />

              <div className="glass-shell rounded-[1.5rem] overflow-hidden">
                <div className="glass-column-header h-11 px-5 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="h-2.5 w-2.5 rounded-full bg-kyra-700/60 dark:bg-zinc-600" />
                    <div className="h-2.5 w-2.5 rounded-full bg-kyra-500/60 dark:bg-zinc-500" />
                    <div className="h-2.5 w-2.5 rounded-full bg-sky-400/80 dark:bg-sky-400/70" />
                    <span className="ml-3 font-mono text-xs text-slate-700 dark:text-zinc-300 flex items-center gap-1.5 font-medium">
                      <FolderGit2 className="h-3.5 w-3.5 text-kyra-700 dark:text-sky-400" />
                      kyraAI / smart-campus-ai
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="glass-badge text-[11px] font-mono px-2.5 py-0.5 rounded-full font-semibold flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-sky-500 animate-pulse" />
                      Local Ollama + Gemini Ready
                    </span>
                  </div>
                </div>

                <div className="border-b glass-divider px-5 py-2.5 glass-subpanel border-x-0 border-t-0 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-4">
                    <span className="text-slate-900 dark:text-zinc-100 font-bold border-b-2 border-kyra-600 dark:border-sky-400 pb-1 -mb-3">
                      Kanban Board
                    </span>
                    <span className="text-slate-600 dark:text-zinc-400 font-medium">Git Explorer</span>
                    <span className="text-slate-600 dark:text-zinc-400 font-medium">Commit History</span>
                    <span className="text-slate-600 dark:text-zinc-400 font-medium">AI Breakdown</span>
                  </div>
                  <div className="text-[11px] text-slate-700 dark:text-zinc-300 font-semibold">
                    Sprint 4: 18/22 Tasks
                  </div>
                </div>

                <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-3.5 text-left">
                  {/* Column 1 */}
                  <div className="glass-column rounded-2xl p-3.5 flex flex-col space-y-2.5">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-zinc-300">
                      <span className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-kyra-600 dark:bg-sky-400" />
                        TO DO (2)
                      </span>
                      <span className="text-[10px] text-slate-600 dark:text-zinc-400 font-mono">8 pts</span>
                    </div>

                    <div className="glass-card-surface rounded-xl p-3 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] font-mono text-kyra-800 dark:text-sky-300 font-bold">
                        <span>CAMPUS-104</span>
                        <span className="glass-badge px-1.5 py-0.5 rounded">HIGH</span>
                      </div>
                      <p className="text-xs font-bold text-slate-900 dark:text-zinc-100">Dockerize Ollama local LLM</p>
                      <p className="text-[11px] text-slate-600 dark:text-zinc-400 leading-relaxed">
                        Configure docker-compose with persistent llama3.2 volumes and network bridge.
                      </p>
                    </div>

                    <div className="glass-card-surface rounded-xl p-3 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] font-mono text-kyra-800 dark:text-sky-300 font-bold">
                        <span>CAMPUS-107</span>
                        <span className="glass-badge px-1.5 py-0.5 rounded">MEDIUM</span>
                      </div>
                      <p className="text-xs font-bold text-slate-900 dark:text-zinc-100">3-Theme Glassmorphism UI</p>
                      <p className="text-[11px] text-slate-600 dark:text-zinc-400 leading-relaxed">
                        Switch seamlessly between Icy Cool, Mist Frost, and True Dark frosted glass.
                      </p>
                    </div>
                  </div>

                  {/* Column 2 */}
                  <div className="glass-column rounded-2xl p-3.5 flex flex-col space-y-2.5">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-zinc-300">
                      <span className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-sky-500 animate-pulse" />
                        IN PROGRESS (2)
                      </span>
                      <span className="text-[10px] text-slate-600 dark:text-zinc-400 font-mono">11 pts</span>
                    </div>

                    <div className="glass-card-surface rounded-xl p-3 space-y-2">
                      <div className="flex items-center justify-between text-[10px] font-mono text-kyra-800 dark:text-sky-300 font-bold">
                        <span>CAMPUS-102</span>
                        <span className="glass-badge px-1.5 py-0.5 rounded font-bold">ACTIVE</span>
                      </div>
                      <p className="text-xs font-bold text-slate-900 dark:text-zinc-100">Dual AI Engine Model Toggle</p>
                      <p className="text-[11px] text-slate-600 dark:text-zinc-400 leading-relaxed">
                        Support Gemini 2.5 Flash selector & live key verification testing.
                      </p>
                      <div className="glass-track w-full h-1.5 rounded-full overflow-hidden mt-1">
                        <div className="bg-gradient-to-r from-kyra-700 to-sky-400 h-full w-[75%]" />
                      </div>
                    </div>

                    <div className="glass-card-surface rounded-xl p-3 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] font-mono text-kyra-800 dark:text-sky-300 font-bold">
                        <span>CAMPUS-105</span>
                        <span className="glass-badge px-1.5 py-0.5 rounded">DEV</span>
                      </div>
                      <p className="text-xs font-bold text-slate-900 dark:text-zinc-100">Socket.io Real-time Chat</p>
                      <p className="text-[11px] text-slate-600 dark:text-zinc-400 leading-relaxed">
                        Broadcast team channel messages and AI generated responses instantly.
                      </p>
                    </div>
                  </div>

                  {/* Column 3 */}
                  <div className="glass-column rounded-2xl p-3.5 flex flex-col space-y-2.5">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-zinc-300">
                      <span className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-ice-navy dark:bg-sky-300" />
                        DONE / SHIPPED
                      </span>
                      <span className="text-[10px] text-slate-600 dark:text-zinc-400 font-mono">15 pts</span>
                    </div>

                    <div className="glass-card-surface rounded-xl p-2.5 space-y-1 opacity-85">
                      <div className="flex items-center justify-between text-[10px] font-mono text-kyra-800 dark:text-sky-300 font-bold">
                        <span>CAMPUS-101</span>
                        <span>DONE</span>
                      </div>
                      <p className="text-xs font-semibold text-slate-600 dark:text-zinc-400 line-through">
                        JWT Authentication & SQLite DB
                      </p>
                    </div>

                    <div className="glass-card-surface mt-auto rounded-xl p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-zinc-100">
                          <Bot className="h-3.5 w-3.5 text-kyra-700 dark:text-sky-400" />
                          <span>kyraAI Copilot</span>
                        </div>
                        <span className="glass-badge text-[9px] font-mono px-1.5 py-0.5 rounded font-bold">
                          llama3.2
                        </span>
                      </div>
                      <p className="glass-subpanel text-[11px] text-slate-700 dark:text-zinc-300 leading-relaxed p-2 rounded-lg">
                        "Feature <strong>CAMPUS-104</strong> has been partitioned into 3 development tasks with verified networking."
                      </p>
                      <button
                        onClick={() => openAuthModal('login')}
                        className="app-btn-primary w-full py-1.5 text-[10px] rounded-lg"
                      >
                        <span>Chat with kyraAI Copilot</span>
                        <ChevronRight className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── Feature Selector ── */}
        <section id="workflow" className="py-16 px-6 max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-widest text-kyra-800 dark:text-sky-400 font-bold">
                Unified Architecture
              </span>
              <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-zinc-100 mt-1">
                Everything your team needs to ship.
              </h2>
            </div>

            <div className="glass-shell flex flex-wrap gap-1.5 p-1.5 rounded-2xl text-xs font-semibold">
              {[
                { id: 'kanban', label: '3D Fluid Kanban' },
                { id: 'coupling', label: 'Task-to-Code Coupling' },
                { id: 'controltree', label: 'The Control Tree' },
                { id: 'ai', label: 'Dual AI Intelligence' },
                { id: 'workspace', label: 'Local Sync & Theming' }
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveFeatureTab(tab.id)}
                  className={`px-3.5 py-2 rounded-xl transition-all duration-200 ${
                    activeFeatureTab === tab.id
                      ? 'glass-active font-bold text-slate-900 dark:text-cyan-100'
                      : 'text-slate-700 dark:text-zinc-300 glass-hover border border-transparent'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {activeFeatureTab === 'kanban' && (
              <>
                <div className="glass-card-surface rounded-3xl p-7 group">
                  <div className="glass-badge h-11 w-11 rounded-2xl flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                    <Layers className="h-5 w-5 text-cyan-600 dark:text-cyan-300" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-100 mb-2">3D Lift & Elevation Physics</h3>
                  <p className="text-slate-700 dark:text-zinc-400 text-xs sm:text-sm leading-relaxed mb-4">
                    Framer Motion fluid elevation lifts cards with velocity-based rotational tilt across X/Y/Z axes and ambient multi-layer drop shadows.
                  </p>
                  <p className="text-xs text-kyra-800 dark:text-sky-300 font-semibold">• Tactile glass card physics</p>
                </div>

                <div className="glass-card-surface rounded-3xl p-7 group">
                  <div className="glass-badge h-11 w-11 rounded-2xl flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                    <Zap className="h-5 w-5 text-cyan-600 dark:text-cyan-300" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-100 mb-2">Water-Drop Release Effect</h3>
                  <p className="text-slate-700 dark:text-zinc-400 text-xs sm:text-sm leading-relaxed mb-4">
                    Cards do not snap rigidly; on drop, spring physics settle the card into place with a subtle expanding cyan liquid ripple wave.
                  </p>
                  <p className="text-xs text-kyra-800 dark:text-sky-300 font-semibold">• Fluid sibling layout animations</p>
                </div>

                <div className="glass-card-surface rounded-3xl p-7 group">
                  <div className="glass-badge h-11 w-11 rounded-2xl flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                    <TrendingUp className="h-5 w-5 text-cyan-600 dark:text-cyan-300" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-100 mb-2">Velocity & Sprint Capacity</h3>
                  <p className="text-slate-700 dark:text-zinc-400 text-xs sm:text-sm leading-relaxed mb-4">
                    Live story point accounting per column, priority badges, overdue milestone calculations, and automated sprint burn-up analytics.
                  </p>
                  <p className="text-xs text-kyra-800 dark:text-sky-300 font-semibold">• Real-time capacity counters</p>
                </div>
              </>
            )}

            {activeFeatureTab === 'coupling' && (
              <>
                <div className="glass-card-surface rounded-3xl p-7 group">
                  <div className="glass-badge h-11 w-11 rounded-2xl flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                    <Network className="h-5 w-5 text-cyan-600 dark:text-cyan-300" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-100 mb-2">Interactive Bézier Coupling</h3>
                  <p className="text-slate-700 dark:text-zinc-400 text-xs sm:text-sm leading-relaxed mb-4">
                    Click any task card to activate Connection Mode, generating a glowing cyan cubic Bézier curve that tracks your cursor across the canvas.
                  </p>
                  <p className="text-xs text-kyra-800 dark:text-sky-300 font-semibold">• Spatial code-to-task linking</p>
                </div>

                <div className="glass-card-surface rounded-3xl p-7 group">
                  <div className="glass-badge h-11 w-11 rounded-2xl flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                    <MousePointerClick className="h-5 w-5 text-cyan-600 dark:text-cyan-300" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-100 mb-2">Multi-File Wire Splitting</h3>
                  <p className="text-slate-700 dark:text-zinc-400 text-xs sm:text-sm leading-relaxed mb-4">
                    Connect a single task to multiple files simultaneously. The main spline dynamically splits at a hub into clean individual target branches.
                  </p>
                  <p className="text-xs text-kyra-800 dark:text-sky-300 font-semibold">• 1-to-N dependency visualization</p>
                </div>

                <div className="glass-card-surface rounded-3xl p-7 group">
                  <div className="glass-badge h-11 w-11 rounded-2xl flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                    <FileCode className="h-5 w-5 text-cyan-600 dark:text-cyan-300" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-100 mb-2">Magnetic Snap & File Ports</h3>
                  <p className="text-slate-700 dark:text-zinc-400 text-xs sm:text-sm leading-relaxed mb-4">
                    Wires magnetically snap to target file ports in the collapsible project directory tree, instantly saving associations to the database.
                  </p>
                  <p className="text-xs text-kyra-800 dark:text-sky-300 font-semibold">• Zero-friction code mapping</p>
                </div>
              </>
            )}

            {activeFeatureTab === 'controltree' && (
              <>
                <div className="glass-card-surface rounded-3xl p-7 group">
                  <div className="glass-badge h-11 w-11 rounded-2xl flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                    <GitBranch className="h-5 w-5 text-cyan-600 dark:text-cyan-300" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-100 mb-2">Main Trunk & Curved Forks</h3>
                  <p className="text-slate-700 dark:text-zinc-400 text-xs sm:text-sm leading-relaxed mb-4">
                    A prominent central horizontal line represents the Main Branch, with smooth Bézier curve forks branching dynamically underneath.
                  </p>
                  <p className="text-xs text-kyra-800 dark:text-sky-300 font-semibold">• Visual branch topology</p>
                </div>

                <div className="glass-card-surface rounded-3xl p-7 group">
                  <div className="glass-badge h-11 w-11 rounded-2xl flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                    <GitFork className="h-5 w-5 text-cyan-600 dark:text-cyan-300" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-100 mb-2">Dynamic Branch Creation</h3>
                  <p className="text-slate-700 dark:text-zinc-400 text-xs sm:text-sm leading-relaxed mb-4">
                    Click "Create New Branch" to fork feature branches from any historical commit node, maintaining individual branch timelines and commit actions.
                  </p>
                  <p className="text-xs text-kyra-800 dark:text-sky-300 font-semibold">• In-app Git branch management</p>
                </div>

                <div className="glass-card-surface rounded-3xl p-7 group">
                  <div className="glass-badge h-11 w-11 rounded-2xl flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                    <FolderTree className="h-5 w-5 text-cyan-600 dark:text-cyan-300" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-100 mb-2">Clickable Commit Node Inspector</h3>
                  <p className="text-slate-700 dark:text-zinc-400 text-xs sm:text-sm leading-relaxed mb-4">
                    Click any circular node along the timeline to open a frosted glass panel detailing files Created, Updated, and Modified in that version.
                  </p>
                  <p className="text-xs text-kyra-800 dark:text-sky-300 font-semibold">• Granular version node auditing</p>
                </div>
              </>
            )}

            {activeFeatureTab === 'ai' && (
              <>
                <div className="glass-card-surface rounded-3xl p-7 group">
                  <div className="glass-badge h-11 w-11 rounded-2xl flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                    <Cpu className="h-5 w-5 text-cyan-600 dark:text-cyan-300" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-100 mb-2">Ollama Local (Offline & Private)</h3>
                  <p className="text-slate-700 dark:text-zinc-400 text-xs sm:text-sm leading-relaxed mb-4">
                    Run `llama3.2` or `mistral` directly on your local workstation. 100% private, zero token costs, and full air-gapped security.
                  </p>
                  <p className="text-xs text-kyra-800 dark:text-sky-300 font-semibold">• Zero-cost on-device LLMs</p>
                </div>

                <div className="glass-card-surface rounded-3xl p-7 group">
                  <div className="glass-badge h-11 w-11 rounded-2xl flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                    <Sparkles className="h-5 w-5 text-cyan-600 dark:text-cyan-300" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-100 mb-2">Google Gemini 2.5 Flash Cloud</h3>
                  <p className="text-slate-700 dark:text-zinc-400 text-xs sm:text-sm leading-relaxed mb-4">
                    Connect official Google AI Studio tokens for advanced reasoning, complex architectural analysis, and instant code review assistance.
                  </p>
                  <p className="text-xs text-kyra-800 dark:text-sky-300 font-semibold">• Live dual-provider switcher</p>
                </div>

                <div className="glass-card-surface rounded-3xl p-7 group">
                  <div className="glass-badge h-11 w-11 rounded-2xl flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                    <Bot className="h-5 w-5 text-cyan-600 dark:text-cyan-300" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-100 mb-2">AI Task Breakdown & Commits</h3>
                  <p className="text-slate-700 dark:text-zinc-400 text-xs sm:text-sm leading-relaxed mb-4">
                    Describe any feature in plain English. AI decomposes it into estimated Kanban tasks and auto-drafts Conventional Commit messages.
                  </p>
                  <p className="text-xs text-kyra-800 dark:text-sky-300 font-semibold">• 1-click auto-insertion to sprint</p>
                </div>
              </>
            )}

            {activeFeatureTab === 'workspace' && (
              <>
                <div className="glass-card-surface rounded-3xl p-7 group">
                  <div className="glass-badge h-11 w-11 rounded-2xl flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                    <FolderTree className="h-5 w-5 text-cyan-600 dark:text-cyan-300" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-100 mb-2">Top Navigation File Menu</h3>
                  <p className="text-slate-700 dark:text-zinc-400 text-xs sm:text-sm leading-relaxed mb-4">
                    Hover frosted glass dropdown with "Open File" and "Open Folder" triggers powered by the native File System Access API for local sync.
                  </p>
                  <p className="text-xs text-kyra-800 dark:text-sky-300 font-semibold">• Native directory ingestion</p>
                </div>

                <div className="glass-card-surface rounded-3xl p-7 group">
                  <div className="glass-badge h-11 w-11 rounded-2xl flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                    <Palette className="h-5 w-5 text-cyan-600 dark:text-cyan-300" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-100 mb-2">3-Theme Glassmorphism Engine</h3>
                  <p className="text-slate-700 dark:text-zinc-400 text-xs sm:text-sm leading-relaxed mb-4">
                    Toggle seamlessly between Icy Cool, Mist Frost, and true obsidian Dark Mode (#0a0a0a) with zero warm colors and refined soft blue glows.
                  </p>
                  <p className="text-xs text-kyra-800 dark:text-sky-300 font-semibold">• Monochromatic cool palette</p>
                </div>

                <div className="glass-card-surface rounded-3xl p-7 group">
                  <div className="glass-badge h-11 w-11 rounded-2xl flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                    <Terminal className="h-5 w-5 text-cyan-600 dark:text-cyan-300" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-100 mb-2">Real-Time Team Sockets</h3>
                  <p className="text-slate-700 dark:text-zinc-400 text-xs sm:text-sm leading-relaxed mb-4">
                    Instant sub-100ms multi-user synchronization for task drag-and-drop, branch commits, team channel chat, and member presence.
                  </p>
                  <p className="text-xs text-kyra-800 dark:text-sky-300 font-semibold">• Socket.io event broadcasting</p>
                </div>
              </>
            )}
          </div>
        </section>

        {/* ── 3D Visual Figure Section ── */}
        <section id="architecture" className="py-12 px-6 max-w-5xl mx-auto">
          <div className="glass-panel rounded-[2.25rem] p-8 sm:p-10 flex flex-col md:flex-row items-center justify-between gap-8">
            <div className="max-w-xl text-left">
              <span className="text-[11px] font-mono uppercase tracking-widest text-kyra-800 dark:text-sky-400 font-bold">
                Zero Cloud Lock-in
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-zinc-100 mt-1 mb-3">
                Built on Clean Code & Local-First Stack
              </h2>
              <p className="text-slate-700 dark:text-zinc-400 text-xs sm:text-sm leading-relaxed mb-4">
                kyraAI operates with SQLite/Prisma local databases, JWT authentication, and native Docker containers.
                Everything lives on your machine—or deploys effortlessly to your private server.
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs font-mono text-slate-800 dark:text-zinc-200 font-medium">
                <div className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 text-kyra-700 dark:text-sky-400" />
                  <span>React 19 + Tailwind</span>
                </div>
                <div className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 text-kyra-700 dark:text-sky-400" />
                  <span>Node.js Express + Prisma</span>
                </div>
                <div className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 text-kyra-700 dark:text-sky-400" />
                  <span>Socket.io Real-time</span>
                </div>
                <div className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 text-kyra-700 dark:text-sky-400" />
                  <span>Ollama LLM Container</span>
                </div>
              </div>
            </div>

            <div className="glass-card-surface flex flex-col items-center justify-center p-6 rounded-3xl">
              <Gyroscope3D />
              <span className="mt-4 font-mono text-[11px] text-kyra-900 dark:text-sky-300 font-bold tracking-wider">
                kyraAI 3D ENGINE
              </span>
            </div>
          </div>
        </section>

        {/* ── Call To Action Banner ── */}
        <section className="py-16 px-6 max-w-5xl mx-auto text-center">
          <div className="glass-panel rounded-[2.5rem] p-10 sm:p-14 relative overflow-hidden">
            <h2 className="font-display text-3xl sm:text-4xl font-black text-slate-900 dark:text-zinc-100 tracking-tight mb-3">
              Step into frictionless development.
            </h2>
            <p className="text-slate-700 dark:text-zinc-400 text-xs sm:text-sm max-w-xl mx-auto mb-8 leading-relaxed">
              Launch your project with full Agile Kanban, Git auto-linking, and native Dual AI intelligence today.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5">
              <button
                onClick={() => openAuthModal('register')}
                className="app-btn-primary w-full sm:w-auto px-7 py-3.5 rounded-xl text-xs sm:text-sm"
              >
                <span>Create Free Workspace</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                onClick={() => openAuthModal('login')}
                className="app-btn-secondary w-full sm:w-auto px-6 py-3.5 rounded-xl text-xs sm:text-sm"
              >
                Sign In with Existing Account
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* ── Footer ── */}
      <footer className="glass-shell border-x-0 border-b-0 py-7 px-6 text-xs text-slate-700 dark:text-zinc-400">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="font-display font-bold text-slate-900 dark:text-zinc-100">kyraAI</span>
            <span>—</span>
            <span>Agile Project & Code Intelligence Platform</span>
          </div>

          <div className="flex items-center gap-2 text-kyra-800 dark:text-sky-300 font-mono text-[11px] font-semibold">
            <span className="h-2 w-2 rounded-full bg-sky-500 animate-pulse" />
            <span>Local AI & Backend Operational (Port 5000 / 11434)</span>
          </div>

          <div>
            <span>© {new Date().getFullYear()} kyraAI. Built for high-velocity teams.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
