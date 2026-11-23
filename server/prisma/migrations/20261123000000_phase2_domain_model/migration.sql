-- Phase 2 — domain model: sprints, branches as first-class rows, task/file links,
-- blockers, notifications, developer skills, canonical project roles, commit DAG.
--
-- This migration is DDL + data backfill in one transaction. It is written by hand
-- (rather than taken verbatim from `prisma migrate diff`) because Commit.branchId
-- is NOT NULL and must be populated from the old Commit.branch text column before
-- the table is rebuilt.
--
-- Commit hashes are NEVER rewritten: existing 7-char hashes are preserved as-is.
-- Only commits created after this migration use the content-addressed scheme.

-- ───────────────────────────────────────────────────────── new tables ──

-- CreateTable
CREATE TABLE "UserSkill" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "level" INTEGER NOT NULL DEFAULT 3,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UserSkill_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Sprint" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "goal" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PLANNED',
    "startDate" DATETIME,
    "endDate" DATETIME,
    "completedAt" DATETIME,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Sprint_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Branch" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdById" TEXT,
    "baseBranchId" TEXT,
    "forkPointId" TEXT,
    "isProtected" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "mergedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Branch_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Branch_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Branch_baseBranchId_fkey" FOREIGN KEY ("baseBranchId") REFERENCES "Branch" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Branch_forkPointId_fkey" FOREIGN KEY ("forkPointId") REFERENCES "Commit" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TaskFileLink" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TaskFileLink_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TaskFileLink_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TaskFileLink_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Blocker" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "taskId" TEXT,
    "reportedById" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "severity" TEXT NOT NULL DEFAULT 'MEDIUM',
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "resolvedById" TEXT,
    "resolvedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Blocker_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Blocker_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Blocker_reportedById_fkey" FOREIGN KEY ("reportedById") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Blocker_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "projectId" TEXT,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT,
    "entityId" TEXT,
    "actorId" TEXT,
    "readAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Notification_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Notification_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- ─────────────────────────── backfill: Commit.branch text -> Branch rows ──
-- Must run while the old Commit table still has its "branch" column.

INSERT INTO "Branch" ("id", "projectId", "name", "isProtected", "status", "createdAt", "updatedAt")
SELECT
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' ||
          substr('89ab', abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))),
    c."projectId",
    c."branch",
    CASE WHEN c."branch" = 'main' THEN true ELSE false END,
    'ACTIVE',
    MIN(c."createdAt"),
    CURRENT_TIMESTAMP
FROM "Commit" c
WHERE c."branch" IS NOT NULL AND c."branch" <> ''
GROUP BY c."projectId", c."branch";

-- Every project gets a protected trunk, even with no commits yet.
INSERT INTO "Branch" ("id", "projectId", "name", "isProtected", "status", "createdAt", "updatedAt")
SELECT
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' ||
          substr('89ab', abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))),
    p."id",
    'main',
    true,
    'ACTIVE',
    p."createdAt",
    CURRENT_TIMESTAMP
FROM "Project" p
WHERE NOT EXISTS (SELECT 1 FROM "Branch" b WHERE b."projectId" = p."id" AND b."name" = 'main');

-- ────────────────────────────────────────────────── rebuild tables ──
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;

CREATE TABLE "new_Commit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "hash" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "parentId" TEXT,
    "authorId" TEXT,
    "projectId" TEXT NOT NULL,
    "taskId" TEXT,
    "filesChanged" INTEGER NOT NULL DEFAULT 1,
    "diffSummary" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Commit_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Commit_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Commit" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Commit_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Commit_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Commit_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
-- parentId is resolved after the copy, once branchId exists on every row.
INSERT INTO "new_Commit" ("id", "hash", "message", "branchId", "parentId", "authorId", "projectId", "taskId", "filesChanged", "diffSummary", "createdAt")
SELECT c."id", c."hash", c."message", b."id", NULL, c."authorId", c."projectId", c."taskId", c."filesChanged", c."diffSummary", c."createdAt"
FROM "Commit" c
JOIN "Branch" b ON b."projectId" = c."projectId" AND b."name" = c."branch";
DROP TABLE "Commit";
ALTER TABLE "new_Commit" RENAME TO "Commit";
CREATE UNIQUE INDEX "Commit_hash_key" ON "Commit"("hash");
CREATE INDEX "Commit_projectId_createdAt_idx" ON "Commit"("projectId", "createdAt");
CREATE INDEX "Commit_branchId_createdAt_idx" ON "Commit"("branchId", "createdAt");
CREATE INDEX "Commit_parentId_idx" ON "Commit"("parentId");
CREATE INDEX "Commit_taskId_idx" ON "Commit"("taskId");
CREATE INDEX "Commit_authorId_idx" ON "Commit"("authorId");

CREATE TABLE "new_Project" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "repoName" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'Capstone Project',
    "startDate" DATETIME,
    "endDate" DATETIME,
    "createdById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Project_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Project" ("category", "createdAt", "description", "endDate", "id", "key", "repoName", "startDate", "title", "updatedAt")
SELECT "category", "createdAt", "description", "endDate", "id", "key", "repoName", "startDate", "title", "updatedAt" FROM "Project";
DROP TABLE "Project";
ALTER TABLE "new_Project" RENAME TO "Project";
CREATE UNIQUE INDEX "Project_key_key" ON "Project"("key");
CREATE INDEX "Project_createdById_idx" ON "Project"("createdById");

CREATE TABLE "new_ProjectMember" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "userId" TEXT,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "role" TEXT NOT NULL DEFAULT 'DEVELOPER',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "inviteToken" TEXT,
    "invitedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "joinedAt" DATETIME,
    CONSTRAINT "ProjectMember_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ProjectMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
-- Legacy free-text roles are normalized here; must match src/lib/roles.js normalizeRole().
INSERT INTO "new_ProjectMember" ("email", "id", "inviteToken", "invitedAt", "joinedAt", "name", "projectId", "role", "status", "userId")
SELECT
    "email", "id", "inviteToken", "invitedAt", "joinedAt", "name", "projectId",
    CASE
        WHEN lower(trim("role")) IN ('owner', 'project owner') THEN 'OWNER'
        WHEN lower(trim("role")) IN ('admin', 'lead', 'project admin', 'tech lead', 'product owner') THEN 'ADMIN'
        WHEN lower(trim("role")) IN ('viewer', 'qa', 'qa engineer', 'supervisor', 'reviewer', 'read-only') THEN 'VIEWER'
        ELSE 'DEVELOPER'
    END,
    "status", "userId"
FROM "ProjectMember";
DROP TABLE "ProjectMember";
ALTER TABLE "new_ProjectMember" RENAME TO "ProjectMember";
CREATE INDEX "ProjectMember_userId_status_idx" ON "ProjectMember"("userId", "status");
CREATE INDEX "ProjectMember_projectId_status_idx" ON "ProjectMember"("projectId", "status");
CREATE UNIQUE INDEX "ProjectMember_projectId_email_key" ON "ProjectMember"("projectId", "email");
CREATE UNIQUE INDEX "ProjectMember_projectId_userId_key" ON "ProjectMember"("projectId", "userId");

CREATE TABLE "new_Task" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'TODO',
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
    "type" TEXT NOT NULL DEFAULT 'FEATURE',
    "storyPoints" INTEGER NOT NULL DEFAULT 3,
    "startDate" DATETIME,
    "dueDate" DATETIME,
    "order" INTEGER NOT NULL DEFAULT 0,
    "projectId" TEXT NOT NULL,
    "sprintId" TEXT,
    "assigneeId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Task_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Task_sprintId_fkey" FOREIGN KEY ("sprintId") REFERENCES "Sprint" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Task_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Task" ("assigneeId", "createdAt", "description", "dueDate", "id", "key", "order", "priority", "projectId", "startDate", "status", "storyPoints", "title", "type", "updatedAt")
SELECT "assigneeId", "createdAt", "description", "dueDate", "id", "key", "order", "priority", "projectId", "startDate", "status", "storyPoints", "title", "type", "updatedAt" FROM "Task";
DROP TABLE "Task";
ALTER TABLE "new_Task" RENAME TO "Task";
CREATE UNIQUE INDEX "Task_key_key" ON "Task"("key");
CREATE INDEX "Task_projectId_status_idx" ON "Task"("projectId", "status");
CREATE INDEX "Task_projectId_sprintId_idx" ON "Task"("projectId", "sprintId");
CREATE INDEX "Task_assigneeId_idx" ON "Task"("assigneeId");
CREATE INDEX "Task_sprintId_idx" ON "Task"("sprintId");
CREATE INDEX "Task_dueDate_idx" ON "Task"("dueDate");

CREATE TABLE "new_User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT,
    "role" TEXT NOT NULL DEFAULT 'Developer',
    "avatar" TEXT NOT NULL,
    "bio" TEXT,
    "organization" TEXT DEFAULT 'University / Startup',
    "specialization" TEXT,
    "experienceYears" INTEGER NOT NULL DEFAULT 0,
    "availability" INTEGER NOT NULL DEFAULT 100,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_User" ("avatar", "bio", "createdAt", "email", "id", "name", "organization", "password", "role")
SELECT "avatar", "bio", "createdAt", "email", "id", "name", "organization", "password", "role" FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- ───────────────────────────────────────── backfill: commit DAG ──

-- Chain each commit to the previous commit on the same branch (ties broken by id
-- so the result is deterministic).
UPDATE "Commit" SET "parentId" = (
    SELECT p."id" FROM "Commit" p
    WHERE p."branchId" = "Commit"."branchId"
      AND (p."createdAt" < "Commit"."createdAt"
           OR (p."createdAt" = "Commit"."createdAt" AND p."id" < "Commit"."id"))
    ORDER BY p."createdAt" DESC, p."id" DESC
    LIMIT 1
);

-- Child branches fork from the trunk.
UPDATE "Branch"
SET "baseBranchId" = (
    SELECT m."id" FROM "Branch" m
    WHERE m."projectId" = "Branch"."projectId" AND m."name" = 'main'
)
WHERE "name" <> 'main';

-- The fork point is the newest trunk commit at or before the child's first commit.
UPDATE "Branch"
SET "forkPointId" = (
    SELECT mc."id" FROM "Commit" mc
    WHERE mc."branchId" = "Branch"."baseBranchId"
      AND mc."createdAt" <= COALESCE(
            (SELECT MIN(cc."createdAt") FROM "Commit" cc WHERE cc."branchId" = "Branch"."id"),
            "Branch"."createdAt")
    ORDER BY mc."createdAt" DESC, mc."id" DESC
    LIMIT 1
)
WHERE "baseBranchId" IS NOT NULL;

-- A child branch's first commit (the only one still parentless) hangs off the fork point.
UPDATE "Commit"
SET "parentId" = (SELECT b."forkPointId" FROM "Branch" b WHERE b."id" = "Commit"."branchId")
WHERE "parentId" IS NULL
  AND EXISTS (SELECT 1 FROM "Branch" b WHERE b."id" = "Commit"."branchId" AND b."forkPointId" IS NOT NULL);

-- ──────────────────────────────────────── backfill: ownership ──

-- The earliest admin of each project becomes its Owner.
UPDATE "ProjectMember" SET "role" = 'OWNER'
WHERE "id" IN (
    SELECT m."id" FROM "ProjectMember" m
    WHERE m."role" = 'ADMIN'
      AND NOT EXISTS (SELECT 1 FROM "ProjectMember" o WHERE o."projectId" = m."projectId" AND o."role" = 'OWNER')
      AND m."id" = (
          SELECT m2."id" FROM "ProjectMember" m2
          WHERE m2."projectId" = m."projectId" AND m2."role" = 'ADMIN'
          ORDER BY m2."invitedAt" ASC, m2."id" ASC LIMIT 1)
);

-- Safety net: a project with no admin at all would be unmanageable, so its
-- earliest active member is promoted instead.
UPDATE "ProjectMember" SET "role" = 'OWNER'
WHERE "id" IN (
    SELECT m."id" FROM "ProjectMember" m
    WHERE m."status" = 'ACTIVE'
      AND NOT EXISTS (
          SELECT 1 FROM "ProjectMember" o
          WHERE o."projectId" = m."projectId" AND o."role" IN ('OWNER', 'ADMIN'))
      AND m."id" = (
          SELECT m2."id" FROM "ProjectMember" m2
          WHERE m2."projectId" = m."projectId" AND m2."status" = 'ACTIVE'
          ORDER BY m2."invitedAt" ASC, m2."id" ASC LIMIT 1)
);

UPDATE "Project" SET "createdById" = (
    SELECT m."userId" FROM "ProjectMember" m
    WHERE m."projectId" = "Project"."id" AND m."role" = 'OWNER' AND m."userId" IS NOT NULL
    ORDER BY m."invitedAt" ASC, m."id" ASC LIMIT 1
);

-- ───────────────────────────────────────── backfill: sprints ──
-- Before this migration "the active sprint" was implicit: whatever sat in
-- IN_PROGRESS or REVIEW. That implicit sprint is made explicit here so no
-- in-flight work loses its context.

INSERT INTO "Sprint" ("id", "projectId", "name", "goal", "status", "startDate", "order", "createdAt", "updatedAt")
SELECT
    lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' ||
          substr('89ab', abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))),
    p."id",
    'Sprint 1',
    'Work already in progress when sprints were introduced.',
    'ACTIVE',
    p."startDate",
    1,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "Project" p
WHERE EXISTS (
    SELECT 1 FROM "Task" t
    WHERE t."projectId" = p."id" AND t."status" IN ('IN_PROGRESS', 'REVIEW'));

UPDATE "Task" SET "sprintId" = (
    SELECT s."id" FROM "Sprint" s
    WHERE s."projectId" = "Task"."projectId" AND s."status" = 'ACTIVE'
    ORDER BY s."order" ASC LIMIT 1
)
WHERE "status" IN ('IN_PROGRESS', 'REVIEW');

-- ──────────────────────────────────────────────── indexes ──

-- CreateIndex
CREATE INDEX "UserSkill_name_idx" ON "UserSkill"("name");

-- CreateIndex
CREATE UNIQUE INDEX "UserSkill_userId_name_key" ON "UserSkill"("userId", "name");

-- CreateIndex
CREATE INDEX "Sprint_projectId_status_idx" ON "Sprint"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Sprint_projectId_name_key" ON "Sprint"("projectId", "name");

-- CreateIndex
CREATE INDEX "Branch_projectId_status_idx" ON "Branch"("projectId", "status");

-- CreateIndex
CREATE INDEX "Branch_baseBranchId_idx" ON "Branch"("baseBranchId");

-- CreateIndex
CREATE INDEX "Branch_forkPointId_idx" ON "Branch"("forkPointId");

-- CreateIndex
CREATE UNIQUE INDEX "Branch_projectId_name_key" ON "Branch"("projectId", "name");

-- CreateIndex
CREATE INDEX "TaskFileLink_projectId_idx" ON "TaskFileLink"("projectId");

-- CreateIndex
CREATE INDEX "TaskFileLink_projectId_path_idx" ON "TaskFileLink"("projectId", "path");

-- CreateIndex
CREATE UNIQUE INDEX "TaskFileLink_taskId_path_key" ON "TaskFileLink"("taskId", "path");

-- CreateIndex
CREATE INDEX "Blocker_projectId_status_idx" ON "Blocker"("projectId", "status");

-- CreateIndex
CREATE INDEX "Blocker_taskId_idx" ON "Blocker"("taskId");

-- CreateIndex
CREATE INDEX "Blocker_reportedById_idx" ON "Blocker"("reportedById");

-- CreateIndex
CREATE INDEX "Notification_userId_readAt_idx" ON "Notification"("userId", "readAt");

-- CreateIndex
CREATE INDEX "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_projectId_idx" ON "Notification"("projectId");

-- CreateIndex
CREATE INDEX "ChatMessage_projectId_createdAt_idx" ON "ChatMessage"("projectId", "createdAt");

-- CreateIndex
CREATE INDEX "ChatMessage_userId_idx" ON "ChatMessage"("userId");

-- CreateIndex
CREATE INDEX "RepoFile_projectId_idx" ON "RepoFile"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "RepoFile_projectId_path_key" ON "RepoFile"("projectId", "path");

-- CreateIndex
CREATE INDEX "Subtask_taskId_idx" ON "Subtask"("taskId");

-- CreateIndex
CREATE INDEX "TaskComment_taskId_createdAt_idx" ON "TaskComment"("taskId", "createdAt");

-- CreateIndex
CREATE INDEX "TaskComment_userId_idx" ON "TaskComment"("userId");
