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

### 2. Configure Environment (Optional)
The server works 100% out of the box with zero external configuration!
To connect live Google Gemini cloud models, add your API key to `server/.env` (or configure it directly in the app Settings UI):
```env
PORT=5000
DATABASE_URL="file:./dev.db"
JWT_SECRET="devorbit_super_secret_jwt_key_2026_secure"
GEMINI_API_KEY="your-gemini-api-key-here"
```

### 3. Initialize & Seed Database
```bash
npm run seed
```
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

### 2. Dark Mode & Light Mode Theming
- Seamless toggle between **Dark Neon** (futuristic glassmorphic glow) and **Clean Light** (soft slate canvas with crisp borders and deep blue typography).
- Toggled via the Navbar sun/moon icon or the Settings page.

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
| `GET`/`POST` | `/api/commits` | Viewer / Developer (auto-resolve only for assignee or Admin) |
| `GET`/`POST`/`DELETE` | `/api/repo/:projectId/…` | Viewer / Developer (`import` with `replace`: Admin) |
| `GET`/`POST` | `/api/chat/:projectId` | Viewer |
| `POST` | `/api/ai/breakdown` | Developer (preview only, never writes) |
| `POST` | `/api/ai/breakdown/approve` | Admin (persists the human-reviewed tasks) |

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

Run the RBAC/security suite with `npm test --prefix server`.

---

## 🛡️ License
MIT License. Built for university graduation capstones, student development teams, and startup founders.
