import type { CreateNotePayload, UpdateNotePayload } from '../api/notes';
import type { Note } from '../types';

const DB_NAME = 'daily-notes-offline-v1';
const DB_VERSION = 1;
const KV_STORE = 'kv';
const QUEUE_STORE = 'queue';

export type OfflineQueueItem =
  | {
      id: string;
      kind: 'create_note';
      tempId: number;
      payload: CreateNotePayload;
      createdAt: number;
    }
  | {
      id: string;
      kind: 'update_note';
      noteId: number;
      payload: UpdateNotePayload;
      createdAt: number;
    }
  | {
      id: string;
      kind: 'workspace_module';
      moduleKey: string;
      data: unknown;
      createdAt: number;
    };

type QueueListener = (count: number) => void;
const queueListeners = new Set<QueueListener>();

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(KV_STORE)) {
          db.createObjectStore(KV_STORE);
        }
        if (!db.objectStoreNames.contains(QUEUE_STORE)) {
          db.createObjectStore(QUEUE_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function makeQueueId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

async function emitQueueCount(): Promise<void> {
  const count = await getOfflineQueueCount();
  for (const listener of queueListeners) {
    listener(count);
  }
}

export function onOfflineQueueChange(listener: QueueListener): () => void {
  queueListeners.add(listener);
  void getOfflineQueueCount().then((c) => listener(c));
  return () => {
    queueListeners.delete(listener);
  };
}

export function isNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return true;
  }
  if (!err || typeof err !== 'object') return false;
  const e = err as {
    response?: unknown;
    code?: string;
    message?: string;
    name?: string;
  };
  if (e.response !== undefined) return false;
  if (
    e.code === 'ERR_NETWORK' ||
    e.code === 'ECONNABORTED' ||
    e.message === 'Network Error' ||
    e.message === 'Failed to fetch' ||
    e.name === 'TypeError'
  ) {
    return true;
  }
  return false;
}

export async function offlineCacheGet<T>(key: string): Promise<T | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(KV_STORE, 'readonly');
      const req = tx.objectStore(KV_STORE).get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function offlineCacheSet<T>(key: string, value: T): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(KV_STORE, 'readwrite');
      tx.objectStore(KV_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function withOfflineCache<T>(
  key: string,
  fetcher: () => Promise<T>
): Promise<T> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const cached = await offlineCacheGet<T>(key);
    if (cached !== null) return cached;
  }
  try {
    const live = await fetcher();
    void offlineCacheSet(key, live);
    return live;
  } catch (err) {
    if (isNetworkError(err)) {
      const cached = await offlineCacheGet<T>(key);
      if (cached !== null) return cached;
    }
    throw err;
  }
}

async function readAllQueueItems(db: IDBDatabase): Promise<OfflineQueueItem[]> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(QUEUE_STORE, 'readonly');
      const req = tx.objectStore(QUEUE_STORE).getAll();
      req.onsuccess = () => {
        const list = ((req.result as OfflineQueueItem[]) || []).sort(
          (a, b) => a.createdAt - b.createdAt
        );
        resolve(list);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

async function putQueueItem(db: IDBDatabase, item: OfflineQueueItem): Promise<void> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(QUEUE_STORE, 'readwrite');
      tx.objectStore(QUEUE_STORE).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function deleteQueueItem(db: IDBDatabase, id: string): Promise<void> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(QUEUE_STORE, 'readwrite');
      tx.objectStore(QUEUE_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getOfflineQueueCount(): Promise<number> {
  const db = await openDb();
  if (!db) return 0;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(QUEUE_STORE, 'readonly');
      const req = tx.objectStore(QUEUE_STORE).count();
      req.onsuccess = () => resolve(req.result || 0);
      req.onerror = () => resolve(0);
    } catch {
      resolve(0);
    }
  });
}

export async function enqueueOfflineCreateNote(
  tempId: number,
  payload: CreateNotePayload
): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await putQueueItem(db, {
    id: makeQueueId('create'),
    kind: 'create_note',
    tempId,
    payload,
    createdAt: Date.now(),
  });
  await emitQueueCount();
}

export async function enqueueOfflineUpdateNote(
  noteId: number,
  payload: UpdateNotePayload
): Promise<void> {
  const db = await openDb();
  if (!db) return;

  const items = await readAllQueueItems(db);

  // If this note was created offline and hasn't synced yet, merge updates directly into the create payload
  const existingCreate = items.find(
    (item): item is Extract<OfflineQueueItem, { kind: 'create_note' }> =>
      item.kind === 'create_note' && item.tempId === noteId
  );
  if (existingCreate) {
    await putQueueItem(db, {
      ...existingCreate,
      payload: {
        ...existingCreate.payload,
        ...(payload.title !== undefined ? { title: payload.title } : {}),
        ...(payload.content !== undefined ? { content: payload.content } : {}),
        ...(payload.noteDate !== undefined ? { noteDate: payload.noteDate } : {}),
        ...(payload.folderId !== undefined ? { folderId: payload.folderId } : {}),
        ...(payload.icon !== undefined ? { icon: payload.icon } : {}),
        ...(payload.coverColor !== undefined
          ? { coverColor: payload.coverColor }
          : {}),
        ...(payload.isPinned !== undefined ? { isPinned: payload.isPinned } : {}),
        ...(payload.isFavorite !== undefined
          ? { isFavorite: payload.isFavorite }
          : {}),
        ...(payload.tagIds !== undefined ? { tagIds: payload.tagIds } : {}),
        ...(payload.checklistItems !== undefined
          ? { checklistItems: payload.checklistItems }
          : {}),
      },
    });
    await emitQueueCount();
    return;
  }

  // Otherwise coalesce with any existing queued update for this noteId
  const existingUpdate = items.find(
    (item): item is Extract<OfflineQueueItem, { kind: 'update_note' }> =>
      item.kind === 'update_note' && item.noteId === noteId
  );
  if (existingUpdate) {
    await putQueueItem(db, {
      ...existingUpdate,
      payload: { ...existingUpdate.payload, ...payload },
      createdAt: Date.now(),
    });
  } else {
    await putQueueItem(db, {
      id: makeQueueId('update'),
      kind: 'update_note',
      noteId,
      payload,
      createdAt: Date.now(),
    });
  }
  await emitQueueCount();
}

export async function enqueueOfflineWorkspaceModule(
  moduleKey: string,
  data: unknown
): Promise<void> {
  const db = await openDb();
  if (!db) return;

  const items = await readAllQueueItems(db);
  const existing = items.find(
    (item): item is Extract<OfflineQueueItem, { kind: 'workspace_module' }> =>
      item.kind === 'workspace_module' && item.moduleKey === moduleKey
  );
  await putQueueItem(db, {
    id: existing ? existing.id : makeQueueId('ws'),
    kind: 'workspace_module',
    moduleKey,
    data,
    createdAt: Date.now(),
  });
  await emitQueueCount();
}

let isFlushing = false;

export interface FlushHandlers {
  createNote: (payload: CreateNotePayload) => Promise<Note>;
  updateNote: (id: number, payload: UpdateNotePayload) => Promise<Note>;
  saveWorkspaceModule: (key: string, data: unknown) => Promise<unknown>;
}

export async function flushOfflineQueue(handlers: FlushHandlers): Promise<{
  syncedCount: number;
  failedCount: number;
  createdIdMap: Map<number, number>;
}> {
  const createdIdMap = new Map<number, number>();
  if (isFlushing || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { syncedCount: 0, failedCount: 0, createdIdMap };
  }

  const db = await openDb();
  if (!db) return { syncedCount: 0, failedCount: 0, createdIdMap };

  isFlushing = true;
  let syncedCount = 0;
  let failedCount = 0;

  try {
    const items = await readAllQueueItems(db);
    for (const item of items) {
      try {
        if (item.kind === 'create_note') {
          const created = await handlers.createNote(item.payload);
          createdIdMap.set(item.tempId, created.id);
        } else if (item.kind === 'update_note') {
          const targetId = createdIdMap.get(item.noteId) ?? item.noteId;
          if (targetId < 0) {
            failedCount++;
            continue;
          }
          await handlers.updateNote(targetId, item.payload);
        } else if (item.kind === 'workspace_module') {
          await handlers.saveWorkspaceModule(item.moduleKey, item.data);
        }
        await deleteQueueItem(db, item.id);
        syncedCount++;
      } catch (err) {
        if (isNetworkError(err)) {
          failedCount++;
          break;
        }
        // Drop permanent 4xx errors so the queue does not stall forever
        const httpStatus = (err as { response?: { status?: number } })?.response
          ?.status;
        if (httpStatus && httpStatus >= 400 && httpStatus < 500) {
          await deleteQueueItem(db, item.id);
        } else {
          failedCount++;
        }
      }
    }
  } finally {
    isFlushing = false;
    await emitQueueCount();
  }

  return { syncedCount, failedCount, createdIdMap };
}

export async function clearAllOfflineData(): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction([KV_STORE, QUEUE_STORE], 'readwrite');
      tx.objectStore(KV_STORE).clear();
      tx.objectStore(QUEUE_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  await emitQueueCount();
}
