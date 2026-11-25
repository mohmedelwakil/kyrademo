import React, { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform
} from 'framer-motion';
import { ArrowRight, GitBranch, GitMerge, GitPullRequest, KanbanSquare, ListChecks, Plus, Sparkles, Workflow } from 'lucide-react';
import { KyraMark, KyraWordmark } from '../common/KyraLogo';
import ThemeSwitcher from '../common/ThemeSwitcher';
import { useAuth } from '../../context/AuthContext';
import { ENTER, SPRING } from '../../lib/motion';

/*
 * Motion on this page (marketing only; the app itself stays calm):
 *  - pour:    elements drop in from above on a soft spring, staggered, and replay
 *             each time they scroll back into view
 *  - scroll:  the product stage flattens from a 3D tilt as it arrives, the hero
 *             glow and the floating event chips drift at different speeds (depth),
 *             the statement band lights up word by word
 *  - pointer: the product stage leans a few degrees toward a mouse pointer
 * Everything animates transform/opacity only. With "reduce motion" on, scroll and
 * pointer movement are switched off and entrances become fades (MotionConfig).
 */

/** The pour: a short drop from above that settles with a slight give. */
const POUR = { type: 'spring', duration: 0.8, bounce: 0.18 };
const IN_VIEW = { once: false, amount: 0.3 };
// Elements that move every scroll frame skip backdrop blur: re-blurring the page behind
// a moving layer each frame is the expensive part, and here it only covers a soft glow.
const NO_BLUR = { backdropFilter: 'none', WebkitBackdropFilter: 'none' };

// Real screenshots of the app (client/public/landing), 1427×732.
const PREVIEWS = [
  { id: 'board', label: 'Board', Icon: KanbanSquare, src: '/landing/board.webp', alt: 'Kanban board with To do, In progress, Review and Done columns beside the project files panel' },
  { id: 'tree', label: 'Control Tree', Icon: GitBranch, src: '/landing/control-tree.webp', alt: 'Control Tree showing the main branch and two feature branches forking from it' },
  { id: 'sprints', label: 'Sprints', Icon: ListChecks, src: '/landing/sprints.webp', alt: 'Sprint planning view with the active sprint above the backlog' }
];

// What happens in Kyra while you work, floating at different depths around the preview.
const EVENTS = [
  { Icon: GitPullRequest, title: 'PULSE-117 moved to Review', note: 'Merge requested on its branch', place: 'left-0 top-[14%] -translate-x-[38%]', depth: 1 },
  { Icon: GitMerge, title: 'feature/rsvp merged', note: '2 tasks moved to Done', place: 'right-0 top-[42%] translate-x-[34%]', depth: 1.8 },
  { Icon: Sparkles, title: '3 AI tasks to review', note: 'Nothing is saved until you approve', place: 'left-[6%] bottom-0 translate-y-[40%]', depth: 0.6 }
];

const STEPS = [
  {
    label: 'Board',
    title: 'Cards follow the code',
    body: 'Commit on a task’s branch and its card moves to In progress. Ask for a merge and it moves to Review. Merge, and it is done. Nobody drags a card to report what git already knows.',
    src: '/landing/board.webp',
    focus: '35% 40%'
  },
  {
    label: 'Control Tree',
    title: 'Main stays clean',
    body: 'Developers branch, admins merge. Every conflict is laid out side by side, and the person merging decides what stays.',
    src: '/landing/control-tree.webp',
    focus: '62% 45%'
  },
  {
    label: 'AI, with you in charge',
    title: 'AI drafts. You decide.',
    body: 'Feature breakdowns, workload rebalancing and merged files arrive as proposals. Nothing is saved until someone approves it, and keys and passwords are stripped before a prompt leaves the server.',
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

const STATEMENT =
  'Most teams track work in one tool, write code in a second and ask AI in a third. Kyra is one place where all three know about each other.';

/** Drops its children in from above when scrolled into view, every time. */
function Pour({ as = 'div', delay = 0, distance = 36, className = '', children, ...rest }) {
  const Tag = motion[as];
  return (
    <Tag
      initial={{ opacity: 0, y: -distance }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={IN_VIEW}
      transition={{ ...POUR, delay }}
      className={className}
      {...rest}
    >
      {children}
    </Tag>
  );
}

/** Headline that pours in word by word, each word tipping forward in 3D as it lands. */
function PourHeadline({ lines }) {
  let i = 0;
  return (
    <h1 className="mt-7 font-display text-[2.25rem] font-extrabold leading-[1.04] tracking-tight [perspective:800px] sm:text-5xl md:text-[3.25rem] lg:text-[3.5rem]">
      {lines.map((line) => (
        <span key={line} className="block sm:whitespace-nowrap">
          {line.split(' ').map((word, w) => (
            <React.Fragment key={word + i}>
            {w > 0 && ' ' /* real spaces, so the heading reads as words */}
            <motion.span
              initial={{ opacity: 0, y: -56, rotateX: -55 }}
              animate={{ opacity: 1, y: 0, rotateX: 0 }}
              transition={{ ...POUR, delay: 0.08 + i++ * 0.07 }}
              className="inline-block origin-bottom"
            >
              {word}
            </motion.span>
            </React.Fragment>
          ))}{' '}
        </span>
      ))}
    </h1>
  );
}

/** One word of the statement band: dim until the scroll reaches it. */
function Word({ progress, range, children }) {
  const opacity = useTransform(progress, range, [0.16, 1]);
  return (
    <>
      <motion.span style={{ opacity }} className="inline-block">
        {children}
      </motion.span>{' '}
    </>
  );
}

function Statement() {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 0.85', 'end 0.5'] });
  const words = STATEMENT.split(' ');
  return (
    <section className="mx-auto max-w-4xl px-5 pt-36 text-center">
      <p ref={ref} className="font-display text-2xl font-bold leading-snug tracking-tight sm:text-4xl">
        {words.map((w, i) => (
          <Word key={i} progress={scrollYProgress} range={[i / words.length, (i + 1) / words.length]}>
            {w}
          </Word>
        ))}
      </p>
    </section>
  );
}

/** A floating event chip: pours in, then drifts with scroll at its own depth. */
function EventChip({ event, progress, index }) {
  const reduce = useReducedMotion();
  const drift = reduce ? 0 : 90 * event.depth;
  const y = useTransform(progress, [0, 1], [drift, -drift]);
  return (
    <motion.div style={{ y }} className={`absolute z-10 hidden lg:block ${event.place}`}>
      <Pour delay={0.35 + index * 0.12} distance={60} style={NO_BLUR} className="glass-dropdown flex items-center gap-3 !rounded-2xl px-4 py-3 shadow-[0_24px_50px_-20px_rgba(15,42,82,0.45)]">
        <span className="glass-badge flex h-9 w-9 shrink-0 items-center justify-center rounded-xl">
          <event.Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="text-left">
          <span className="block text-sm font-semibold">{event.title}</span>
          <span className="block text-xs text-slate-600 dark:text-zinc-400">{event.note}</span>
        </span>
      </Pour>
    </motion.div>
  );
}

/** The product preview on a 3D stage: tilted back as it arrives, flat in view, leaning toward the pointer. */
function PreviewStage({ preview }) {
  const ref = useRef(null);
  const reduce = useReducedMotion();
  const { scrollYProgress: arrive } = useScroll({ target: ref, offset: ['start end', 'center center'] });
  const { scrollYProgress: pass } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const tiltBack = useTransform(arrive, [0, 1], reduce ? [0, 0] : [24, 0]);
  const scale = useTransform(arrive, [0, 1], reduce ? [1, 1] : [0.88, 1]);

  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const leanY = useSpring(pointerX, { stiffness: 140, damping: 22 });
  const leanX = useSpring(pointerY, { stiffness: 140, damping: 22 });
  const rotateX = useTransform([tiltBack, leanX], ([a, b]) => a + b);

  const onPointerMove = (e) => {
    if (reduce || e.pointerType !== 'mouse') return;
    const r = ref.current.getBoundingClientRect();
    pointerX.set(((e.clientX - r.left) / r.width - 0.5) * 6);
    pointerY.set(-((e.clientY - r.top) / r.height - 0.5) * 4);
  };
  const onPointerLeave = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  return (
    <div ref={ref} onPointerMove={onPointerMove} onPointerLeave={onPointerLeave} className="relative mt-8 [perspective:1600px]">
      <motion.div style={{ rotateX, rotateY: leanY, scale, ...NO_BLUR }} className="glass-panel origin-[50%_80%] rounded-[28px] p-2 will-change-transform sm:p-3">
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
      </motion.div>
      {EVENTS.map((event, i) => (
        <EventChip key={event.title} event={event} progress={pass} index={i} />
      ))}
    </div>
  );
}

/** A "how it works" card: pours in, and its screenshot turns in 3D as it passes through the viewport. */
function StepCard({ step, flip }) {
  const ref = useRef(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const side = flip ? -1 : 1;
  const rotateY = useTransform(scrollYProgress, [0, 0.5, 1], reduce ? [0, 0, 0] : [14 * side, 0, -8 * side]);
  const y = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [36, -36]);
  return (
    <Pour as="article" distance={48} className="glass-card-surface grid overflow-hidden rounded-[28px] md:grid-cols-2">
      <div ref={ref} className={`landing-panel p-6 [perspective:1200px] sm:p-8 ${flip ? 'md:order-2' : ''}`}>
        <motion.img
          src={step.src}
          alt=""
          loading="lazy"
          width={1427}
          height={732}
          style={{ objectPosition: step.focus, rotateY, y }}
          className="aspect-[4/3] w-full rounded-2xl border border-white/60 object-cover shadow-[0_24px_50px_-20px_rgba(15,42,82,0.4)] will-change-transform dark:border-white/10"
        />
      </div>
      <div className="flex flex-col justify-center p-7 sm:p-10">
        <span className="text-sm font-semibold text-kyra-700 dark:text-cyan-300">{step.label}</span>
        <h3 className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-3xl">{step.title}</h3>
        <p className="mt-4 max-w-md text-[15px] leading-relaxed text-slate-700 dark:text-zinc-300">{step.body}</p>
      </div>
    </Pour>
  );
}

const NAV_LINKS = [
  { id: 'product', label: 'Product' },
  { id: 'how', label: 'How it works' },
  { id: 'faq', label: 'Questions' }
];

/** Which of the given section ids is crossing the middle band of the screen, if any. */
function useActiveSection(ids) {
  const [active, setActive] = useState(null);
  useEffect(() => {
    const seen = new Map();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set(e.target.id, e.isIntersecting);
        setActive(ids.find((id) => seen.get(id)) ?? null);
      },
      { rootMargin: '-45% 0px -50% 0px' }
    );
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [ids]);
  return active;
}

const NAV_IDS = NAV_LINKS.map((l) => l.id);

/**
 * Floating glass nav. It tightens and gains a shadow once the page scrolls, a glass
 * pill slides to the section being read, and a hairline along its bottom edge fills
 * with reading progress.
 */
function LandingNav({ onStart, onSignIn }) {
  const { scrollY, scrollYProgress } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  useMotionValueEvent(scrollY, 'change', (y) => setScrolled(y > 24));
  const active = useActiveSection(NAV_IDS);

  return (
    <header className="fixed inset-x-0 top-4 z-40 px-4">
      <motion.nav
        initial={{ opacity: 0, y: -24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={POUR}
        aria-label="Main"
        className={`glass-shell relative mx-auto flex max-w-5xl items-center justify-between gap-3 overflow-hidden rounded-full pl-4 pr-2 transition-[padding,box-shadow] duration-300 ${
          scrolled ? 'py-1.5 shadow-[0_18px_40px_-18px_rgba(15,42,82,0.35)]' : 'py-2.5'
        }`}
      >
        <a href="#top" className="flex items-center gap-2.5" aria-label="Kyra, back to top">
          <KyraMark size={30} />
          <KyraWordmark className="text-[17px]" />
        </a>

        <div className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((link) => {
            const isActive = active === link.id;
            return (
              <a
                key={link.id}
                href={`#${link.id}`}
                aria-current={isActive ? 'true' : undefined}
                className={`relative rounded-full px-3.5 py-1.5 text-sm font-medium ${
                  isActive ? 'text-[var(--active-text)]' : 'text-slate-700 hover:text-slate-900 dark:text-zinc-300 dark:hover:text-white'
                }`}
              >
                {isActive && <motion.span layoutId="landing-nav-active" transition={SPRING} className="glass-active absolute inset-0 rounded-full" aria-hidden="true" />}
                <span className="relative">{link.label}</span>
              </a>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <div className="hidden sm:block"><ThemeSwitcher /></div>
          <span className="mx-1 hidden h-5 w-px bg-slate-400/40 dark:bg-white/15 sm:block" aria-hidden="true" />
          <button onClick={onSignIn} className="rounded-full px-3 py-2 text-sm font-semibold text-slate-700 hover:text-slate-900 dark:text-zinc-300 dark:hover:text-white">
            Sign in
          </button>
          <button onClick={onStart} className="app-btn-primary group rounded-full px-4 py-2 text-sm">
            Get started
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </button>
        </div>

        {/* Reading progress */}
        <motion.span
          style={{ scaleX: scrollYProgress }}
          className="absolute inset-x-6 bottom-0 h-[2px] origin-left rounded-full bg-gradient-to-r from-kyra-500 to-cyan-400 opacity-70"
          aria-hidden="true"
        />
      </motion.nav>
    </header>
  );
}

export default function LandingPage() {
  const { openAuthModal } = useAuth();
  const reduce = useReducedMotion();
  const [preview, setPreview] = useState(PREVIEWS[0]);
  const start = () => openAuthModal('register');
  const signIn = () => openAuthModal('login');

  // The hero glow sinks slower than the page scrolls: the first depth cue.
  const { scrollY } = useScroll();
  const glowY = useTransform(scrollY, [0, 900], reduce ? [0, 0] : [0, 260]);

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[var(--ice-bg)] text-slate-900 dark:text-zinc-100">
      <motion.div style={{ y: glowY }} className="landing-glow pointer-events-none absolute inset-x-0 top-0 h-[960px]" aria-hidden="true" />

      <LandingNav onStart={start} onSignIn={signIn} />

      <main id="top" className="relative">
        {/* Hero: everything pours in from above, in reading order */}
        <section className="mx-auto max-w-5xl px-5 pt-36 text-center sm:pt-44">
          <motion.a
            href="#how"
            initial={{ opacity: 0, y: -28 }}
            animate={{ opacity: 1, y: 0 }}
            transition={POUR}
            className="glass-control inline-flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-xs font-medium"
          >
            <span className="rounded-full bg-kyra-700 px-2 py-0.5 font-semibold text-white dark:bg-cyan-700">New</span>
            AI merge proposals, approved by people
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </motion.a>
          <PourHeadline lines={['Your board moves', 'when your code does.']} />
          <motion.p
            initial={{ opacity: 0, y: -24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...POUR, delay: 0.55 }}
            className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-slate-700 dark:text-zinc-300 sm:text-lg"
          >
            Kyra ties every task to the branch and commits that finish it. The board updates itself, merges get a proper
            review, and AI drafts the busywork for you to approve. Built for student and startup teams.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: -24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...POUR, delay: 0.65 }}
            className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row"
          >
            <button onClick={start} className="app-btn-primary w-full rounded-full px-6 py-3 text-sm sm:w-auto">
              Start a project
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button onClick={signIn} className="app-btn-secondary w-full rounded-full px-6 py-3 text-sm sm:w-auto">
              Try the demo
            </button>
          </motion.div>
        </section>

        {/* Product preview on a 3D stage */}
        <section id="product" className="mx-auto mt-16 max-w-6xl scroll-mt-28 px-4 sm:px-6" aria-label="Product preview">
          <Pour delay={0.75} className="flex justify-center">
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
          </Pour>
          <PreviewStage preview={preview} />
        </section>

        <Statement />

        {/* How it works */}
        <section id="how" className="mx-auto max-w-6xl scroll-mt-28 px-4 pt-36 sm:px-6">
          <div className="text-center">
            <Pour as="span" className="glass-control inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-kyra-800 dark:text-cyan-300">
              <Workflow className="h-3.5 w-3.5" aria-hidden="true" />
              How it works
            </Pour>
            <Pour as="h2" delay={0.08} className="mx-auto mt-4 max-w-2xl font-display text-3xl font-bold tracking-tight sm:text-5xl">
              One loop, from first commit to merged.
            </Pour>
          </div>
          <div className="mt-14 space-y-6">
            {STEPS.map((step, i) => (
              <StepCard key={step.title} step={step} flip={i % 2 === 1} />
            ))}
          </div>
        </section>

        {/* Questions */}
        <section id="faq" className="mx-auto max-w-3xl scroll-mt-28 px-4 pt-32 sm:px-6">
          <Pour as="h2" className="text-center font-display text-3xl font-bold tracking-tight sm:text-5xl">
            Questions teams ask first
          </Pour>
          <div className="mt-10 space-y-3">
            {QUESTIONS.map(([q, a], i) => (
              <Pour key={q} as="details" delay={i * 0.06} distance={24} className="glass-subpanel group rounded-2xl px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold [&::-webkit-details-marker]:hidden">
                  {q}
                  <Plus className="h-4 w-4 shrink-0 text-kyra-700 transition-transform group-open:rotate-45 dark:text-cyan-300" aria-hidden="true" />
                </summary>
                <p className="mt-3 text-[15px] leading-relaxed text-slate-700 dark:text-zinc-300">{a}</p>
              </Pour>
            ))}
          </div>
        </section>

        {/* Closing */}
        <section className="relative mt-24 overflow-hidden px-5 pb-28 pt-16 text-center">
          <div className="landing-glow-bottom pointer-events-none absolute inset-0" aria-hidden="true" />
          <h2 className="relative font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
            <Pour as="span" distance={48} className="block">Bring your next sprint</Pour>
            <Pour as="span" delay={0.1} distance={48} className="block text-slate-500 dark:text-zinc-500">to Kyra.</Pour>
          </h2>
          <Pour delay={0.2} className="relative mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button onClick={start} className="app-btn-primary w-full rounded-full px-6 py-3 text-sm sm:w-auto">
              Start a project
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button onClick={signIn} className="app-btn-secondary w-full rounded-full px-6 py-3 text-sm sm:w-auto">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Try the demo
            </button>
          </Pour>
        </section>
      </main>

      <footer className="relative border-t glass-divider px-5 py-8 text-sm text-slate-600 dark:text-zinc-400">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 sm:flex-row">
          <div className="flex items-center gap-2">
            <KyraMark size={22} />
            <KyraWordmark className="text-sm" />
          </div>
          <div className="flex items-center gap-5">
            <button onClick={signIn} className="hover:text-slate-900 dark:hover:text-white">Sign in</button>
            <span>© {new Date().getFullYear()} kyraAI</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
