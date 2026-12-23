-- Run once on databases created before 2026-12-23, before deploying the worker.
-- Raising a user's tokenVersion ends every login issued before it.
ALTER TABLE "User" ADD COLUMN "tokenVersion" INTEGER NOT NULL DEFAULT 0;
