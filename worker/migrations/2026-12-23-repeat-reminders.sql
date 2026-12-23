-- Run once on databases created before repeating reminders, before deploying the worker.
ALTER TABLE "Reminder" ADD COLUMN "repeat" TEXT;
ALTER TABLE "Reminder" ADD COLUMN "timeZone" TEXT;
ALTER TABLE "Reminder" ADD COLUMN "repeatFrom" TEXT;
ALTER TABLE "Reminder" ADD COLUMN "nextAt" TEXT;
CREATE INDEX IF NOT EXISTS "Reminder_nextAt_idx" ON "Reminder"("nextAt") WHERE "nextAt" IS NOT NULL;
