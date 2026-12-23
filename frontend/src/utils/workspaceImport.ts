import { authApi } from '../api/auth';
import { filesApi } from '../api/files';
import { foldersApi } from '../api/folders';
import { notesApi } from '../api/notes';
import { remindersApi } from '../api/reminders';
import { tagsApi } from '../api/tags';
import { workspaceApi } from '../api/workspace';
import type { ChecklistItem, Reminder } from '../types';
import { mergeToolBackup, planNoteRestore, type NoteIdentity } from './backupPlan';
import {
  filePath,
  planFileRestore,
  readBackupFiles,
  updateFileLinks,
  type BackupFile,
} from './backupFiles';
import { flushModules } from './cloudModules';
import { isChunkedContent } from './htmlImport';
import { sameJson } from './merge';

interface BackupFolder {
  id?: number;
  name: string;
  icon?: string;
  color?: string;
}

interface BackupTag {
  id?: number;
  name: string;
  color?: string;
}

interface BackupNoteTagRef {
  tagId?: number;
  tag?: { id?: number; name?: string };
}

interface BackupNote extends NoteIdentity {
  updatedAt?: string;
  isArchived?: boolean;
  isTrashed?: boolean;
  reminders?: Partial<Reminder>[];
  noteDate?: string;
  folderId?: number | null;
  icon?: string | null;
  coverColor?: string | null;
  isPinned?: boolean;
  isFavorite?: boolean;
  tags?: BackupNoteTagRef[];
  checklistItems?: ChecklistItem[];
}

interface BackupWorkspaceModule {
  moduleKey: string;
  data: unknown;
}

export interface ParsedBackup {
  exportedAt?: string;
  version?: string;
  folders: BackupFolder[];
  tags: BackupTag[];
  notes: BackupNote[];
  workspaceModules: BackupWorkspaceModule[];
  /** Empty in backups made before files were included. */
  files: BackupFile[];
}

export interface RestoreSummary {
  foldersCreated: number;
  tagsCreated: number;
  notesRestored: number;
  /** Already in the account, so left exactly as they are. */
  notesAlreadyThere: number;
  modulesRestored: number;
  filesRestored: number;
  failedCount: number;
}

export function parseBackupJson(rawText: string): ParsedBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(rawText);
  } catch (err) {
    throw new Error('This file is not valid JSON.', { cause: err });
  }

  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid backup format: expected a JSON object.');
  }

  const obj = raw as Record<string, unknown>;
  const folders = Array.isArray(obj.folders)
    ? (obj.folders as BackupFolder[]).filter(
        (f) => f && typeof f.name === 'string' && f.name.trim()
      )
    : [];
  const tags = Array.isArray(obj.tags)
    ? (obj.tags as BackupTag[]).filter(
        (t) => t && typeof t.name === 'string' && t.name.trim()
      )
    : [];
  const notes = Array.isArray(obj.notes)
    ? (obj.notes as BackupNote[]).filter((n) => n && typeof n === 'object')
    : [];
  const workspaceModules = Array.isArray(obj.workspaceModules)
    ? (obj.workspaceModules as BackupWorkspaceModule[]).filter(
        (m) => m && typeof m.moduleKey === 'string' && m.moduleKey.trim()
      )
    : [];

  const files = readBackupFiles(obj.files);

  if (
    files.length === 0 &&
    folders.length === 0 &&
    tags.length === 0 &&
    notes.length === 0 &&
    workspaceModules.length === 0
  ) {
    throw new Error(
      'No Daily Notes folders, tags, notes, files, or workspace modules were found in this backup.'
    );
  }

  return {
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : undefined,
    version: typeof obj.version === 'string' ? obj.version : undefined,
    folders,
    tags,
    notes,
    workspaceModules,
    files,
  };
}

export function describeRestore(summary: RestoreSummary): string {
  const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
  const parts = [
    `Restored ${count(summary.notesRestored, 'note')}`,
    summary.notesAlreadyThere > 0 &&
      `${summary.notesAlreadyThere} already in your account, left as they are`,
    summary.filesRestored > 0 && count(summary.filesRestored, 'file'),
    summary.foldersCreated > 0 && count(summary.foldersCreated, 'notebook'),
    summary.tagsCreated > 0 && count(summary.tagsCreated, 'tag'),
    summary.modulesRestored > 0 && `${count(summary.modulesRestored, 'tool')} updated`,
    summary.failedCount > 0 && `${summary.failedCount} could not be restored`,
  ];
  return parts.filter(Boolean).join(' · ');
}

/** Adds what is missing. Nothing already in the account is changed or removed. */
export async function restoreWorkspaceBackup(
  parsed: ParsedBackup,
  options: { restoreModules: boolean },
  onProgress?: (label: string, current: number, total: number) => void
): Promise<RestoreSummary> {
  const modulesToRestore = options.restoreModules ? parsed.workspaceModules : [];

  onProgress?.('Comparing with your account...', 0, 1);
  await flushModules();
  const [existingFolders, existingTags, account, accountFiles] = await Promise.all([
    foldersApi.getFolders(),
    tagsApi.getTags(),
    authApi.exportAllData(),
    parsed.files.length > 0 ? filesApi.listFiles().then((r) => r.files) : [],
  ]);
  const { missing: missingFiles, links } = planFileRestore(parsed.files, accountFiles);
  const { missing, alreadyThere } = planNoteRestore(
    parsed.notes,
    account.notes as NoteIdentity[]
  );

  const totalSteps =
    parsed.folders.length +
    parsed.tags.length +
    missingFiles.length +
    missing.length +
    modulesToRestore.length;
  let step = 0;

  let foldersCreated = 0;
  let tagsCreated = 0;
  let notesRestored = 0;
  let modulesRestored = 0;
  let filesRestored = 0;
  let failedCount = 0;

  // Before the notes, which may need the files' new addresses.
  for (const f of missingFiles) {
    step++;
    onProgress?.(`Restoring file: ${f.name}`, step, totalSteps);
    try {
      const restored = await filesApi.restoreFile(f);
      if (filePath(restored.publicUrl) !== filePath(f.publicUrl)) {
        links.set(filePath(f.publicUrl), restored.publicUrl);
      }
      filesRestored++;
    } catch {
      failedCount++;
    }
  }

  const folderByName = new Map<string, number>();
  for (const f of existingFolders) {
    folderByName.set(f.name.trim().toLowerCase(), f.id);
  }
  const folderIdMap = new Map<number, number>();

  for (const f of parsed.folders) {
    step++;
    const key = f.name.trim().toLowerCase();
    onProgress?.(`Restoring notebook: ${f.name}`, step, totalSteps);
    const existingId = folderByName.get(key);
    if (existingId !== undefined) {
      if (typeof f.id === 'number') folderIdMap.set(f.id, existingId);
      continue;
    }
    try {
      const created = await foldersApi.createFolder({
        name: f.name.trim().slice(0, 60),
        icon: f.icon || '📁',
        color: f.color && /^#[0-9a-fA-F]{6}$/.test(f.color) ? f.color : '#6366f1',
      });
      folderByName.set(key, created.id);
      if (typeof f.id === 'number') folderIdMap.set(f.id, created.id);
      foldersCreated++;
    } catch {
      failedCount++;
    }
  }

  const tagByName = new Map<string, number>();
  for (const t of existingTags) {
    tagByName.set(t.name.trim().toLowerCase(), t.id);
  }
  const tagIdMap = new Map<number, number>();

  for (const t of parsed.tags) {
    step++;
    const key = t.name.trim().toLowerCase();
    onProgress?.(`Restoring tag: #${t.name}`, step, totalSteps);
    const existingId = tagByName.get(key);
    if (existingId !== undefined) {
      if (typeof t.id === 'number') tagIdMap.set(t.id, existingId);
      continue;
    }
    try {
      const created = await tagsApi.createTag(
        t.name.trim().slice(0, 40),
        t.color && /^#[0-9a-fA-F]{6}$/.test(t.color) ? t.color : '#6366f1'
      );
      tagByName.set(key, created.id);
      if (typeof t.id === 'number') tagIdMap.set(t.id, created.id);
      tagsCreated++;
    } catch {
      failedCount++;
    }
  }

  // Oldest first, so lists keep their order.
  for (const n of [...missing].reverse()) {
    step++;
    const noteTitle =
      typeof n.title === 'string' && n.title.trim()
        ? n.title.trim().slice(0, 200)
        : 'Untitled Note';
    onProgress?.(`Restoring note: ${noteTitle}`, step, totalSteps);

    const mappedFolderId =
      typeof n.folderId === 'number' ? (folderIdMap.get(n.folderId) ?? null) : null;

    const mappedTagIds: number[] = [];
    if (Array.isArray(n.tags)) {
      for (const ref of n.tags) {
        const refId = ref.tagId ?? ref.tag?.id;
        if (typeof refId === 'number' && tagIdMap.has(refId)) {
          mappedTagIds.push(tagIdMap.get(refId)!);
        } else if (ref.tag?.name) {
          const found = tagByName.get(ref.tag.name.trim().toLowerCase());
          if (found !== undefined) mappedTagIds.push(found);
        }
      }
    }

    if (typeof n.content === 'string' && isChunkedContent(n.content)) {
      failedCount++; // the backup was too big to include this note's text
      continue;
    }

    try {
      const created = await notesApi.createNote({
        title: noteTitle,
        content: typeof n.content === 'string' ? updateFileLinks(n.content, links) : '',
        noteDate: n.noteDate || new Date().toISOString(),
        folderId: mappedFolderId,
        icon: typeof n.icon === 'string' ? n.icon : null,
        coverColor: typeof n.coverColor === 'string' ? n.coverColor : null,
        isPinned: Boolean(n.isPinned),
        isFavorite: Boolean(n.isFavorite),
        isArchived: Boolean(n.isArchived),
        isTrashed: Boolean(n.isTrashed),
        createdAt: n.createdAt,
        updatedAt: n.updatedAt,
        tagIds: Array.from(new Set(mappedTagIds)),
        checklistItems: Array.isArray(n.checklistItems)
          ? n.checklistItems
              .filter((c) => c && typeof c.text === 'string' && c.text.trim())
              .map((c) => ({
                text: c.text.trim().slice(0, 500),
                completed: Boolean(c.completed),
              }))
          : [],
      });
      notesRestored++;
      for (const r of n.reminders ?? []) {
        if (!r.remindAt || r.fired) continue;
        // The API moves a repeating one on to its next time.
        if (!r.repeat && Date.parse(r.remindAt) <= Date.now()) continue;
        await remindersApi
          .createReminder({
            noteId: created.id,
            remindAt: (r.repeat && r.repeatFrom) || r.remindAt,
            message: r.message ?? undefined,
            repeat: r.repeat ?? null,
            timeZone: r.timeZone ?? undefined,
          })
          .catch(() => failedCount++);
      }
    } catch {
      failedCount++;
    }
  }

  for (const mod of modulesToRestore) {
    step++;
    onProgress?.(`Restoring module: ${mod.moduleKey}`, step, totalSteps);
    if (!/^[a-z0-9_-]{1,40}$/.test(mod.moduleKey)) {
      failedCount++;
      continue;
    }
    try {
      const payload = JSON.parse(
        updateFileLinks(
          typeof mod.data === 'string' ? mod.data : JSON.stringify(mod.data),
          links
        )
      );
      const now = await workspaceApi.getModule<unknown>(mod.moduleKey);
      const merged = mergeToolBackup(now.data, payload);
      if (sameJson(merged, now.data)) continue;
      await workspaceApi.saveModule(mod.moduleKey, merged, now.updatedAt);
      modulesRestored++;
    } catch {
      failedCount++;
    }
  }

  return {
    foldersCreated,
    tagsCreated,
    notesRestored,
    notesAlreadyThere: alreadyThere,
    modulesRestored,
    filesRestored,
    failedCount,
  };
}

const MAX_MD_FILE_BYTES = 5 * 1024 * 1024;

function stripFrontmatter(text: string): string {
  if (!text.startsWith('---\n') && !text.startsWith('---\r\n')) {
    return text;
  }
  const match = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/.exec(text);
  return match ? text.slice(match[0].length) : text;
}

function extractTitleFromMarkdown(content: string, filename: string): string {
  const headingMatch = /^#\s+(.+)$/m.exec(content);
  if (headingMatch?.[1]?.trim()) {
    return headingMatch[1].trim().slice(0, 180);
  }
  return filename.replace(/\.(md|markdown|txt)$/i, '').trim() || 'Imported Note';
}

export async function importMarkdownFiles(
  files: File[],
  folderId: number | null,
  onProgress?: (label: string, current: number, total: number) => void
): Promise<{
  importedCount: number;
  failedCount: number;
  firstCreatedId: number | null;
}> {
  let importedCount = 0;
  let failedCount = 0;
  let firstCreatedId: number | null = null;

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    onProgress?.(`Importing ${file.name}...`, i + 1, files.length);
    if (file.size > MAX_MD_FILE_BYTES) {
      failedCount++;
      continue;
    }
    try {
      const raw = await file.text();
      const cleaned = stripFrontmatter(raw).trim();
      const title = extractTitleFromMarkdown(cleaned, file.name);
      const created = await notesApi.createNote({
        title,
        content: cleaned,
        icon: file.name.toLowerCase().endsWith('.txt') ? '📄' : '📝',
        folderId,
        noteDate: new Date().toISOString(),
      });
      if (firstCreatedId === null) firstCreatedId = created.id;
      importedCount++;
    } catch {
      failedCount++;
    }
  }

  return { importedCount, failedCount, firstCreatedId };
}
