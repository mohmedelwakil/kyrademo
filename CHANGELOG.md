# Changelog

The production refactor, one commit per phase. Each commit is a rollback point.

## Design — Logo and calmer, more fluid motion

- **New logo:** a "K" drawn as a branch graph, with the main branch as the stem and two arms forking from one commit, on an icy glass tile. One shared component (`KyraLogo.jsx`) replaces three copies in the navbar, landing page and sign-in. It is also the browser tab icon, which was missing (`/kyra-icon.svg` returned 404).
- **Drag and drop, simplified:** a held card lifts 2% with a deeper shadow and follows the pointer flat. The drop is a single 220ms ease-out glide into its slot. Removed: velocity tilt, squash-and-stretch landing, ripple rings, column splash, settle wobble, the pulsing placeholder bar, the count-badge pop and the pointer-tracking 3D hover tilt on cards (which also re-rendered the card on every mouse move). Card hover is now a 1px lift, on mouse and trackpad only.
- **Confetti** on moving a card to Done is now opt-in (Settings). Sprint completion still celebrates.
- **One motion language:** `src/lib/motion.js` (EASE_OUT, SPRING, ENTER) and matching CSS tokens (`--ease-out`, `--dur-fast/base/slow`). All framer springs are critically damped (no overshoot), and modal and popover entrances no longer overshoot. Tailwind's `transition-all` no longer animates `backdrop-filter` or border widths, and every transition uses the shared curve.
- **Views fade in** (220ms) when you switch between Board, Backlog, Control Tree and the rest.
- **Board layout:** columns keep a 14rem minimum and the board scrolls sideways instead of crushing cards at 1280px with the files panel open. Card footers wrap instead of clipping, and the type badge is icon-only.

## Follow-up — Review cleanup

- **One AI provider path:** Copilot chat, task breakdown and merge proposals all go through `callModel()` in `server/src/services/aiService.js`. It is the only place prompts are redacted and sent to Gemini or Ollama. The file went from 634 to 518 lines. Behaviour is unchanged: an engine you chose explicitly still reports why it is offline, and breakdown still falls back to heuristics. Choosing Gemini without a key no longer quietly tries Ollama for breakdowns. All calls now time out after 60s.
- **Notification bell:** no longer re-renders on board changes. It looks up the task on click instead of reading the board. An empty panel now takes keyboard focus, so screen readers announce it.
- 100 server tests pass.

## Phase 8 — Verification gate

- **Lint:** ESLint 9 for both packages (`npm run lint` in `client/` and `server/`). The client config catches undefined or unused JSX components and broken hook order. Fixed the errors it found: unused imports and variables, an empty `catch`. The invite email template was built and discarded, so it is now returned with the simulated send.
- **RBAC matrix test** (`server/test/rbac-matrix.test.js`): 39 protected routes. Viewers get 403 on every write, Developers get 403 on every admin-only route, non-members get 404 everywhere, and a final check proves the refused calls changed nothing.
- **Review fixes from Phase 7:**
  - The rebalancer records the real owner of work held by a former member, so applying it no longer always skips those moves. The dialog labels them "Former member".
  - Applying a rebalance reports a move it cannot make (for example, the target left the project) and carries on, instead of stopping halfway with only an error.
  - Starting a sprint runs at Serializable isolation, so on Postgres two admins can't make two sprints active at once.
  - A test now proves prompts are redacted on the way out (it stubs `fetch` and inspects the request body).
  - The notification panel and theme menu move keyboard focus into themselves and return it on Escape.
- **Visual check in Chrome (Icy Cool, Mist Frost, True Dark):** board, backlog and Control Tree. Fixed the assignee avatar being clipped in narrow board columns (the card footer now gives way and the commit button is icon-only). Updated the theme menu copy and swatches, which still described the old Mist and Dark palettes.
- 99 server tests pass. The client builds.

## Phase 7 — Human-in-the-loop AI, sprints, blockers, notifications

- Secret redaction on every AI prompt.
- AI merge proposals: reviewable and editable, syntax-checked (JavaScript/JSX, JSON), never sent for files that hold secrets.
- Workload rebalancer: suggests, then applies only the moves an admin kept.
- Real sprint lifecycle with carry-over. Blockers with notifications and a "Blocked" card badge. Stored notifications with a navbar bell.

## Phase 6 — Frosted glass design system & motion

- Theme tokens for Icy Cool, Mist Frost (silver-slate) and True Dark (smoked ice with cyan rim). All text meets WCAG AA in all three.
- Cool alert style instead of warm error text. Visible focus rings, reduced-motion support, skeleton loaders.
- Wire energy pulse, no more file-tree jump on wiring, Control Tree pan/zoom and breathing node, modal exit animations, sliding sidebar indicator, AI badges.

## Phase 5 — Branching & the Control Tree

- Protected `main`, isolated feature branches with per-commit file contents, merge requests, and merges with conflict review.

## Phase 4 — Client state & performance

- Project state split into four contexts, views and modals lazy-loaded, and the board taken off the pointer path. Typical interactions now cause 0 board re-renders, and the bundle went from 834 kB to 580 kB.

## Phase 3 — Backend layering & realtime

- Routes → controllers → services → repositories. Realtime events are incremental deltas with sequence numbers, and clients resync after gaps.

## Phase 2 — Domain model

- Sprints, the branch graph, blockers, skills and notifications in the schema, with migrations that backfill existing data.

## Phase 1 — Authentication & project RBAC

- Authentication enforced on every route, roles checked per project on the server, password hashes never returned, sockets checked for membership.

## Phase 0 — Baseline

- Snapshot of the original code before the refactor.
