PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS "User" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "email" TEXT NOT NULL UNIQUE,
  "password" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "tokenVersion" INTEGER NOT NULL DEFAULT 0,
  "googleSub" TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS "User_googleSub_key" ON "User"("googleSub");

CREATE TABLE IF NOT EXISTS "Folder" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "name" TEXT NOT NULL,
  "icon" TEXT NOT NULL DEFAULT '📁',
  "color" TEXT NOT NULL DEFAULT '#6366f1',
  "position" INTEGER NOT NULL DEFAULT 0,
  "userId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL,
  UNIQUE("userId", "name")
);

CREATE TABLE IF NOT EXISTS "Note" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "title" TEXT NOT NULL,
  "content" TEXT NOT NULL DEFAULT '',
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL,
  "noteDate" TEXT NOT NULL,
  "userId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "folderId" INTEGER REFERENCES "Folder"("id") ON DELETE SET NULL,
  "isPinned" INTEGER NOT NULL DEFAULT 0,
  "isFavorite" INTEGER NOT NULL DEFAULT 0,
  "isArchived" INTEGER NOT NULL DEFAULT 0,
  "isTrashed" INTEGER NOT NULL DEFAULT 0,
  "trashedAt" TEXT,
  "icon" TEXT,
  "coverColor" TEXT
);

CREATE TABLE IF NOT EXISTS "ChecklistItem" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "noteId" INTEGER NOT NULL REFERENCES "Note"("id") ON DELETE CASCADE,
  "text" TEXT NOT NULL,
  "completed" INTEGER NOT NULL DEFAULT 0,
  "position" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS "Tag" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "name" TEXT NOT NULL,
  "color" TEXT NOT NULL DEFAULT '#6366f1',
  "userId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  UNIQUE("userId", "name")
);

CREATE TABLE IF NOT EXISTS "NoteTag" (
  "noteId" INTEGER NOT NULL REFERENCES "Note"("id") ON DELETE CASCADE,
  "tagId" INTEGER NOT NULL REFERENCES "Tag"("id") ON DELETE CASCADE,
  PRIMARY KEY ("noteId", "tagId")
);

CREATE TABLE IF NOT EXISTS "Reminder" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "noteId" INTEGER NOT NULL REFERENCES "Note"("id") ON DELETE CASCADE,
  "remindAt" TEXT NOT NULL,
  "message" TEXT NOT NULL DEFAULT '',
  "fired" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TEXT NOT NULL,
  "notifiedAt" TEXT,
  -- Only for repeating reminders. "nextAt" is the time after "remindAt".
  "repeat" TEXT,
  "timeZone" TEXT,
  "repeatFrom" TEXT,
  "nextAt" TEXT
);

CREATE INDEX IF NOT EXISTS "Folder_userId_idx" ON "Folder"("userId");
CREATE INDEX IF NOT EXISTS "Note_noteDate_idx" ON "Note"("noteDate");
CREATE INDEX IF NOT EXISTS "Note_userId_idx" ON "Note"("userId");
CREATE INDEX IF NOT EXISTS "Note_userId_isTrashed_isArchived_idx" ON "Note"("userId", "isTrashed", "isArchived");
CREATE INDEX IF NOT EXISTS "Note_folderId_idx" ON "Note"("folderId");
CREATE INDEX IF NOT EXISTS "ChecklistItem_noteId_idx" ON "ChecklistItem"("noteId");
CREATE INDEX IF NOT EXISTS "Tag_userId_idx" ON "Tag"("userId");
CREATE INDEX IF NOT EXISTS "Reminder_remindAt_fired_idx" ON "Reminder"("remindAt", "fired");
CREATE INDEX IF NOT EXISTS "Reminder_nextAt_idx" ON "Reminder"("nextAt") WHERE "nextAt" IS NOT NULL;

CREATE TABLE IF NOT EXISTS "PushDevice" (
  "endpoint" TEXT PRIMARY KEY,
  "userId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "p256dh" TEXT NOT NULL,
  "auth" TEXT NOT NULL,
  "tokenVersion" INTEGER NOT NULL,
  "seenAt" TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS "PushDevice_userId_idx" ON "PushDevice"("userId");

CREATE TABLE IF NOT EXISTS "NoteChunk" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "noteId" INTEGER NOT NULL,
  "chunkIndex" INTEGER NOT NULL,
  "content" TEXT NOT NULL,
  CONSTRAINT "NoteChunk_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "Note"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "NoteChunk_noteId_idx" ON "NoteChunk"("noteId", "chunkIndex");

CREATE TABLE IF NOT EXISTS "WorkspaceModule" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "userId" INTEGER NOT NULL,
  "moduleKey" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL,
  CONSTRAINT "WorkspaceModule_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "WorkspaceModule_userId_moduleKey_key" ON "WorkspaceModule"("userId", "moduleKey");

CREATE TABLE IF NOT EXISTS "RateLimit" (
  "key" TEXT NOT NULL PRIMARY KEY,
  "count" INTEGER NOT NULL,
  "resetAt" INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS "RecoveryKey" (
  "userId" INTEGER NOT NULL PRIMARY KEY,
  "keyHash" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  CONSTRAINT "RecoveryKey_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "R2Object" (
  "key" TEXT NOT NULL PRIMARY KEY,
  "userId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "noteId" INTEGER REFERENCES "Note"("id") ON DELETE CASCADE,
  "kind" TEXT NOT NULL,
  "sizeBytes" INTEGER NOT NULL,
  "contentType" TEXT NOT NULL DEFAULT 'application/octet-stream',
  "createdAt" TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS "R2Object_userId_idx" ON "R2Object"("userId");
CREATE INDEX IF NOT EXISTS "R2Object_noteId_idx" ON "R2Object"("noteId");

CREATE TABLE IF NOT EXISTS "NoteShare" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "noteId" INTEGER NOT NULL UNIQUE REFERENCES "Note"("id") ON DELETE CASCADE,
  "userId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "token" TEXT NOT NULL UNIQUE,
  "passwordHash" TEXT,
  "expiresAt" TEXT,
  "viewCount" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "NoteShare_token_idx" ON "NoteShare"("token");
CREATE INDEX IF NOT EXISTS "NoteShare_userId_idx" ON "NoteShare"("userId");

CREATE TABLE IF NOT EXISTS "UserFile" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "userId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "r2Key" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'general',
  "contentType" TEXT NOT NULL,
  "sizeBytes" INTEGER NOT NULL,
  "createdAt" TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS "UserFile_userId_idx" ON "UserFile"("userId", "createdAt" DESC);

CREATE TABLE IF NOT EXISTS "NoteVersion" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT,
  "noteId" INTEGER NOT NULL REFERENCES "Note"("id") ON DELETE CASCADE,
  "userId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "title" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "label" TEXT,
  "wordCount" INTEGER NOT NULL DEFAULT 0,
  "charCount" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS "NoteVersion_noteId_createdAt_idx" ON "NoteVersion"("noteId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "NoteVersion_userId_idx" ON "NoteVersion"("userId");
