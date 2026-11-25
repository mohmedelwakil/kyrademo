import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, GitBranch, KanbanSquare, ListChecks, Plus, Sparkles, Workflow } from 'lucide-react';
import { KyraMark, KyraWordmark } from '../common/KyraLogo';
import ThemeSwitcher from '../common/ThemeSwitcher';
import { useAuth } from '../../context/AuthContext';
import { ENTER, SPRING } from '../../lib/motion';

// Real screenshots of the app (client/public/landing), 1427×732.
const PREVIEWS = [
  { id: 'board', label: 'Board', Icon: KanbanSquare, src: '/landing/board.webp', alt: 'Kanban board with To do, In progress, Review and Done columns beside the project files panel' },
  { id: 'tree', label: 'Control Tree', Icon: GitBranch, src: '/landing/control-tree.webp', alt: 'Control Tree showing the main branch and two feature branches forking from it' },
  { id: 'sprints', label: 'Sprints', Icon: ListChecks, src: '/landing/sprints.webp', alt: 'Sprint planning view with the active sprint above the backlog' }
];

const STEPS = [
  {
    label: 'Board',
    title: 'Every card knows its code',
    body: 'Link a task to the files it touches. Commit on its branch and the card moves to In progress, ask for a merge and it moves to Review, merge it and it is done.',
    src: '/landing/board.webp',
    focus: '35% 40%'
  },
  {
    label: 'Control Tree',
    title: 'See every branch before it merges',
    body: 'Main is protected. Developers work on their own branches and ask for a merge; admins see each conflict side by side and choose what to keep.',
    src: '/landing/control-tree.webp',
    focus: '62% 45%'
  },
  {
    label: 'AI, with you in charge',
    title: 'AI suggests. People decide.',
    body: 'Break a feature into tasks, even out the team’s workload, or get a combined version of a conflicting file. Nothing is saved until someone approves it, and secrets are removed before a prompt leaves the server.',
    src: '/landing/sprints.webp',
    focus: '60% 20%'
  }
];

const QUESTIONS = [
  ['Is Kyra free to use?', 'Yes. It is open source, and you can run it on your own machine with Node or Docker.'],
  ['Which AI does it use?', 'Ollama running locally, or Google Gemini with your own API key. You choose in Settings, and everything else works without AI.'],
  ['Can I bring an existing project?', 'Yes. Open a folder from File → Open Folder and its files appear in the repository and in the board’s file panel.'],
  ['Who can change what?', 'Each project has Owners, Admins, Developers and Viewers. Only Owners and Admins change main or approve AI suggestions; Viewers can read everything and change nothing.'],
  ['Does my code leave my machine?', 'Not with Ollama. With Gemini, prompts go to Google after API keys, tokens and passwords have been removed.']
];

export default function LandingPage() {
  const { openAuthModal } = useAuth();
  const [preview, setPreview] = useState(PREVIEWS[0]);
  const start = () => openAuthModal('register');
  const signIn = () => openAuthModal('login');

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[var(--ice-bg)] text-slate-900 dark:text-zinc-100">
      <div className="landing-glow pointer-events-none absolute inset-x-0 top-0 h-[960px]" aria-hidden="true" />

      {/* Floating glass nav */}
      <header className="fixed inset-x-0 top-4 z-40 px-4">
        <nav className="glass-shell mx-auto flex max-w-4xl items-center justify-between gap-3 rounded-full py-2 pl-4 pr-2" aria-label="Main">
          <a href="#top" className="flex items-center gap-2">
            <KyraMark size={26} />
            <KyraWordmark className="text-base" />
          </a>
          <div className="hidden items-center gap-6 text-sm font-medium text-slate-700 dark:text-zinc-300 md:flex">
            <a href="#how" className="hover:text-slate-900 dark:hover:text-white">How it works</a>
            <a href="#faq" className="hover:text-slate-900 dark:hover:text-white">Questions</a>
            <a href="/kyraAI_System_Analysis_and_Requirements_Report.pdf" className="hover:text-slate-900 dark:hover:text-white">Specs</a>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="hidden sm:block"><ThemeSwitcher /></div>
            <button onClick={signIn} className="rounded-full px-3 py-2 text-sm font-semibold text-slate-700 hover:text-slate-900 dark:text-zinc-300 dark:hover:text-white">
              Sign in
            </button>
            <button onClick={start} className="app-btn-primary rounded-full px-4 py-2 text-sm">
              Get started
            </button>
          </div>
        </nav>
      </header>

      <main id="top" className="relative">
        {/* Hero: one entrance, staggered */}
        <section className="mx-auto max-w-5xl px-5 pt-36 text-center sm:pt-44">
          <a href="#how" className="glass-control animate-fade-up inline-flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-xs font-medium">
            <span className="rounded-full bg-kyra-700 px-2 py-0.5 font-semibold text-white dark:bg-cyan-700">New</span>
            AI merge proposals, reviewed by people
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
          <h1
            className="animate-fade-up mt-7 text-balance font-display text-[2.25rem] font-extrabold leading-[1.04] tracking-tight sm:text-5xl md:text-6xl lg:text-[4rem]"
            style={{ animationDelay: '60ms' }}
          >
            Tasks, code and AI
            <br />
            in one workspace.
          </h1>
          <p
            className="animate-fade-up mx-auto mt-6 max-w-xl text-base leading-relaxed text-slate-700 dark:text-zinc-300 sm:text-lg"
            style={{ animationDelay: '120ms' }}
          >
            Kyra links every card on your board to the branch and commits that finish it, and keeps an AI copilot one
            click away. Made for university and startup teams.
          </p>
          <div className="animate-fade-up mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row" style={{ animationDelay: '180ms' }}>
            <button onClick={start} className="app-btn-primary w-full rounded-full px-6 py-3 text-sm sm:w-auto">
              Create a workspace
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button onClick={signIn} className="app-btn-secondary w-full rounded-full px-6 py-3 text-sm sm:w-auto">
              Try the demo
            </button>
          </div>
        </section>

        {/* Product preview with tabs */}
        <section className="mx-auto mt-16 max-w-6xl px-4 sm:px-6" aria-label="Product preview">
          <div className="flex justify-center">
            <div className="glass-shell inline-flex gap-1 rounded-full p-1" role="tablist" aria-label="Choose a view">
              {PREVIEWS.map((p) => {
                const active = preview.id === p.id;
                return (
                  <button
                    key={p.id}
                    role="tab"
                    aria-selected={active}
                    onClick={() => setPreview(p)}
                    className={`relative flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-xs font-semibold sm:px-4 sm:text-sm ${active ? 'text-[var(--active-text)]' : 'text-slate-700 hover:text-slate-900 dark:text-zinc-300 dark:hover:text-white'}`}
                  >
                    {active && <motion.span layoutId="landing-tab" transition={SPRING} className="glass-active absolute inset-0 rounded-full" aria-hidden="true" />}
                    <p.Icon className="relative h-4 w-4" aria-hidden="true" />
                    <span className="relative">{p.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="glass-panel mt-6 rounded-[28px] p-2 sm:p-3">
            <div className="relative aspect-[1427/732] overflow-hidden rounded-[20px]">
              <AnimatePresence initial={false}>
                <motion.img
                  key={preview.id}
                  src={preview.src}
                  alt={preview.alt}
                  width={1427}
                  height={732}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={ENTER}
                  className="absolute inset-0 h-full w-full object-cover object-top"
                />
              </AnimatePresence>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="mx-auto max-w-6xl scroll-mt-28 px-4 pt-32 sm:px-6">
          <div className="text-center">
            <span className="glass-control inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-kyra-800 dark:text-cyan-300">
              <Workflow className="h-3.5 w-3.5" aria-hidden="true" />
              How it works
            </span>
            <h2 className="mx-auto mt-4 max-w-2xl font-display text-3xl font-bold tracking-tight sm:text-5xl">
              Plan, build and merge without switching tabs.
            </h2>
          </div>

          <div className="mt-14 space-y-6">
            {STEPS.map((step, i) => (
              <article key={step.title} className="glass-card-surface grid overflow-hidden rounded-[28px] md:grid-cols-2">
                <div className={`landing-panel p-6 sm:p-8 ${i % 2 ? 'md:order-2' : ''}`}>
                  <img
                    src={step.src}
                    alt=""
                    loading="lazy"
                    width={1427}
                    height={732}
                    style={{ objectPosition: step.focus }}
                    className="aspect-[4/3] w-full rounded-2xl border border-white/60 object-cover shadow-[0_18px_40px_-18px_rgba(15,42,82,0.35)] dark:border-white/10"
                  />
                </div>
                <div className="flex flex-col justify-center p-7 sm:p-10">
                  <span className="text-sm font-semibold text-kyra-700 dark:text-cyan-300">{step.label}</span>
                  <h3 className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-3xl">{step.title}</h3>
                  <p className="mt-4 max-w-md text-[15px] leading-relaxed text-slate-700 dark:text-zinc-300">{step.body}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Questions */}
        <section id="faq" className="mx-auto max-w-3xl scroll-mt-28 px-4 pt-32 sm:px-6">
          <h2 className="text-center font-display text-3xl font-bold tracking-tight sm:text-5xl">Before you start</h2>
          <div className="mt-10 space-y-3">
            {QUESTIONS.map(([q, a]) => (
              <details key={q} className="glass-subpanel group rounded-2xl px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold [&::-webkit-details-marker]:hidden">
                  {q}
                  <Plus className="h-4 w-4 shrink-0 text-kyra-700 transition-transform group-open:rotate-45 dark:text-cyan-300" aria-hidden="true" />
                </summary>
                <p className="mt-3 text-[15px] leading-relaxed text-slate-700 dark:text-zinc-300">{a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Closing */}
        <section className="relative mt-24 overflow-hidden px-5 pb-28 pt-16 text-center">
          <div className="landing-glow-bottom pointer-events-none absolute inset-0" aria-hidden="true" />
          <h2 className="relative font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
            Bring your next sprint
            <br />
            <span className="text-slate-500 dark:text-zinc-500">to Kyra.</span>
          </h2>
          <div className="relative mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button onClick={start} className="app-btn-primary w-full rounded-full px-6 py-3 text-sm sm:w-auto">
              Create a workspace
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button onClick={signIn} className="app-btn-secondary w-full rounded-full px-6 py-3 text-sm sm:w-auto">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Try the demo
            </button>
          </div>
        </section>
      </main>

      <footer className="relative border-t glass-divider px-5 py-8 text-sm text-slate-600 dark:text-zinc-400">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 sm:flex-row">
          <div className="flex items-center gap-2">
            <KyraMark size={22} />
            <KyraWordmark className="text-sm" />
          </div>
          <div className="flex items-center gap-5">
            <a href="/kyraAI_System_Analysis_and_Requirements_Report.pdf" className="hover:text-slate-900 dark:hover:text-white">Specs report (PDF)</a>
            <button onClick={signIn} className="hover:text-slate-900 dark:hover:text-white">Sign in</button>
            <span>© {new Date().getFullYear()} kyraAI</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
