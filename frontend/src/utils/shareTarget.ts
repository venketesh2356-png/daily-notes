export interface SharedFileItem {
  name: string;
  type: string;
  size: number;
  file: File;
}

export interface PendingSharePayload {
  title: string;
  text: string;
  url: string;
  files: SharedFileItem[];
  receivedAt: number;
}

export const SHARE_DB_NAME = 'daily-notes-share-inbox';
export const SHARE_STORE = 'pending';
export const SHARE_KEY = 'latest';
export const SESSION_SHARE_KEY = 'daily-notes-pending-share';

interface RawIdbShareRecord {
  title?: unknown;
  text?: unknown;
  url?: unknown;
  files?: Array<{
    name?: unknown;
    type?: unknown;
    size?: unknown;
    blob?: Blob;
  }>;
  receivedAt?: unknown;
}

function extractFirstUrl(text: string): string | null {
  const match = /https?:\/\/[^\s<>()]+/i.exec(text);
  if (!match) return null;
  return match[0].replace(/[.,;:!?)]+$/, '');
}

function safeHostname(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function normalizeSharePayload(raw: {
  title?: string;
  text?: string;
  url?: string;
  files?: SharedFileItem[];
  receivedAt?: number;
}): PendingSharePayload {
  let title = (raw.title || '').trim();
  let text = (raw.text || '').trim();
  let url = (raw.url || '').trim();
  const files = raw.files || [];

  // Android apps (WhatsApp, X, Reddit, etc.) often place URLs inside `text`
  if (!url && text) {
    const found = extractFirstUrl(text);
    if (found) {
      url = found;
    }
  }

  // Strip redundant bare URL text when it matches `url`
  if (url && text === url) {
    text = '';
  }

  if (!title) {
    if (files.length > 0 && files[0].name) {
      title = files[0].name.replace(/\.[^.]+$/, '').trim();
    } else if (url) {
      const host = safeHostname(url);
      title = host ? `Clip from ${host}` : 'Saved Link';
    } else if (text) {
      title = text.split(/\r?\n/)[0].slice(0, 60).trim();
    }
  }

  return {
    title: title || 'Shared Clip',
    text,
    url,
    files,
    receivedAt: raw.receivedAt ?? Date.now(),
  };
}

function openShareDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(SHARE_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SHARE_STORE)) {
        db.createObjectStore(SHARE_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function stashUrlShareFromLocation(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  const isShareQuery = params.get('share') === '1';
  if (!isShareQuery) return false;

  const title = params.get('title') || '';
  const text = params.get('text') || '';
  const url = params.get('url') || '';

  if (title.trim() || text.trim() || url.trim()) {
    const normalized = normalizeSharePayload({
      title,
      text,
      url,
      files: [],
      receivedAt: Date.now(),
    });
    try {
      sessionStorage.setItem(
        SESSION_SHARE_KEY,
        JSON.stringify({
          title: normalized.title,
          text: normalized.text,
          url: normalized.url,
          receivedAt: normalized.receivedAt,
        })
      );
    } catch {
      // ignore sessionStorage quota errors
    }
  }

  params.delete('share');
  params.delete('title');
  params.delete('text');
  params.delete('url');
  const nextSearch = params.toString();
  const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
  window.history.replaceState({}, '', nextUrl);
  return true;
}

export async function readAndClearIdbShare(): Promise<PendingSharePayload | null> {
  if (typeof indexedDB === 'undefined') return null;
  let db: IDBDatabase | null = null;
  try {
    db = await openShareDb();
    const record = await new Promise<RawIdbShareRecord | undefined>(
      (resolve, reject) => {
        const tx = db!.transaction(SHARE_STORE, 'readwrite');
        const store = tx.objectStore(SHARE_STORE);
        const getReq = store.get(SHARE_KEY);
        getReq.onsuccess = () => {
          const val = getReq.result as RawIdbShareRecord | undefined;
          if (val !== undefined) {
            store.delete(SHARE_KEY);
          }
          resolve(val);
        };
        getReq.onerror = () => reject(getReq.error);
      }
    );
    if (!record) return null;

    const files: SharedFileItem[] = [];
    if (Array.isArray(record.files)) {
      for (const item of record.files) {
        if (!item?.blob) continue;
        const name = typeof item.name === 'string' && item.name ? item.name : 'shared-file';
        const type =
          typeof item.type === 'string' && item.type
            ? item.type
            : item.blob.type || 'application/octet-stream';
        const file = new File([item.blob], name, { type });
        files.push({ name, type, size: file.size, file });
      }
    }

    const title = typeof record.title === 'string' ? record.title : '';
    const text = typeof record.text === 'string' ? record.text : '';
    const url = typeof record.url === 'string' ? record.url : '';
    if (!title.trim() && !text.trim() && !url.trim() && files.length === 0) {
      return null;
    }

    return normalizeSharePayload({
      title,
      text,
      url,
      files,
      receivedAt:
        typeof record.receivedAt === 'number' ? record.receivedAt : Date.now(),
    });
  } catch {
    return null;
  } finally {
    db?.close();
  }
}

export async function loadPendingShare(): Promise<PendingSharePayload | null> {
  if (typeof window === 'undefined') return null;

  // Clean `?share_inbox=1` redirect flag from URL if present
  const params = new URLSearchParams(window.location.search);
  if (params.has('share_inbox')) {
    params.delete('share_inbox');
    const nextSearch = params.toString();
    const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
    window.history.replaceState({}, '', nextUrl);
  }

  // First check sessionStorage (from ?share=1 bookmarklet / iOS shortcut)
  try {
    const rawSession = sessionStorage.getItem(SESSION_SHARE_KEY);
    if (rawSession) {
      const parsed = JSON.parse(rawSession) as {
        title?: string;
        text?: string;
        url?: string;
        receivedAt?: number;
      };
      return normalizeSharePayload({
        title: parsed.title,
        text: parsed.text,
        url: parsed.url,
        files: [],
        receivedAt: parsed.receivedAt,
      });
    }
  } catch {
    // ignore corrupt session payload
  }

  // Next check IndexedDB (from Android/Chrome PWA POST /share-target)
  return readAndClearIdbShare();
}

export async function clearPendingShare(): Promise<void> {
  try {
    sessionStorage.removeItem(SESSION_SHARE_KEY);
  } catch {
    // ignore
  }
  if (typeof indexedDB === 'undefined') return;
  let db: IDBDatabase | null = null;
  try {
    db = await openShareDb();
    await new Promise<void>((resolve) => {
      const tx = db!.transaction(SHARE_STORE, 'readwrite');
      tx.objectStore(SHARE_STORE).delete(SHARE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  } finally {
    db?.close();
  }
}

export function buildShareBookmarklet(origin: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `javascript:void(window.open('${cleanOrigin}/?share=1&title='+encodeURIComponent(document.title)+'&url='+encodeURIComponent(location.href)+'&text='+encodeURIComponent((window.getSelection&&window.getSelection().toString()||'').slice(0,1500)),'_blank','noopener'))`;
}

export function buildIosShortcutUrl(origin: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/?share=1&title=TITLE&url=URL&text=TEXT`;
}

export function createSampleSharePayload(): PendingSharePayload {
  return {
    title: 'Sample Shared Clip — Daily Notes Web Clipper',
    url: 'https://daily-notes-os.pages.dev',
    text: 'This is a preview of how links, quotes, screenshots, PDFs, or HTML files arrive inside Daily Notes OS when shared from your phone or browser bookmarklet.',
    files: [],
    receivedAt: Date.now(),
  };
}
