-- VS Code extension pairing: a unique connection code per project, plus the
-- status of the IDE session currently linked to it.
--
-- SQLite cannot add a NOT NULL UNIQUE column in place, so the table is rebuilt
-- (Prisma's standard redefine) and every existing project is backfilled with a
-- random KYRA-XXXX-XXXX code from the same 32-symbol alphabet the server uses
-- (no 0/O/1/I). random() is evaluated per row, so each project gets its own code.

PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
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
    "connectionCode" TEXT NOT NULL,
    "extensionStatus" TEXT NOT NULL DEFAULT 'DISCONNECTED',
    "lastSyncedAt" DATETIME,
    "connectedUserId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Project_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Project_connectedUserId_fkey" FOREIGN KEY ("connectedUserId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Project" ("category", "createdAt", "createdById", "description", "endDate", "id", "key", "repoName", "startDate", "title", "updatedAt", "connectionCode")
SELECT "category", "createdAt", "createdById", "description", "endDate", "id", "key", "repoName", "startDate", "title", "updatedAt",
    'KYRA-' || substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', (abs(random()) % 32) + 1, 1) || substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', (abs(random()) % 32) + 1, 1) || substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', (abs(random()) % 32) + 1, 1) || substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', (abs(random()) % 32) + 1, 1)
    || '-' || substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', (abs(random()) % 32) + 1, 1) || substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', (abs(random()) % 32) + 1, 1) || substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', (abs(random()) % 32) + 1, 1) || substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', (abs(random()) % 32) + 1, 1)
FROM "Project";
DROP TABLE "Project";
ALTER TABLE "new_Project" RENAME TO "Project";
CREATE UNIQUE INDEX "Project_key_key" ON "Project"("key");
CREATE UNIQUE INDEX "Project_connectionCode_key" ON "Project"("connectionCode");
CREATE INDEX "Project_createdById_idx" ON "Project"("createdById");
CREATE INDEX "Project_connectedUserId_idx" ON "Project"("connectedUserId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
