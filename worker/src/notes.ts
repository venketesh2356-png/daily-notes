import { json } from "./http";

const R2_NOTE_THRESHOLD = 100_000;
const CHUNK_THRESHOLD = 400_000;
const CHUNK_SIZE = 400_000;
const HTML_MARKER = "<!--DAILY_NOTES_HTML_DOCUMENT-->";
const HTML_LIKE = `${HTML_MARKER}%`;
const CHUNKED_PREFIX = "<!--DAILY_NOTES_CHUNKED:";
const ENCRYPTED_PREFIX = "<!--DAILY_NOTES_ENCRYPTED_V1-->";
const MAX_VERSIONS_PER_NOTE = 25;
const AUTO_VERSION_INTERVAL_MS = 5 * 60 * 1000;
const MAX_VERSIONABLE_BYTES = R2_NOTE_THRESHOLD;
export const MAX_USER_STORAGE_BYTES = 15 * 1024 * 1024;
export const MAX_FREE_FILE_SIZE_BYTES = 2 * 1024 * 1024;
export const MAX_ADMIN_FILE_SIZE_BYTES = 10 * 1024 * 1024;
export const MAX_USER_NOTES = 2000;
export const GLOBAL_R2_CAP_BYTES = 9 * 1024 * 1024 * 1024;

export async function getGlobalR2Bytes(db: D1Database): Promise<number> {
  const row = await db
    .prepare(`SELECT COALESCE(SUM("sizeBytes"), 0) AS "totalBytes" FROM "R2Object"`)
    .first<{ totalBytes: number | null }>();
  return Number(row?.totalBytes ?? 0);
}

export async function deleteR2Keys(
  storage: R2Bucket | undefined,
  keys: string[]
): Promise<void> {
  if (!storage || keys.length === 0) return;
  const BATCH_SIZE = 500;
  for (let i = 0; i < keys.length; i += BATCH_SIZE) {
    const batch = keys.slice(i, i + BATCH_SIZE);
    try {
      await storage.delete(batch);
    } catch (err) {
      console.error(
        JSON.stringify({
          level: "error",
          action: "r2_delete",
          count: batch.length,
          error: err instanceof Error ? err.message : String(err),
        })
      );
    }
  }
}

// Note content is user-supplied, so a key found in it is only trusted when it is
// this note's own file. Otherwise a note could point at another user's file.
function extractR2Key(storedContent: string, noteId: number): string | null {
  const match = /<!--DAILY_NOTES_CHUNKED:\d+:R2:(notes\/\d+\/(\d+)\.txt)-->/.exec(
    storedContent
  );
  return match && match[2] === String(noteId) ? match[1] : null;
}

export async function getUserUsage(
  db: D1Database,
  userId: number,
  unlimited = false
) {
  const [noteStats, chunkStats, modStats, r2Stats] = await Promise.all([
    db
      .prepare(
        `SELECT COUNT(*) AS "noteCount",
                COALESCE(SUM(CASE WHEN "content" LIKE '%<!--DAILY_NOTES_CHUNKED:%' THEN 0 ELSE LENGTH("content") END), 0) AS "inlineBytes"
         FROM "Note" WHERE "userId" = ?`
      )
      .bind(userId)
      .first<{ noteCount: number | null; inlineBytes: number | null }>(),
    db
      .prepare(
        `SELECT COALESCE(SUM(LENGTH(c."content")), 0) AS "chunkBytes"
         FROM "NoteChunk" c
         INNER JOIN "Note" n ON n."id" = c."noteId"
         WHERE n."userId" = ?`
      )
      .bind(userId)
      .first<{ chunkBytes: number | null }>(),
    db
      .prepare(
        `SELECT COALESCE(SUM(LENGTH("data")), 0) AS "modBytes"
         FROM "WorkspaceModule" WHERE "userId" = ?`
      )
      .bind(userId)
      .first<{ modBytes: number | null }>(),
    db
      .prepare(
        `SELECT COALESCE(SUM("sizeBytes"), 0) AS "r2Bytes"
         FROM "R2Object" WHERE "userId" = ?`
      )
      .bind(userId)
      .first<{ r2Bytes: number | null }>(),
  ]);

  const noteCount = Number(noteStats?.noteCount ?? 0);
  const usedBytes =
    Number(noteStats?.inlineBytes ?? 0) +
    Number(chunkStats?.chunkBytes ?? 0) +
    Number(modStats?.modBytes ?? 0) +
    Number(r2Stats?.r2Bytes ?? 0);
  const percentUsed = unlimited
    ? 0
    : Math.min(
        100,
        Math.round((usedBytes / MAX_USER_STORAGE_BYTES) * 1000) / 10
      );

  return {
    usedBytes,
    maxBytes: unlimited ? null : MAX_USER_STORAGE_BYTES,
    maxFileSizeBytes: unlimited
      ? MAX_ADMIN_FILE_SIZE_BYTES
      : MAX_FREE_FILE_SIZE_BYTES,
    noteCount,
    maxNotes: unlimited ? null : MAX_USER_NOTES,
    percentUsed,
    unlimited,
  };
}

export function isChunkedPlaceholder(content: string): boolean {
  return content.includes(CHUNKED_PREFIX);
}

function buildChunkedPlaceholder(
  content: string,
  r2Key?: string,
  byteLength?: number
): string {
  const isHtml = content.startsWith(HTML_MARKER);
  const rawPreview = isHtml
    ? content
        .slice(HTML_MARKER.length, HTML_MARKER.length + 12_000)
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 180)
    : content.slice(0, 180);
  const tag = r2Key
    ? `${CHUNKED_PREFIX}${byteLength ?? content.length}:R2:${r2Key}-->`
    : `${CHUNKED_PREFIX}${content.length}-->`;
  return isHtml ? `${HTML_MARKER}\n${tag}\n${rawPreview}` : `${tag}\n${rawPreview}`;
}

async function saveNoteContent(
  db: D1Database,
  storage: R2Bucket | undefined,
  userId: number,
  noteId: number,
  content: string
): Promise<string> {
  await db.prepare(`DELETE FROM "NoteChunk" WHERE "noteId" = ?`).bind(noteId).run();

  if (storage && content.length > R2_NOTE_THRESHOLD) {
    const bytes = new TextEncoder().encode(content);
    const r2Key = `notes/${userId}/${noteId}.txt`;
    await storage.put(r2Key, bytes, {
      httpMetadata: { contentType: "text/plain; charset=utf-8" },
    });
    const now = new Date().toISOString();
    await db
      .prepare(
        `INSERT INTO "R2Object" ("key", "userId", "noteId", "kind", "sizeBytes", "contentType", "createdAt")
         VALUES (?, ?, ?, 'note', ?, 'text/plain; charset=utf-8', ?)
         ON CONFLICT("key") DO UPDATE SET
           "sizeBytes" = excluded."sizeBytes",
           "createdAt" = excluded."createdAt"`
      )
      .bind(r2Key, userId, noteId, bytes.byteLength, now)
      .run();
    return buildChunkedPlaceholder(content, r2Key, bytes.byteLength);
  }

  if (storage) {
    const oldObjs = await db
      .prepare(`SELECT "key" FROM "R2Object" WHERE "noteId" = ?`)
      .bind(noteId)
      .all<{ key: string }>();
    if (oldObjs.results.length > 0) {
      await db.prepare(`DELETE FROM "R2Object" WHERE "noteId" = ?`).bind(noteId).run();
      await deleteR2Keys(
        storage,
        oldObjs.results.map((r) => r.key)
      );
    }
  }

  if (!storage && content.length > CHUNK_THRESHOLD) {
    for (let offset = 0, idx = 0; offset < content.length; offset += CHUNK_SIZE, idx++) {
      const chunk = content.slice(offset, offset + CHUNK_SIZE);
      await db
        .prepare(
          `INSERT INTO "NoteChunk" ("noteId", "chunkIndex", "content") VALUES (?, ?, ?)`
        )
        .bind(noteId, idx, chunk)
        .run();
    }
    return buildChunkedPlaceholder(content);
  }

  return content;
}

export async function reassembleNoteContent(
  db: D1Database,
  storage: R2Bucket | undefined,
  noteId: number,
  storedContent: string
): Promise<string> {
  if (!isChunkedPlaceholder(storedContent)) {
    return storedContent;
  }
  const r2Key = extractR2Key(storedContent, noteId);
  if (r2Key && storage) {
    const obj = await storage.get(r2Key);
    if (obj) {
      return await obj.text();
    }
  }
  const chunksRes = await db
    .prepare(
      `SELECT "content" FROM "NoteChunk" WHERE "noteId" = ? ORDER BY "chunkIndex" ASC`
    )
    .bind(noteId)
    .all<{ content: string }>();
  if (chunksRes.results.length === 0) {
    return storedContent;
  }
  return chunksRes.results.map((c) => c.content).join("");
}

interface NoteRow {
  id: number;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  noteDate: string;
  userId: number;
  folderId: number | null;
  isPinned: number;
  isFavorite: number;
  isArchived: number;
  isTrashed: number;
  trashedAt: string | null;
  icon: string | null;
  coverColor: string | null;
}

interface FolderRow {
  id: number;
  name: string;
  icon: string;
  color: string;
  position: number;
  userId: number;
  createdAt: string;
  updatedAt: string;
}

interface NoteTagJoinedRow {
  noteId: number;
  tagId: number;
  tag_id: number;
  tag_name: string;
  tag_color: string;
  tag_userId: number;
}

interface ReminderRow {
  id: number;
  noteId: number;
  remindAt: string;
  message: string;
  repeat: string | null;
  repeatFrom: string | null;
  fired: number;
  createdAt: string;
}

interface ChecklistRow {
  id: number;
  noteId: number;
  text: string;
  completed: number;
  position: number;
  createdAt: string;
  updatedAt: string;
}

function getDayBounds(date = new Date()) {
  const start = new Date(date);
  start.setUTCHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);
  return { start: start.toISOString(), end: end.toISOString() };
}

/** The day or month on the user's own clock, sent by the app as exact times. */
function getClientRange(url: URL): { start: string; end: string } | null {
  const start = parseTime(url.searchParams.get("from"));
  const end = parseTime(url.searchParams.get("to"));
  return start && end && start < end ? { start, end } : null;
}

function parseTime(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

function parseDateBounds(dateStr: string): { start: string; end: string } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (match) {
    const year = parseInt(match[1], 10);
    const month = parseInt(match[2], 10) - 1;
    const day = parseInt(match[3], 10);
    const start = new Date(Date.UTC(year, month, day, 0, 0, 0, 0));
    const end = new Date(Date.UTC(year, month, day + 1, 0, 0, 0, 0));
    return { start: start.toISOString(), end: end.toISOString() };
  }
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return null;
  return getDayBounds(parsed);
}

function parseMonthBounds(monthStr: string): { start: string; end: string } | null {
  const match = /^(\d{4})-(\d{2})$/.exec(monthStr);
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10) - 1;
  const start = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(year, month + 1, 1, 0, 0, 0, 0));
  return { start: start.toISOString(), end: end.toISOString() };
}

export async function hydrateNotes(db: D1Database, noteRows: NoteRow[]) {
  if (noteRows.length === 0) return [];

  // D1 allows at most 100 bound values per query, so ids go in as one JSON list.
  const noteIds = JSON.stringify(noteRows.map((n) => n.id));

  const folderIds = Array.from(
    new Set(noteRows.map((n) => n.folderId).filter((id): id is number => id !== null))
  );

  const [foldersRes, tagsRes, remindersRes, checklistRes] = await Promise.all([
    folderIds.length > 0
      ? db
          .prepare(
            `SELECT * FROM "Folder" WHERE "id" IN (SELECT "value" FROM json_each(?))`
          )
          .bind(JSON.stringify(folderIds))
          .all<FolderRow>()
      : Promise.resolve({ results: [] as FolderRow[] }),
    db
      .prepare(
        `SELECT nt."noteId", nt."tagId", t."id" AS "tag_id", t."name" AS "tag_name", t."color" AS "tag_color", t."userId" AS "tag_userId"
         FROM "NoteTag" nt
         JOIN "Tag" t ON t."id" = nt."tagId"
         WHERE nt."noteId" IN (SELECT "value" FROM json_each(?))`
      )
      .bind(noteIds)
      .all<NoteTagJoinedRow>(),
    db
      .prepare(
        `SELECT * FROM "Reminder" WHERE "noteId" IN (SELECT "value" FROM json_each(?)) ORDER BY "remindAt" ASC`
      )
      .bind(noteIds)
      .all<ReminderRow>(),
    db
      .prepare(
        `SELECT * FROM "ChecklistItem" WHERE "noteId" IN (SELECT "value" FROM json_each(?)) ORDER BY "position" ASC, "id" ASC`
      )
      .bind(noteIds)
      .all<ChecklistRow>(),
  ]);

  const folderMap = new Map<number, FolderRow>();
  for (const f of foldersRes.results) folderMap.set(f.id, f);

  const tagMap = new Map<number, Array<{ noteId: number; tagId: number; tag: { id: number; name: string; color: string; userId: number } }>>();
  for (const row of tagsRes.results) {
    const list = tagMap.get(row.noteId) || [];
    list.push({
      noteId: row.noteId,
      tagId: row.tagId,
      tag: {
        id: row.tag_id,
        name: row.tag_name,
        color: row.tag_color,
        userId: row.tag_userId,
      },
    });
    tagMap.set(row.noteId, list);
  }

  const reminderMap = new Map<number, Array<Omit<ReminderRow, "fired"> & { fired: boolean }>>();
  for (const r of remindersRes.results) {
    const list = reminderMap.get(r.noteId) || [];
    list.push({ ...r, fired: Boolean(r.fired) });
    reminderMap.set(r.noteId, list);
  }

  const checklistMap = new Map<number, Array<Omit<ChecklistRow, "completed"> & { completed: boolean }>>();
  for (const c of checklistRes.results) {
    const list = checklistMap.get(c.noteId) || [];
    list.push({ ...c, completed: Boolean(c.completed) });
    checklistMap.set(c.noteId, list);
  }

  return noteRows.map((n) => ({
    ...n,
    isPinned: Boolean(n.isPinned),
    isFavorite: Boolean(n.isFavorite),
    isArchived: Boolean(n.isArchived),
    isTrashed: Boolean(n.isTrashed),
    folder: n.folderId !== null ? folderMap.get(n.folderId) ?? null : null,
    tags: tagMap.get(n.id) ?? [],
    reminders: reminderMap.get(n.id) ?? [],
    checklistItems: checklistMap.get(n.id) ?? [],
  }));
}

export async function getHydratedNoteById(
  db: D1Database,
  storage: R2Bucket | undefined,
  userId: number,
  id: number
) {
  const row = await db
    .prepare(`SELECT * FROM "Note" WHERE "id" = ? AND "userId" = ?`)
    .bind(id, userId)
    .first<NoteRow>();
  if (!row) return null;
  row.content = await reassembleNoteContent(db, storage, id, row.content);
  const hydrated = await hydrateNotes(db, [row]);
  return hydrated[0] ?? null;
}

export async function handleNoteStats(
  db: D1Database,
  userId: number,
  url: URL,
  cors: Record<string, string>
): Promise<Response> {
  const { start, end } = getClientRange(url) ?? getDayBounds();

  const row = await db
    .prepare(
      `SELECT
        SUM(CASE WHEN "isTrashed" = 0 AND "isArchived" = 0 AND "content" NOT LIKE ? THEN 1 ELSE 0 END) AS "all",
        SUM(CASE WHEN "isTrashed" = 0 AND "isArchived" = 0 AND "content" NOT LIKE ? AND "noteDate" >= ? AND "noteDate" < ? THEN 1 ELSE 0 END) AS "today",
        SUM(CASE WHEN "isTrashed" = 0 AND "isArchived" = 0 AND "content" LIKE ? THEN 1 ELSE 0 END) AS "html",
        SUM(CASE WHEN "isTrashed" = 0 AND "isArchived" = 0 AND "isFavorite" = 1 THEN 1 ELSE 0 END) AS "favorites",
        SUM(CASE WHEN "isTrashed" = 0 AND "isArchived" = 1 THEN 1 ELSE 0 END) AS "archived",
        SUM(CASE WHEN "isTrashed" = 1 THEN 1 ELSE 0 END) AS "trash",
        SUM(CASE WHEN "isTrashed" = 0 AND "isArchived" = 0 AND "folderId" IS NULL AND "content" NOT LIKE ? THEN 1 ELSE 0 END) AS "unfiled"
       FROM "Note"
       WHERE "userId" = ?`
    )
    .bind(HTML_LIKE, HTML_LIKE, start, end, HTML_LIKE, HTML_LIKE, userId)
    .first<Record<string, number | null>>();

  return json(
    {
      all: Number(row?.all ?? 0),
      today: Number(row?.today ?? 0),
      html: Number(row?.html ?? 0),
      favorites: Number(row?.favorites ?? 0),
      archived: Number(row?.archived ?? 0),
      trash: Number(row?.trash ?? 0),
      unfiled: Number(row?.unfiled ?? 0),
    },
    200,
    cors
  );
}

export async function handleListNotes(
  db: D1Database,
  userId: number,
  url: URL,
  cors: Record<string, string>
): Promise<Response> {
  const view = url.searchParams.get("view") || "all";
  const includeHtml = url.searchParams.get("includeHtml") === "1";
  const search = url.searchParams.get("search");
  const tagId = url.searchParams.get("tagId");
  const folderId = url.searchParams.get("folderId");
  const date = url.searchParams.get("date");
  const month = url.searchParams.get("month");
  const sort = url.searchParams.get("sort") || "updated";
  const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10) || 1);
  const limit = Math.min(200, Math.max(1, parseInt(url.searchParams.get("limit") || "100", 10) || 100));
  const offset = (page - 1) * limit;

  const isExplicitFolderOrTag =
    (Boolean(folderId) && folderId !== "unfiled") || Boolean(tagId);

  const conditions: string[] = [`n."userId" = ?`];
  const binds: unknown[] = [userId];

  if (view === "trash") {
    conditions.push(`n."isTrashed" = 1`);
  } else if (view === "archived") {
    conditions.push(`n."isTrashed" = 0`, `n."isArchived" = 1`);
  } else if (view === "html") {
    conditions.push(`n."isTrashed" = 0`, `n."isArchived" = 0`, `n."content" LIKE ?`);
    binds.push(HTML_LIKE);
  } else {
    conditions.push(`n."isTrashed" = 0`, `n."isArchived" = 0`);
    if (view === "favorites") {
      conditions.push(`n."isFavorite" = 1`);
    } else if (view === "today") {
      const { start, end } = getClientRange(url) ?? getDayBounds();
      conditions.push(`n."noteDate" >= ?`, `n."noteDate" < ?`);
      binds.push(start, end);
      if (!includeHtml) {
        conditions.push(`n."content" NOT LIKE ?`);
        binds.push(HTML_LIKE);
      }
    } else if (!includeHtml && !isExplicitFolderOrTag) {
      conditions.push(`n."content" NOT LIKE ?`);
      binds.push(HTML_LIKE);
    }
  }

  if (folderId === "unfiled") {
    conditions.push(`n."folderId" IS NULL`);
  } else if (folderId) {
    const parsed = parseInt(folderId, 10);
    if (!Number.isNaN(parsed)) {
      conditions.push(`n."folderId" = ?`);
      binds.push(parsed);
    }
  }

  if (tagId) {
    const parsed = parseInt(tagId, 10);
    if (!Number.isNaN(parsed)) {
      conditions.push(
        `EXISTS (SELECT 1 FROM "NoteTag" nt WHERE nt."noteId" = n."id" AND nt."tagId" = ?)`
      );
      binds.push(parsed);
    }
  }

  if (date) {
    const bounds = getClientRange(url) ?? parseDateBounds(date);
    if (bounds) {
      conditions.push(`n."noteDate" >= ?`, `n."noteDate" < ?`);
      binds.push(bounds.start, bounds.end);
    }
  } else if (month) {
    const bounds = getClientRange(url) ?? parseMonthBounds(month);
    if (bounds) {
      conditions.push(`n."noteDate" >= ?`, `n."noteDate" < ?`);
      binds.push(bounds.start, bounds.end);
    }
  }

  if (search && search.trim()) {
    const like = `%${search.trim().toLowerCase()}%`;
    conditions.push(
      `(LOWER(n."title") LIKE ? OR LOWER(n."content") LIKE ? OR (instr(n."content", '${ENCRYPTED_PREFIX}') <> 1 AND EXISTS (SELECT 1 FROM "ChecklistItem" ci WHERE ci."noteId" = n."id" AND LOWER(ci."text") LIKE ?)))`
    );
    binds.push(like, like, like);
  }

  const orderParts: string[] = [];
  if (view !== "trash") {
    orderParts.push(`n."isPinned" DESC`);
  }
  switch (sort) {
    case "created":
      orderParts.push(`n."createdAt" DESC`);
      break;
    case "noteDate":
      orderParts.push(`n."noteDate" DESC`);
      break;
    case "title":
      orderParts.push(`LOWER(n."title") ASC`);
      break;
    case "updated":
    default:
      orderParts.push(`n."updatedAt" DESC`);
      break;
  }

  // Without a tie-breaker, notes that sort equally could repeat or go missing between pages.
  orderParts.push(`n."id" DESC`);

  const sql = `SELECT n.* FROM "Note" n WHERE ${conditions.join(" AND ")} ORDER BY ${orderParts.join(", ")} LIMIT ? OFFSET ?`;
  binds.push(limit, offset);

  const res = await db.prepare(sql).bind(...binds).all<NoteRow>();
  const hydrated = await hydrateNotes(db, res.results);
  return json(hydrated, 200, cors);
}

export async function handleTodayNotes(
  db: D1Database,
  userId: number,
  url: URL,
  cors: Record<string, string>
): Promise<Response> {
  const { start, end } = getClientRange(url) ?? getDayBounds();
  const res = await db
    .prepare(
      `SELECT * FROM "Note"
       WHERE "userId" = ? AND "isTrashed" = 0 AND "isArchived" = 0
         AND "noteDate" >= ? AND "noteDate" < ?
       ORDER BY "isPinned" DESC, "updatedAt" DESC`
    )
    .bind(userId, start, end)
    .all<NoteRow>();
  return json(await hydrateNotes(db, res.results), 200, cors);
}

export async function handleCreateNote(
  db: D1Database,
  storage: R2Bucket | undefined,
  userId: number,
  body: Record<string, unknown>,
  cors: Record<string, string>,
  unlimited = false
): Promise<Response> {
  const title =
    typeof body.title === "string" && body.title.trim()
      ? body.title.trim().slice(0, 200)
      : "Untitled Note";
  const content = typeof body.content === "string" ? body.content : "";
  const contentBytes = new TextEncoder().encode(content).byteLength;
  const noteDate = body.noteDate
    ? new Date(String(body.noteDate)).toISOString()
    : new Date().toISOString();
  const folderId =
    body.folderId === null || body.folderId === undefined
      ? null
      : Number(body.folderId);
  const icon = typeof body.icon === "string" ? body.icon.slice(0, 16) : null;
  const coverColor =
    typeof body.coverColor === "string" ? body.coverColor.slice(0, 32) : null;
  const isPinned = body.isPinned ? 1 : 0;
  const isFavorite = body.isFavorite ? 1 : 0;

  if (folderId !== null) {
    const folder = await db
      .prepare(`SELECT "id" FROM "Folder" WHERE "id" = ? AND "userId" = ?`)
      .bind(folderId, userId)
      .first();
    if (!folder) {
      return json({ error: "Folder not found" }, 404, cors);
    }
  }

  if (!unlimited) {
    if (contentBytes > MAX_FREE_FILE_SIZE_BYTES) {
      return json(
        {
          error: "Note content exceeds 2 MB free single-item limit.",
        },
        413,
        cors
      );
    }
    const usage = await getUserUsage(db, userId, false);
    if (usage.noteCount >= MAX_USER_NOTES) {
      return json(
        {
          error:
            "Account note limit reached (max 2,000 notes). Empty Trash or delete old notes to continue.",
        },
        403,
        cors
      );
    }
    if (usage.usedBytes + contentBytes > MAX_USER_STORAGE_BYTES) {
      return json(
        {
          error:
            "Storage quota exceeded (15 MB free limit). Delete large files or empty Trash to free space.",
        },
        413,
        cors
      );
    }
  }

  const shouldOffloadR2 = Boolean(storage && content.length > R2_NOTE_THRESHOLD);
  const shouldChunkD1 = Boolean(!storage && content.length > CHUNK_THRESHOLD);

  if (shouldOffloadR2) {
    const globalBytes = await getGlobalR2Bytes(db);
    if (globalBytes + contentBytes > GLOBAL_R2_CAP_BYTES) {
      return json(
        {
          error:
            "Global cloud storage safety cap (9 GB free-tier limit) reached. Delete old files to free space.",
        },
        507,
        cors
      );
    }
  }

  const now = new Date().toISOString();
  // A restored backup keeps its original times and stays archived or in Trash.
  const pastTime = (value: unknown) => {
    const time = parseTime(value);
    return time && time < now ? time : now;
  };
  const createdAt = pastTime(body.createdAt);
  const updatedAt = pastTime(body.updatedAt);
  const isArchived = body.isArchived === true ? 1 : 0;
  const isTrashed = body.isTrashed === true ? 1 : 0;
  const initialContent =
    shouldOffloadR2 || shouldChunkD1
      ? buildChunkedPlaceholder(content)
      : content;
  const insertRes = await db
    .prepare(
      `INSERT INTO "Note" ("title", "content", "createdAt", "updatedAt", "noteDate", "userId", "folderId", "isPinned", "isFavorite", "icon", "coverColor", "isArchived", "isTrashed", "trashedAt")
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      title,
      initialContent,
      createdAt,
      updatedAt,
      noteDate,
      userId,
      folderId,
      isPinned,
      isFavorite,
      icon,
      coverColor,
      isArchived,
      isTrashed,
      isTrashed ? now : null
    )
    .run();

  const noteId = Number(insertRes.meta.last_row_id);

  if (shouldOffloadR2) {
    try {
      const placeholder = await saveNoteContent(db, storage, userId, noteId, content);
      await db
        .prepare(`UPDATE "Note" SET "content" = ? WHERE "id" = ?`)
        .bind(placeholder, noteId)
        .run();
    } catch (err) {
      await db.prepare(`DELETE FROM "Note" WHERE "id" = ?`).bind(noteId).run();
      throw err;
    }
  } else if (shouldChunkD1) {
    await saveNoteContent(db, storage, userId, noteId, content);
  }

  if (Array.isArray(body.tagIds) && body.tagIds.length > 0) {
    const rawIds = body.tagIds.map(Number).filter((n) => Number.isInteger(n));
    if (rawIds.length > 0) {
      const validTags = await db
        .prepare(
          `SELECT "id" FROM "Tag" WHERE "userId" = ? AND "id" IN (SELECT "value" FROM json_each(?))`
        )
        .bind(userId, JSON.stringify(rawIds))
        .all<{ id: number }>();

      const stmts = validTags.results.map((t) =>
        db
          .prepare(`INSERT OR IGNORE INTO "NoteTag" ("noteId", "tagId") VALUES (?, ?)`)
          .bind(noteId, t.id)
      );
      if (stmts.length > 0) await db.batch(stmts);
    }
  }

  if (Array.isArray(body.checklistItems) && body.checklistItems.length > 0) {
    const stmts: D1PreparedStatement[] = [];
    body.checklistItems.forEach((raw, idx) => {
      const item = raw as { text?: unknown; completed?: unknown };
      const text = typeof item.text === "string" ? item.text.trim().slice(0, 500) : "";
      if (!text) return;
      stmts.push(
        db
          .prepare(
            `INSERT INTO "ChecklistItem" ("noteId", "text", "completed", "position", "createdAt", "updatedAt")
             VALUES (?, ?, ?, ?, ?, ?)`
          )
          .bind(noteId, text, item.completed ? 1 : 0, idx, now, now)
      );
    });
    if (stmts.length > 0) await db.batch(stmts);
  }

  const created = await getHydratedNoteById(db, storage, userId, noteId);
  return json(created, 201, cors);
}

export async function handleUpdateNote(
  db: D1Database,
  storage: R2Bucket | undefined,
  userId: number,
  noteId: number,
  body: Record<string, unknown>,
  cors: Record<string, string>,
  unlimited = false
): Promise<Response> {
  const existing = await db
    .prepare(`SELECT * FROM "Note" WHERE "id" = ? AND "userId" = ?`)
    .bind(noteId, userId)
    .first<NoteRow>();
  if (!existing) {
    return json({ error: "Note not found" }, 404, cors);
  }

  // The editor says which version it started from. If the note has changed since,
  // send that newer version back so the app can combine the two.
  if (
    typeof body.baseUpdatedAt === "string" &&
    body.baseUpdatedAt !== existing.updatedAt
  ) {
    return json(
      {
        error: "Changed on another device",
        current: await getHydratedNoteById(db, storage, userId, noteId),
      },
      409,
      cors
    );
  }

  if (body.folderId !== undefined && body.folderId !== null) {
    const folder = await db
      .prepare(`SELECT "id" FROM "Folder" WHERE "id" = ? AND "userId" = ?`)
      .bind(Number(body.folderId), userId)
      .first();
    if (!folder) {
      return json({ error: "Folder not found" }, 404, cors);
    }
  }

  const sets: string[] = [];
  const binds: unknown[] = [];

  const nextTitle =
    typeof body.title === "string"
      ? body.title.trim().slice(0, 200) || "Untitled Note"
      : existing.title;
  const contentProvided =
    typeof body.content === "string" && !isChunkedPlaceholder(body.content);
  const nextContent = contentProvided ? (body.content as string) : existing.content;
  const shouldCheckAutoVersion = typeof body.title === "string" || contentProvided;
  const isLocking = contentProvided && nextContent.startsWith(ENCRYPTED_PREFIX);
  const skipReadableVersion =
    isLocking && !existing.content.startsWith(ENCRYPTED_PREFIX);
  // Both devices changed the same lines: the other device's text must survive.
  const keepOverwritten =
    body.keepOverwritten === true && shouldCheckAutoVersion && !skipReadableVersion;

  if (keepOverwritten && !isVersionableContent(existing.content)) {
    // Too big for version history, so it becomes a note of its own.
    const copy = await handleCreateNote(
      db,
      storage,
      userId,
      {
        title: `${existing.title.slice(0, 170)} (from another device)`,
        content: await reassembleNoteContent(db, storage, noteId, existing.content),
        noteDate: existing.noteDate,
        folderId: existing.folderId,
        icon: existing.icon,
        coverColor: existing.coverColor,
      },
      cors,
      unlimited
    );
    if (!copy.ok) return copy;
  }

  if (typeof body.title === "string") {
    sets.push(`"title" = ?`);
    binds.push(nextTitle);
  }
  if (contentProvided) {
    const existingR2Key = extractR2Key(existing.content, noteId);
    let existingBytes = new TextEncoder().encode(existing.content).byteLength;
    let existingR2Bytes = 0;

    if (existingR2Key) {
      const r2Row = await db
        .prepare(`SELECT "sizeBytes" FROM "R2Object" WHERE "key" = ?`)
        .bind(existingR2Key)
        .first<{ sizeBytes: number | null }>();
      existingR2Bytes = Number(r2Row?.sizeBytes ?? 0);
      existingBytes = existingR2Bytes;
    } else if (isChunkedPlaceholder(existing.content)) {
      const chunkRow = await db
        .prepare(
          `SELECT COALESCE(SUM(LENGTH("content")), 0) AS "bytes" FROM "NoteChunk" WHERE "noteId" = ?`
        )
        .bind(noteId)
        .first<{ bytes: number | null }>();
      existingBytes = Number(chunkRow?.bytes ?? 0);
    }

    const incomingBytes = new TextEncoder().encode(nextContent).byteLength;
    if (!unlimited && incomingBytes > MAX_FREE_FILE_SIZE_BYTES) {
      return json(
        {
          error: "Note content exceeds 2 MB free single-item limit.",
        },
        413,
        cors
      );
    }
    const delta = Math.max(0, incomingBytes - existingBytes);
    if (!unlimited && delta > 0) {
      const usage = await getUserUsage(db, userId, false);
      if (usage.usedBytes + delta > MAX_USER_STORAGE_BYTES) {
        return json(
          {
            error:
              "Storage quota exceeded (15 MB free limit). Delete large files or empty Trash to free space.",
          },
          413,
          cors
        );
      }
    }

    if (storage && nextContent.length > R2_NOTE_THRESHOLD) {
      const r2Delta = Math.max(0, incomingBytes - existingR2Bytes);
      if (r2Delta > 0) {
        const globalBytes = await getGlobalR2Bytes(db);
        if (globalBytes + r2Delta > GLOBAL_R2_CAP_BYTES) {
          return json(
            {
              error:
                "Global cloud storage safety cap (9 GB free-tier limit) reached. Delete old files to free space.",
            },
            507,
            cors
          );
        }
      }
    }

    const storedContent = await saveNoteContent(
      db,
      storage,
      userId,
      noteId,
      nextContent
    );
    sets.push(`"content" = ?`);
    binds.push(storedContent);
  }
  if (body.noteDate !== undefined) {
    sets.push(`"noteDate" = ?`);
    binds.push(new Date(String(body.noteDate)).toISOString());
  }
  if (body.folderId !== undefined) {
    sets.push(`"folderId" = ?`);
    binds.push(body.folderId === null ? null : Number(body.folderId));
  }
  if (body.icon !== undefined) {
    sets.push(`"icon" = ?`);
    binds.push(body.icon === null ? null : String(body.icon).slice(0, 16));
  }
  if (body.coverColor !== undefined) {
    sets.push(`"coverColor" = ?`);
    binds.push(
      body.coverColor === null ? null : String(body.coverColor).slice(0, 32)
    );
  }
  if (body.isPinned !== undefined) {
    sets.push(`"isPinned" = ?`);
    binds.push(body.isPinned ? 1 : 0);
  }
  if (body.isFavorite !== undefined) {
    sets.push(`"isFavorite" = ?`);
    binds.push(body.isFavorite ? 1 : 0);
  }

  // Always later than the version it replaces, so a version is never reused.
  const now = new Date(
    Math.max(Date.now(), (Date.parse(existing.updatedAt) || 0) + 1)
  ).toISOString();

  if (keepOverwritten && isVersionableContent(existing.content)) {
    await insertNoteVersion(
      db,
      userId,
      noteId,
      existing.title,
      existing.content,
      "From another device",
      now
    );
  } else if (shouldCheckAutoVersion && !skipReadableVersion) {
    await maybeRecordAutoVersion(db, existing, nextTitle, nextContent, now);
  }

  if (body.isArchived !== undefined) {
    const archived = Boolean(body.isArchived);
    sets.push(`"isArchived" = ?`);
    binds.push(archived ? 1 : 0);
    if (archived && body.isPinned === undefined) {
      sets.push(`"isPinned" = 0`);
    }
  }

  if (body.isTrashed !== undefined) {
    const trashed = Boolean(body.isTrashed);
    sets.push(`"isTrashed" = ?`, `"trashedAt" = ?`);
    binds.push(trashed ? 1 : 0, trashed ? now : null);
    if (trashed && body.isPinned === undefined) {
      sets.push(`"isPinned" = 0`);
    }
  }

  sets.push(`"updatedAt" = ?`);
  binds.push(now, noteId, userId);

  await db
    .prepare(`UPDATE "Note" SET ${sets.join(", ")} WHERE "id" = ? AND "userId" = ?`)
    .bind(...binds)
    .run();

  if (isLocking) {
    // A locked note must not leave readable copies behind in its history.
    await db
      .prepare(
        `DELETE FROM "NoteVersion" WHERE "noteId" = ? AND instr("content", ?) <> 1`
      )
      .bind(noteId, ENCRYPTED_PREFIX)
      .run();
  }

  if (Array.isArray(body.tagIds)) {
    const rawIds = body.tagIds.map(Number).filter((n) => Number.isInteger(n));
    await db.prepare(`DELETE FROM "NoteTag" WHERE "noteId" = ?`).bind(noteId).run();
    if (rawIds.length > 0) {
      const validTags = await db
        .prepare(
          `SELECT "id" FROM "Tag" WHERE "userId" = ? AND "id" IN (SELECT "value" FROM json_each(?))`
        )
        .bind(userId, JSON.stringify(rawIds))
        .all<{ id: number }>();
      const stmts = validTags.results.map((t) =>
        db
          .prepare(`INSERT OR IGNORE INTO "NoteTag" ("noteId", "tagId") VALUES (?, ?)`)
          .bind(noteId, t.id)
      );
      if (stmts.length > 0) await db.batch(stmts);
    }
  }

  if (Array.isArray(body.checklistItems)) {
    await db
      .prepare(`DELETE FROM "ChecklistItem" WHERE "noteId" = ?`)
      .bind(noteId)
      .run();
    const stmts: D1PreparedStatement[] = [];
    body.checklistItems.forEach((raw, idx) => {
      const item = raw as { text?: unknown; completed?: unknown };
      const text = typeof item.text === "string" ? item.text.trim().slice(0, 500) : "";
      if (!text) return;
      stmts.push(
        db
          .prepare(
            `INSERT INTO "ChecklistItem" ("noteId", "text", "completed", "position", "createdAt", "updatedAt")
             VALUES (?, ?, ?, ?, ?, ?)`
          )
          .bind(noteId, text, item.completed ? 1 : 0, idx, now, now)
      );
    });
    if (stmts.length > 0) await db.batch(stmts);
  }

  const updated = await getHydratedNoteById(db, storage, userId, noteId);
  return json(updated, 200, cors);
}

export async function handleDuplicateNote(
  db: D1Database,
  storage: R2Bucket | undefined,
  userId: number,
  noteId: number,
  cors: Record<string, string>,
  unlimited = false
): Promise<Response> {
  const source = await getHydratedNoteById(db, storage, userId, noteId);
  if (!source) {
    return json({ error: "Note not found" }, 404, cors);
  }

  return handleCreateNote(
    db,
    storage,
    userId,
    {
      title: `${source.title} (Copy)`,
      content: source.content,
      noteDate: source.noteDate,
      folderId: source.folderId,
      icon: source.icon,
      coverColor: source.coverColor,
      isPinned: false,
      isFavorite: source.isFavorite,
      tagIds: source.tags.map((t) => t.tagId),
      checklistItems: source.checklistItems.map((c) => ({
        text: c.text,
        completed: c.completed,
      })),
    },
    cors,
    unlimited
  );
}

export async function handleTrashNote(
  db: D1Database,
  storage: R2Bucket | undefined,
  userId: number,
  noteId: number,
  cors: Record<string, string>
): Promise<Response> {
  return handleUpdateNote(
    db,
    storage,
    userId,
    noteId,
    { isTrashed: true, isPinned: false },
    cors
  );
}

export async function handleRestoreNote(
  db: D1Database,
  storage: R2Bucket | undefined,
  userId: number,
  noteId: number,
  cors: Record<string, string>
): Promise<Response> {
  return handleUpdateNote(db, storage, userId, noteId, { isTrashed: false }, cors);
}

export async function handleEmptyTrash(
  db: D1Database,
  storage: R2Bucket | undefined,
  userId: number,
  cors: Record<string, string>
): Promise<Response> {
  const r2Rows = storage
    ? await db
        .prepare(
          `SELECT r."key" FROM "R2Object" r
           INNER JOIN "Note" n ON n."id" = r."noteId"
           WHERE n."userId" = ? AND n."isTrashed" = 1`
        )
        .bind(userId)
        .all<{ key: string }>()
    : { results: [] as Array<{ key: string }> };

  const res = await db
    .prepare(`DELETE FROM "Note" WHERE "userId" = ? AND "isTrashed" = 1`)
    .bind(userId)
    .run();

  if (r2Rows.results.length > 0) {
    await deleteR2Keys(
      storage,
      r2Rows.results.map((r) => r.key)
    );
  }
  return json({ deletedCount: Number(res.meta.changes ?? 0) }, 200, cors);
}

export async function handleDeleteNote(
  db: D1Database,
  storage: R2Bucket | undefined,
  userId: number,
  noteId: number,
  cors: Record<string, string>
): Promise<Response> {
  const r2Rows = storage
    ? await db
        .prepare(`SELECT "key" FROM "R2Object" WHERE "noteId" = ? AND "userId" = ?`)
        .bind(noteId, userId)
        .all<{ key: string }>()
    : { results: [] as Array<{ key: string }> };

  const res = await db
    .prepare(`DELETE FROM "Note" WHERE "id" = ? AND "userId" = ?`)
    .bind(noteId, userId)
    .run();
  if (!res.meta.changes) {
    return json({ error: "Note not found" }, 404, cors);
  }
  if (r2Rows.results.length > 0) {
    await deleteR2Keys(
      storage,
      r2Rows.results.map((r) => r.key)
    );
  }
  return json(null, 204, cors);
}

// ── Note Version History ("Time Machine") ─────────────────────────────────

export interface NoteVersionRow {
  id: number;
  noteId: number;
  userId: number;
  title: string;
  content: string;
  label: string | null;
  wordCount: number;
  charCount: number;
  createdAt: string;
}

function isVersionableContent(content: string): boolean {
  if (content.startsWith(HTML_MARKER)) return false;
  if (isChunkedPlaceholder(content)) return false;
  if (content.length > MAX_VERSIONABLE_BYTES) return false;
  return true;
}

function countVersionStats(content: string): {
  wordCount: number;
  charCount: number;
} {
  if (content.startsWith(ENCRYPTED_PREFIX)) {
    return { wordCount: 0, charCount: 0 };
  }
  const trimmed = content.trim();
  return {
    wordCount: trimmed ? trimmed.split(/\s+/).length : 0,
    charCount: content.length,
  };
}

async function pruneNoteVersions(
  db: D1Database,
  noteId: number
): Promise<void> {
  await db
    .prepare(
      `DELETE FROM "NoteVersion"
       WHERE "noteId" = ?
         AND "id" NOT IN (
           SELECT "id" FROM "NoteVersion"
           WHERE "noteId" = ?
           ORDER BY "id" DESC
           LIMIT ?
         )`
    )
    .bind(noteId, noteId, MAX_VERSIONS_PER_NOTE)
    .run();
}

async function insertNoteVersion(
  db: D1Database,
  userId: number,
  noteId: number,
  title: string,
  content: string,
  label: string | null,
  createdAt: string
): Promise<NoteVersionRow> {
  const { wordCount, charCount } = countVersionStats(content);
  const res = await db
    .prepare(
      `INSERT INTO "NoteVersion" ("noteId", "userId", "title", "content", "label", "wordCount", "charCount", "createdAt")
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(noteId, userId, title, content, label, wordCount, charCount, createdAt)
    .run();
  const id = Number(res.meta.last_row_id);
  await pruneNoteVersions(db, noteId);
  return {
    id,
    noteId,
    userId,
    title,
    content,
    label,
    wordCount,
    charCount,
    createdAt,
  };
}

async function maybeRecordAutoVersion(
  db: D1Database,
  existing: NoteRow,
  nextTitle: string,
  nextContent: string,
  nowIso: string
): Promise<void> {
  try {
    if (nextTitle === existing.title && nextContent === existing.content) {
      return;
    }
    const existingTitleTrim = existing.title.trim();
    if (
      !existing.content.trim() &&
      (!existingTitleTrim || existingTitleTrim === "Untitled Note")
    ) {
      return;
    }
    if (!isVersionableContent(existing.content)) {
      return;
    }

    const latest = await db
      .prepare(
        `SELECT "id", "title", "content", "createdAt"
         FROM "NoteVersion"
         WHERE "noteId" = ?
         ORDER BY "id" DESC
         LIMIT 1`
      )
      .bind(existing.id)
      .first<{ id: number; title: string; content: string; createdAt: string }>();

    if (
      latest &&
      latest.title === existing.title &&
      latest.content === existing.content
    ) {
      return;
    }

    let shouldRecord = !latest;
    if (latest) {
      const ageMs = Date.parse(nowIso) - Date.parse(latest.createdAt);
      const lenDelta = Math.abs(existing.content.length - nextContent.length);
      const droppedRatio =
        existing.content.length > 0
          ? Math.max(0, existing.content.length - nextContent.length) /
            existing.content.length
          : 0;
      shouldRecord =
        Number.isNaN(ageMs) ||
        ageMs >= AUTO_VERSION_INTERVAL_MS ||
        lenDelta >= 250 ||
        (existing.content.length >= 120 && droppedRatio >= 0.3);
    }

    if (!shouldRecord) return;

    await insertNoteVersion(
      db,
      existing.userId,
      existing.id,
      existing.title,
      existing.content,
      null,
      nowIso
    );
  } catch (err) {
    console.error(
      JSON.stringify({
        level: "error",
        action: "auto_note_version",
        noteId: existing.id,
        error: err instanceof Error ? err.message : String(err),
      })
    );
  }
}

export async function handleListNoteVersions(
  db: D1Database,
  userId: number,
  noteId: number,
  cors: Record<string, string>
): Promise<Response> {
  const note = await db
    .prepare(`SELECT "id", "content" FROM "Note" WHERE "id" = ? AND "userId" = ?`)
    .bind(noteId, userId)
    .first<{ id: number; content: string }>();
  if (!note) {
    return json({ error: "Note not found" }, 404, cors);
  }

  const res = await db
    .prepare(
      `SELECT "id", "noteId", "userId", "title", "content", "label", "wordCount", "charCount", "createdAt"
       FROM "NoteVersion"
       WHERE "noteId" = ? AND "userId" = ?
       ORDER BY "id" DESC
       LIMIT ?`
    )
    .bind(noteId, userId, MAX_VERSIONS_PER_NOTE)
    .all<NoteVersionRow>();

  return json(
    {
      versions: res.results,
      maxVersions: MAX_VERSIONS_PER_NOTE,
      versionable: isVersionableContent(note.content),
    },
    200,
    cors
  );
}

export async function handleCreateNoteVersion(
  db: D1Database,
  userId: number,
  noteId: number,
  body: Record<string, unknown>,
  cors: Record<string, string>
): Promise<Response> {
  const note = await db
    .prepare(
      `SELECT "id", "userId", "title", "content" FROM "Note" WHERE "id" = ? AND "userId" = ?`
    )
    .bind(noteId, userId)
    .first<NoteRow>();
  if (!note) {
    return json({ error: "Note not found" }, 404, cors);
  }
  if (!isVersionableContent(note.content)) {
    return json(
      {
        error:
          "Version history is only available for standard notes under 100 KB.",
      },
      400,
      cors
    );
  }

  const label =
    typeof body.label === "string"
      ? body.label.trim().slice(0, 60) || "Manual snapshot"
      : "Manual snapshot";
  const now = new Date().toISOString();

  const created = await insertNoteVersion(
    db,
    userId,
    noteId,
    note.title,
    note.content,
    label,
    now
  );
  return json(created, 201, cors);
}

export async function handleRestoreNoteVersion(
  db: D1Database,
  storage: R2Bucket | undefined,
  userId: number,
  noteId: number,
  versionId: number,
  cors: Record<string, string>
): Promise<Response> {
  const existing = await db
    .prepare(`SELECT * FROM "Note" WHERE "id" = ? AND "userId" = ?`)
    .bind(noteId, userId)
    .first<NoteRow>();
  if (!existing) {
    return json({ error: "Note not found" }, 404, cors);
  }

  const version = await db
    .prepare(
      `SELECT "id", "noteId", "userId", "title", "content", "label", "wordCount", "charCount", "createdAt"
       FROM "NoteVersion"
       WHERE "id" = ? AND "noteId" = ? AND "userId" = ?`
    )
    .bind(versionId, noteId, userId)
    .first<NoteVersionRow>();
  if (!version) {
    return json({ error: "Version not found" }, 404, cors);
  }

  const now = new Date().toISOString();
  let safetyVersionId: number | null = null;
  if (
    isVersionableContent(existing.content) &&
    (existing.title !== version.title || existing.content !== version.content)
  ) {
    const safety = await insertNoteVersion(
      db,
      userId,
      noteId,
      existing.title,
      existing.content,
      "Before restore",
      now
    );
    safetyVersionId = safety.id;
  }

  const storedContent = await saveNoteContent(
    db,
    storage,
    userId,
    noteId,
    version.content
  );

  await db
    .prepare(
      `UPDATE "Note" SET "title" = ?, "content" = ?, "updatedAt" = ? WHERE "id" = ? AND "userId" = ?`
    )
    .bind(version.title, storedContent, now, noteId, userId)
    .run();

  const updated = await getHydratedNoteById(db, storage, userId, noteId);
  return json({ note: updated, safetyVersionId }, 200, cors);
}

export async function handleDeleteNoteVersion(
  db: D1Database,
  userId: number,
  noteId: number,
  versionId: number,
  cors: Record<string, string>
): Promise<Response> {
  const res = await db
    .prepare(
      `DELETE FROM "NoteVersion" WHERE "id" = ? AND "noteId" = ? AND "userId" = ?`
    )
    .bind(versionId, noteId, userId)
    .run();
  if (!res.meta.changes) {
    return json({ error: "Version not found" }, 404, cors);
  }
  return json(null, 204, cors);
}
