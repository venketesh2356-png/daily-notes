import { foldersApi } from '../api/folders';
import { notesApi } from '../api/notes';
import { tagsApi } from '../api/tags';
import { workspaceApi } from '../api/workspace';
import type { ChecklistItem } from '../types';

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

interface BackupNote {
  title?: string;
  content?: string;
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
}

export interface RestoreSummary {
  foldersCreated: number;
  tagsCreated: number;
  notesRestored: number;
  modulesRestored: number;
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

  if (
    folders.length === 0 &&
    tags.length === 0 &&
    notes.length === 0 &&
    workspaceModules.length === 0
  ) {
    throw new Error(
      'No Daily Notes folders, tags, notes, or workspace modules were found in this backup.'
    );
  }

  return {
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : undefined,
    version: typeof obj.version === 'string' ? obj.version : undefined,
    folders,
    tags,
    notes,
    workspaceModules,
  };
}

export async function restoreWorkspaceBackup(
  parsed: ParsedBackup,
  options: { restoreModules: boolean },
  onProgress?: (label: string, current: number, total: number) => void
): Promise<RestoreSummary> {
  const modulesToRestore = options.restoreModules ? parsed.workspaceModules : [];
  const totalSteps =
    parsed.folders.length +
    parsed.tags.length +
    parsed.notes.length +
    modulesToRestore.length;
  let step = 0;

  let foldersCreated = 0;
  let tagsCreated = 0;
  let notesRestored = 0;
  let modulesRestored = 0;
  let failedCount = 0;

  const [existingFolders, existingTags] = await Promise.all([
    foldersApi.getFolders(),
    tagsApi.getTags(),
  ]);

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

  for (const n of parsed.notes) {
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

    try {
      await notesApi.createNote({
        title: noteTitle,
        content: typeof n.content === 'string' ? n.content : '',
        noteDate: n.noteDate || new Date().toISOString(),
        folderId: mappedFolderId,
        icon: typeof n.icon === 'string' ? n.icon : null,
        coverColor: typeof n.coverColor === 'string' ? n.coverColor : null,
        isPinned: Boolean(n.isPinned),
        isFavorite: Boolean(n.isFavorite),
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
      const payload =
        typeof mod.data === 'string' ? JSON.parse(mod.data) : mod.data;
      await workspaceApi.saveModule(mod.moduleKey, payload);
      modulesRestored++;
    } catch {
      failedCount++;
    }
  }

  return {
    foldersCreated,
    tagsCreated,
    notesRestored,
    modulesRestored,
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
