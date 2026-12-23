-- Run once on databases created before reminder notifications, before deploying the worker.
ALTER TABLE "Reminder" ADD COLUMN "notifiedAt" TEXT;
CREATE TABLE IF NOT EXISTS "PushDevice" (
  "endpoint" TEXT PRIMARY KEY,
  "userId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "p256dh" TEXT NOT NULL,
  "auth" TEXT NOT NULL,
  "tokenVersion" INTEGER NOT NULL,
  "seenAt" TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS "PushDevice_userId_idx" ON "PushDevice"("userId");
