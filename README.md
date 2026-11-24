# DevOrbit 🚀
### Next-Gen Agile Project & Code Management Platform for Startups & University Teams

DevOrbit is a modern, responsive full-stack platform that seamlessly fuses the agile workflow of **Jira** (Kanban boards, backlog estimation, sprint tracking) with the code delivery mechanics of **GitHub** (virtual repositories, in-browser code editor, file upload commits), accelerated by an embedded **AI Project Copilot**.

---

## 🌟 Why DevOrbit?

Traditional tools like Jira are often overly complicated, heavily configured, and separated from actual code deliverables. University students and startup teams face significant friction coordinating tasks without losing track of commits.

DevOrbit eliminates this complexity:
- **Clean, Clutter-free UI**: Designed for speed, intuitive interaction, and modern 3D depth aesthetics.
- **Dark & Light Mode Engine**: Seamlessly switch between futuristic Dark Neon and crisp high-contrast Clean Light themes.
- **Security & JWT Authentication**: Encrypted password hashing with bcrypt, JSON Web Tokens, and 1-Click Demo Persona login.
- **User Profiles & Academic Info**: Individual contribution metrics (tasks closed, points delivered, commits pushed) and customizable bio/university info.
- **Project Timeline (Gantt Roadmap)**: Visual interactive timeline plotting tasks and sprints across dates with progress tracking.
- **Project Activity Graphs**: Graphical 7-day development velocity charts tracking commits and task completion trends.
- **Commit-to-Done Automation**: Upload or edit code files and commit with `#TASK-101` or link a task directly. DevOrbit instantly marks the task as **DONE**, saves the commit hash and author attribution, and attaches the code diff to the deliverable.
- **Integrated Orbit AI Copilot**: Powered by Google Gemini with an intelligent offline engine fallback. Breaks down feature descriptions into structured agile tasks in 1 click, assists developers with architecture and debugging, and crafts git commit messages.
- **Real-Time Team Collaboration**: WebSockets-driven Kanban updates, task status changes, and a dedicated team chat channel.

---

## 🏗️ Architecture

```
                               DevOrbit v2 Architecture
┌─────────────────────────────────────────────────────────────────────────┐
│                    Frontend (React 19 + Vite + Tailwind CSS)            │
│  • Theme Engine: Dark Neon & Clean Light Mode                           │
│  • JWT Authentication & 1-Click Demo Persona Login Modal                │
│  • User Profile View & Academic/Startup Details Editor                  │
│  • Settings Suite: Theme Selector, Confetti Toggle, Gemini Key Entry    │
│  • Project Timeline (Gantt Roadmap with date intervals & progress)     │
│  • Graphical Activity Center (Commit & Task Velocity Charts)            │
│  • Interactive 4-Column Kanban Board & Sprint Planning Backlog          │
│  • In-Browser Code File Tree Explorer & Live Editor                     │
│  • GitHub-Style Commit & File Upload Workflow                           │
│  • Real-Time Team Channel Chat with Clickable #Task Pills               │
│  • Orbit AI Copilot Conversational Drawer & Task Decomposer             │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ Bearer JWT Auth + REST + WebSockets
┌────────────────────────────────────┴────────────────────────────────────┐
│                    Backend (Node.js + Express + Prisma)                 │
│  • JWT Auth & bcrypt Security Engine (/api/auth)                        │
│  • RESTful API Endpoints (Projects, Tasks, Commits, Repo, Chat, AI)     │
│  • Timeline & Activity Graph Aggregation Endpoints                      │
│  • Code Deliverables Engine (Virtual Repositories & Commit History)     │
│  • AI Assistant Service (Gemini 1.5 Flash + Heuristic Engine Fallback)  │
│  • Socket.io Gateway for Real-Time Board & Message Synchronization      │
│  • SQLite Database via Prisma ORM (Zero-configuration out of the box)   │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 🚀 Quick Start (Local Setup)

### Prerequisites
- **Node.js**: v18 or higher (v20+ recommended)
- **npm**: v9 or higher

### 1. Clone & Install Dependencies
```bash
# Install root, server, and client packages
npm run install:all
```

### 2. Configure Environment
Copy `server/.env.example` to `server/.env`. Every value has a working local
default except `JWT_SECRET`, which is **required in production** (the server
refuses to start without it) and auto-generated per run in development:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

To connect Google Gemini, add `GEMINI_API_KEY` (or set it in the app's Settings UI).

### 3. Apply Migrations & Seed the Database
```bash
npm run migrate --prefix server   # create/upgrade the schema
npm run seed                      # optional: sample data
```

The schema is managed by **Prisma Migrate**, not `db push`. Migrations live in
`server/prisma/migrations` and run forward on an existing database without
losing data, so an existing `dev.db` is upgraded in place.

> `npm run seed` **erases all existing data** before inserting the samples. Run
> it on a fresh database only.
This populates sample university graduation capstone (`SmartCampus AI`) and startup SaaS (`PulseTrack Health`) projects with realistic tasks, timeline dates, team personas (password: `demo123`; log in through the normal sign-in form), virtual code repositories, commits, and chat streams.

### 4. Run the Application
```bash
# Production mode (hosts both API & frontend on single port):
cd server && npm start
# Open in browser: http://localhost:5000

# Or development mode:
cd server && npm run dev
cd client && npm run dev
# Open in browser: http://localhost:3000
```

---

## 🐳 Docker Deployment

DevOrbit is containerized and ready for cloud deployment on AWS, DigitalOcean, Render, Railway, Fly.io, or VPS.

Run with Docker Compose:
```bash
docker compose up --build -d
```
The entire application will be live at **`http://localhost:5000`**.

---

## 📋 Core Workflows & Capabilities

### 1. Security & Authentication
- **JWT Authentication**: Full login and registration system with passwords hashed using `bcryptjs`.
- **1-Click Demo Persona Access**: Evaluators and students can instantly click any seeded persona (Alex Chen, Sarah Jenkins, Marcus Brody, Elena Rostova) to log in immediately with a valid JWT token.

### 2. Frosted glass themes & accessibility
- Three cool-toned themes, picked from the Navbar theme menu: **Icy Cool** (pale ice-blue glass), **Mist Frost** (silver-slate daylight glass) and **True Dark** (smoked-ice glass on `#0a0a0a` with cyan rim light).
- Every colour is a CSS token in `client/src/index.css`, defined once per theme. Glass surfaces use 16–24px blur at 140% saturation.
- Text meets WCAG AA (4.5:1) in all three themes across the board, backlog, timeline, Control Tree, members and settings views. Errors use a cool alert style with an icon, not a warm colour.
- Keyboard focus is always visible. With the OS "reduce motion" setting on, loops, tilt, confetti and travel animations are switched off.
- Content written by AI (Copilot answers, generated tasks, drafted commit messages) carries an **AI** badge until a person accepts or edits it.

### 3. Project Timeline (Gantt Roadmap)
- Visual horizontal Gantt bars plotting each deliverable from `startDate` to `dueDate`.
- Color-coded by status with internal progress percentages.
- Filter by status or search deliverables.

### 4. Graphical Activity & Velocity Charts
- **7-Day Development Velocity Graph**: Stacked histogram tracking daily commits and closed tasks.
- **Audit Stream**: Real-time chronological timeline showing code commits, task transitions, and discussion comments.

### 5. Code Repository & Commit-to-Done Linking
- In-browser code editor and file upload system.
- Committing code linked to a task (e.g. `#CAMPUS-106`) automatically transitions the card to **DONE**, logs the commit hash, and attaches the deliverable.

### 6. Orbit AI Copilot & Task Decomposer
- Conversational project assistant and 1-click feature task decomposer.
- Compatible with personal Gemini API keys configured directly in the app Settings UI.

### 7. Human-in-the-loop AI & team flow
- **AI suggests, people decide.** Task breakdowns, workload rebalancing and merge proposals are previews; nothing is written until an admin approves exactly what they reviewed.
- **Secret redaction.** Every prompt passes through `server/src/lib/redact.js` before it reaches Gemini or Ollama (API keys, tokens, private keys, passwords in assignments and connection strings). Files that look like they hold secrets are never sent for a merge proposal.
- **AI merge proposals.** In the merge review, "Ask AI to combine" proposes a merged file, which is editable and syntax-checked (JavaScript/JSX and JSON). Merging re-checks it on the server.
- **Workload rebalancer.** Suggests moving *unstarted* work from the most to the least loaded contributor, preferring people whose skills match the task. Admins untick what they disagree with, and moves that went stale meanwhile are skipped.
- **Sprints.** Planned → active → completed, one active sprint at a time; unfinished work carries over to a planned sprint or back to the backlog.
- **Blockers & notifications.** Anyone contributing can flag a blocker on a task; admins and the assignee are notified, and the card shows "Blocked". Notifications are stored, so the navbar bell keeps them across reloads.

---

## 📡 API Endpoints Reference

All endpoints except `/api/health`, `/api/auth/login` and `/api/auth/register` require `Authorization: Bearer <JWT>`.
Project-scoped endpoints additionally require an **active membership** in that project (non-members get `404`).

| Method | Endpoint | Minimum project role |
|---|---|---|
| `POST` | `/api/auth/login` · `/api/auth/register` | — (public, rate-limited) |
| `GET` | `/api/auth/me` · `PUT`/`DELETE /api/auth/profile` | authenticated |
| `GET` | `/api/projects` | authenticated (only your projects) |
| `POST` | `/api/projects` | authenticated (creator becomes **Owner**) |
| `GET` | `/api/projects/:id` · `/timeline` · `/activity` · `/members` · `/permissions` | Viewer |
| `PUT`/`DELETE` | `/api/projects/:id` | Admin |
| `POST`/`PATCH`/`DELETE` | `/api/projects/:id/members[/:memberId]` | Admin (only Owners can grant/modify Owner) |
| `GET` | `/api/tasks?projectId=…` · `/api/tasks/:id` | Viewer |
| `POST`/`DELETE` | `/api/tasks` · `/api/tasks/:id` | Admin |
| `PUT` | `/api/tasks/:id` | Admin (Developers: `status`/`order` on **own** tasks only) |
| `PUT` | `/api/tasks/:id/status` | Developer on own task · Admin on any |
| `POST` | `/api/tasks/:id/comments` | Developer |
| `POST`/`PUT`/`DELETE` | subtasks | Developer on own task · Admin on any |
| `GET`/`POST` | `/api/commits` | Viewer / Developer on feature branches · Admin on `main` |
| `GET` | `/api/commits/branches?projectId=…` | Viewer |
| `POST` | `/api/branches` | Developer (fork from any commit) |
| `POST` | `/api/branches/:id/request-merge` | Developer (notifies admins) |
| `POST` | `/api/branches/:id/merge` | Admin (409 with both versions on conflict) |
| `GET`/`POST`/`DELETE` | `/api/repo/:projectId/…` | Viewer / Developer (`import` with `replace`: Admin) |
| `GET`/`POST` | `/api/chat/:projectId` | Viewer |
| `POST` | `/api/ai/breakdown` | Developer (preview only, never writes) |
| `POST` | `/api/ai/breakdown/approve` | Admin (persists the human-reviewed tasks) |
| `POST` | `/api/ai/merge-proposal/:branchId` | Admin (preview only; refuses files containing secrets) |
| `GET`/`POST` | `/api/projects/:id/rebalance` | Admin (suggestion / apply the kept moves) |
| `GET` | `/api/sprints?projectId=…` | Viewer |
| `POST`/`PATCH`/`DELETE` | `/api/sprints[/:id]` · `/:id/start` · `/:id/complete` | Admin |
| `GET` | `/api/blockers?projectId=…` | Viewer |
| `POST` | `/api/blockers` · `/api/blockers/:id/resolve` | Developer (resolve: reporter, assignee or Admin) |
| `GET`/`POST` | `/api/notifications` · `/api/notifications/read` | authenticated (your own only) |

### 🗃️ Data model

| Model | Purpose |
|---|---|
| `Project` / `ProjectMember` | Workspaces and the roles that govern them |
| `Sprint` | Time-boxed iterations; `Task.sprintId` is null for backlog items |
| `Task` / `Subtask` / `TaskComment` | Work items on the board |
| `Branch` / `Commit` / `CommitFile` | Version history as a DAG, with each commit's file contents — see below |
| `TaskFileLink` | Spatial task-to-file coupling (the cyan wires) |
| `RepoFile` | Ingested workspace files, unique per `(projectId, path)` |
| `Blocker` / `Notification` | Impediment reporting and its alerts |
| `UserSkill` + `User.specialization`/`experienceYears`/`availability` | Developer profiles used for skill-matched assignment |

Prisma cannot express `enum` on SQLite, so role/status/type columns are `String`.
Their allowed values live in `src/lib/roles.js`, `src/lib/taskRules.js` and
`src/lib/domain.js`, and are enforced by Zod at the API boundary. They become
real enums unchanged on PostgreSQL.

### 🌳 Version history (the Control Tree)

- Every commit belongs to exactly one `Branch` row and names its `parent`, so
  history is a true DAG rather than a set of parallel lists.
- A branch records the exact commit it was cut from (`forkPoint`), which is what
  the Control Tree draws its Bézier fork paths from.
- Commit hashes are **content-addressed**: a SHA-256 over the branch, parent,
  author, message, timestamp and the exact set of file changes. The same content
  always yields the same digest, and a prefix clash extends the hash rather than
  randomising it (`src/lib/commitHash.js`).
- History is **append-only**. Commits are added at a branch tip and never
  rewritten — including the shorter hashes created before this scheme existed.
- `main` is **protected**: only Owners/Admins commit to it. Developers work on
  feature branches (committing from a task card puts the work on `task/<KEY>`)
  and request a merge, which notifies the admins.
- Feature branches are **isolated**: each commit stores its own file contents
  (`CommitFile`), and only trunk commits or merges change the shared
  Repository view.
- **Merging** creates a merge commit with two parents. If the trunk changed a
  file after the branch diverged and the two versions differ, the merge stops
  with both versions; an admin chooses one per file in the review dialog, and
  nothing is written until every conflict has a decision.
- Linked tasks move with the code, and only forward: a branch commit moves a
  task to In Progress, a merge request to Review, and landing on `main` to Done.

### 🔐 Roles & security model

| Role | Can |
|---|---|
| **Owner** | Everything an Admin can, plus grant/revoke Owner and modify other Owners |
| **Admin** | Manage members & roles, project settings, sprints, create/edit/delete/assign tasks, approve AI output |
| **Developer** | Progress own assigned tasks, comment, manage subtasks on own tasks, commit, edit repo files |
| **Viewer** | Read-only access to boards, Control Tree, files, analytics; team chat |

- Roles come only from the server-side `ProjectMember` row — client headers/body role fields are ignored.
- Socket.io handshakes require the JWT; `join:project` checks membership; removed members are evicted from rooms.
- Responses never include password hashes; file paths are normalized to POSIX and `..` traversal is rejected.
- Ollama URLs are restricted to `OLLAMA_ALLOWED_HOSTS`; Gemini keys travel in a header, never the URL.
- Known gap: email addresses are not verified, so a pending email invite attaches to whoever registers that email.
  Prefer inviting registered users by **User ID**.

Run the server tests (RBAC matrix, security, branching, realtime, AI review flows) with `npm test --prefix server`, and lint both packages with `npm run lint --prefix server` and `npm run lint --prefix client`. Phase-by-phase changes are in [CHANGELOG.md](CHANGELOG.md).

---

## 🛡️ License
MIT License. Built for university graduation capstones, student development teams, and startup founders.
