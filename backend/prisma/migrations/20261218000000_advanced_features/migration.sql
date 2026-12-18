-- Drop old global unique index on Tag.name if it still exists so per-user Tag_userId_name_key applies cleanly
DROP INDEX IF EXISTS "Tag_name_key";

-- CreateTable Folder
CREATE TABLE "Folder" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "icon" TEXT NOT NULL DEFAULT '📁',
    "color" TEXT NOT NULL DEFAULT '#6366f1',
    "position" INTEGER NOT NULL DEFAULT 0,
    "userId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Folder_pkey" PRIMARY KEY ("id")
);

-- AlterTable Note
ALTER TABLE "Note"
ADD COLUMN "folderId" INTEGER,
ADD COLUMN "isPinned" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "isFavorite" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "isArchived" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "isTrashed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "trashedAt" TIMESTAMP(3),
ADD COLUMN "icon" TEXT,
ADD COLUMN "coverColor" TEXT;

-- CreateTable ChecklistItem
CREATE TABLE "ChecklistItem" (
    "id" SERIAL NOT NULL,
    "noteId" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChecklistItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Folder_userId_name_key" ON "Folder"("userId", "name");
CREATE INDEX "Folder_userId_idx" ON "Folder"("userId");
CREATE INDEX "Note_userId_isTrashed_isArchived_idx" ON "Note"("userId", "isTrashed", "isArchived");
CREATE INDEX "Note_folderId_idx" ON "Note"("folderId");
CREATE INDEX "ChecklistItem_noteId_idx" ON "ChecklistItem"("noteId");

-- AddForeignKey
ALTER TABLE "Folder" ADD CONSTRAINT "Folder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Note" ADD CONSTRAINT "Note_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "Folder"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ChecklistItem" ADD CONSTRAINT "ChecklistItem_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "Note"("id") ON DELETE CASCADE ON UPDATE CASCADE;
