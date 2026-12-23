import { createWorkspaceBackup } from './workspaceBackup';

export const GOOGLE_DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const GDRIVE_CLIENT_ID_KEY = 'daily-notes-gdrive-client-id';
export const GDRIVE_META_KEY = 'daily-notes-gdrive-meta-v1';
export const GDRIVE_TOKEN_KEY = 'daily-notes-gdrive-token-v1';
export const MAX_GDRIVE_FILE_BYTES = 50 * 1024 * 1024;

export const GDRIVE_ROOT_FOLDER = 'Daily Notes OS';
export const GDRIVE_FILES_FOLDER = 'Files';
export const GDRIVE_BACKUPS_FOLDER = 'Backups';
export const GDRIVE_LATEST_BACKUP_NAME = 'daily-notes-sync-latest.json';

export interface GoogleDriveMeta {
  email: string;
  name: string;
  lastSyncedAt: string | null;
  quotaUsed: number;
  quotaLimit: number;
  rootFolderId?: string;
  filesFolderId?: string;
  backupsFolderId?: string;
}

export interface GoogleDriveFile {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  modifiedTime: string;
  webViewLink?: string;
  webContentLink?: string;
}

interface StoredToken {
  accessToken: string;
  expiresAt: number;
}

interface GisTokenResponse {
  access_token?: string;
  expires_in?: number | string;
  error?: string;
  error_description?: string;
}

interface GisTokenClient {
  requestAccessToken: (opts?: { prompt?: '' | 'consent' | 'select_account' }) => void;
}

interface GisGlobal {
  accounts?: {
    oauth2?: {
      initTokenClient: (config: {
        client_id: string;
        scope: string;
        callback: (response: GisTokenResponse) => void;
        error_callback?: (err: { type?: string; message?: string }) => void;
      }) => GisTokenClient;
      revoke?: (token: string, done?: () => void) => void;
    };
    id?: {
      initialize: (config: {
        client_id: string;
        callback: (response: { credential: string }) => void;
      }) => void;
      renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void;
    };
  };
}

export type WindowWithGis = Window & { google?: GisGlobal };

export class DriveAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DriveAuthError';
  }
}

export function getSavedGoogleClientId(): string {
  try {
    return (localStorage.getItem(GDRIVE_CLIENT_ID_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function saveGoogleClientId(id: string): void {
  try {
    const trimmed = id.trim();
    if (trimmed) localStorage.setItem(GDRIVE_CLIENT_ID_KEY, trimmed);
    else localStorage.removeItem(GDRIVE_CLIENT_ID_KEY);
  } catch {
    // ignore storage errors
  }
}

export function resolveGoogleClientId(serverClientId?: string | null): string {
  const server = (serverClientId || '').trim();
  if (server) return server;
  const envVal = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || '';
  if (envVal.trim()) return envVal.trim();
  return getSavedGoogleClientId();
}

export function loadDriveMeta(): GoogleDriveMeta | null {
  try {
    const raw = localStorage.getItem(GDRIVE_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GoogleDriveMeta>;
    if (!parsed || typeof parsed.email !== 'string') return null;
    return {
      email: parsed.email,
      name: typeof parsed.name === 'string' ? parsed.name : parsed.email,
      lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
      quotaUsed: Number(parsed.quotaUsed ?? 0),
      quotaLimit: Number(parsed.quotaLimit ?? 0),
      rootFolderId: typeof parsed.rootFolderId === 'string' ? parsed.rootFolderId : undefined,
      filesFolderId:
        typeof parsed.filesFolderId === 'string' ? parsed.filesFolderId : undefined,
      backupsFolderId:
        typeof parsed.backupsFolderId === 'string' ? parsed.backupsFolderId : undefined,
    };
  } catch {
    return null;
  }
}

export function saveDriveMeta(meta: GoogleDriveMeta | null): void {
  try {
    if (meta) localStorage.setItem(GDRIVE_META_KEY, JSON.stringify(meta));
    else localStorage.removeItem(GDRIVE_META_KEY);
  } catch {
    // ignore storage errors
  }
}

function saveDriveToken(accessToken: string, expiresInSec: number): void {
  try {
    const payload: StoredToken = {
      accessToken,
      expiresAt: Date.now() + Math.max(60, expiresInSec) * 1000,
    };
    sessionStorage.setItem(GDRIVE_TOKEN_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}

export function clearDriveToken(): void {
  try {
    sessionStorage.removeItem(GDRIVE_TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getValidDriveToken(): string | null {
  try {
    const raw = sessionStorage.getItem(GDRIVE_TOKEN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredToken>;
    if (
      typeof parsed.accessToken !== 'string' ||
      !parsed.accessToken ||
      typeof parsed.expiresAt !== 'number'
    ) {
      return null;
    }
    if (parsed.expiresAt <= Date.now() + 60_000) {
      clearDriveToken();
      return null;
    }
    return parsed.accessToken;
  } catch {
    return null;
  }
}

export function isDriveConnected(): boolean {
  return Boolean(getValidDriveToken() && loadDriveMeta());
}

export function loadGisScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Sign-In requires a browser environment'));
  }
  if ((window as WindowWithGis).google?.accounts?.oauth2) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-dn-gis="1"]'
    );
    if (existing) {
      if ((window as WindowWithGis).google?.accounts?.oauth2) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error('Failed to load Google Identity Services')),
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.dnGis = '1';
    script.addEventListener('load', () => resolve(), { once: true });
    script.addEventListener(
      'error',
      () => reject(new Error('Failed to load Google Identity Services')),
      { once: true }
    );
    document.head.appendChild(script);
  });
}

async function driveFetch(
  url: string,
  token: string,
  init?: RequestInit
): Promise<Response> {
  const headers = new Headers(init?.headers);
  headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    clearDriveToken();
    throw new DriveAuthError('Google Drive session expired. Please reconnect.');
  }
  return res;
}

async function fetchAboutMeta(token: string): Promise<{
  email: string;
  name: string;
  quotaUsed: number;
  quotaLimit: number;
}> {
  const res = await driveFetch(
    'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName),storageQuota(usage,limit)',
    token
  );
  if (!res.ok) {
    throw new Error('Failed to read Google Drive account details');
  }
  const data = (await res.json()) as {
    user?: { emailAddress?: string; displayName?: string };
    storageQuota?: { usage?: string; limit?: string };
  };
  return {
    email: data.user?.emailAddress || 'Connected Account',
    name: data.user?.displayName || data.user?.emailAddress || 'Google User',
    quotaUsed: Number(data.storageQuota?.usage ?? 0),
    quotaLimit: Number(data.storageQuota?.limit ?? 0),
  };
}

function escapeDriveQuery(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

async function findOrCreateFolder(
  token: string,
  name: string,
  parentId?: string
): Promise<string> {
  const parts = [
    `mimeType = 'application/vnd.google-apps.folder'`,
    `name = '${escapeDriveQuery(name)}'`,
    `trashed = false`,
  ];
  if (parentId) {
    parts.push(`'${escapeDriveQuery(parentId)}' in parents`);
  }
  const q = encodeURIComponent(parts.join(' and '));
  const searchRes = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&spaces=drive&pageSize=5&fields=files(id,name)`,
    token
  );
  if (!searchRes.ok) {
    throw new Error(`Failed to check folder "${name}" in Google Drive`);
  }
  const searchData = (await searchRes.json()) as {
    files?: Array<{ id?: string; name?: string }>;
  };
  const existingId = searchData.files?.[0]?.id;
  if (existingId) return existingId;

  const createRes = await driveFetch(
    'https://www.googleapis.com/drive/v3/files?fields=id',
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        mimeType: 'application/vnd.google-apps.folder',
        ...(parentId ? { parents: [parentId] } : {}),
      }),
    }
  );
  if (!createRes.ok) {
    throw new Error(`Failed to create folder "${name}" in Google Drive`);
  }
  const created = (await createRes.json()) as { id: string };
  return created.id;
}

export async function ensureDriveFolders(token: string): Promise<{
  rootFolderId: string;
  filesFolderId: string;
  backupsFolderId: string;
}> {
  const rootFolderId = await findOrCreateFolder(token, GDRIVE_ROOT_FOLDER);
  const [filesFolderId, backupsFolderId] = await Promise.all([
    findOrCreateFolder(token, GDRIVE_FILES_FOLDER, rootFolderId),
    findOrCreateFolder(token, GDRIVE_BACKUPS_FOLDER, rootFolderId),
  ]);
  const prev = loadDriveMeta();
  if (prev) {
    saveDriveMeta({ ...prev, rootFolderId, filesFolderId, backupsFolderId });
  }
  return { rootFolderId, filesFolderId, backupsFolderId };
}

export async function connectGoogleDrive(
  clientId: string,
  prompt: '' | 'consent' | 'select_account' = 'select_account'
): Promise<{ accessToken: string; meta: GoogleDriveMeta }> {
  const trimmedId = clientId.trim();
  if (!trimmedId) {
    throw new Error('Please configure a Google OAuth Client ID first.');
  }

  await loadGisScript();
  const oauth2 = (window as WindowWithGis).google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google OAuth client failed to initialize.');
  }

  const tokenResp = await new Promise<{ accessToken: string; expiresIn: number }>(
    (resolve, reject) => {
      const client = oauth2.initTokenClient({
        client_id: trimmedId,
        scope: GOOGLE_DRIVE_SCOPE,
        callback: (response) => {
          if (response.error) {
            reject(
              new Error(
                response.error_description || response.error || 'Google sign-in cancelled'
              )
            );
            return;
          }
          if (!response.access_token) {
            reject(new Error('No access token returned by Google'));
            return;
          }
          const expiresIn = Number(response.expires_in ?? 3600);
          resolve({
            accessToken: response.access_token,
            expiresIn: Number.isFinite(expiresIn) ? expiresIn : 3600,
          });
        },
        error_callback: (err) => {
          reject(new Error(err.message || err.type || 'Google popup closed'));
        },
      });
      client.requestAccessToken({ prompt });
    }
  );

  saveDriveToken(tokenResp.accessToken, tokenResp.expiresIn);

  const [about, folders] = await Promise.all([
    fetchAboutMeta(tokenResp.accessToken),
    ensureDriveFolders(tokenResp.accessToken),
  ]);

  const prev = loadDriveMeta();
  const meta: GoogleDriveMeta = {
    email: about.email,
    name: about.name,
    quotaUsed: about.quotaUsed,
    quotaLimit: about.quotaLimit,
    lastSyncedAt: prev?.email === about.email ? prev.lastSyncedAt : null,
    rootFolderId: folders.rootFolderId,
    filesFolderId: folders.filesFolderId,
    backupsFolderId: folders.backupsFolderId,
  };
  saveDriveMeta(meta);
  return { accessToken: tokenResp.accessToken, meta };
}

export function disconnectGoogleDrive(): void {
  const token = getValidDriveToken();
  const revoke = (window as WindowWithGis).google?.accounts?.oauth2?.revoke;
  if (token && revoke) {
    try {
      revoke(token);
    } catch {
      // ignore revoke errors
    }
  }
  clearDriveToken();
  saveDriveMeta(null);
}

function requireToken(explicit?: string): string {
  const token = explicit || getValidDriveToken();
  if (!token) {
    throw new DriveAuthError('Not connected to Google Drive. Please connect first.');
  }
  return token;
}

async function getFolderIdForKind(
  token: string,
  folderKind: 'files' | 'backups'
): Promise<string> {
  const meta = loadDriveMeta();
  const cached =
    folderKind === 'files' ? meta?.filesFolderId : meta?.backupsFolderId;
  if (cached) return cached;
  const folders = await ensureDriveFolders(token);
  return folderKind === 'files' ? folders.filesFolderId : folders.backupsFolderId;
}

export async function listDriveFiles(
  folderKind: 'files' | 'backups',
  explicitToken?: string
): Promise<GoogleDriveFile[]> {
  const token = requireToken(explicitToken);
  const folderId = await getFolderIdForKind(token, folderKind);
  const q = encodeURIComponent(
    `'${escapeDriveQuery(folderId)}' in parents and trashed = false and mimeType != 'application/vnd.google-apps.folder'`
  );
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime%20desc&pageSize=100&fields=files(id,name,mimeType,size,modifiedTime,webViewLink,webContentLink)`,
    token
  );
  if (!res.ok) {
    throw new Error('Failed to list Google Drive files');
  }
  const data = (await res.json()) as {
    files?: Array<{
      id: string;
      name: string;
      mimeType?: string;
      size?: string;
      modifiedTime?: string;
      webViewLink?: string;
      webContentLink?: string;
    }>;
  };
  return (data.files || []).map((f) => ({
    id: f.id,
    name: f.name,
    mimeType: f.mimeType || 'application/octet-stream',
    size: Number(f.size ?? 0),
    modifiedTime: f.modifiedTime || '',
    webViewLink: f.webViewLink,
    webContentLink: f.webContentLink,
  }));
}

export async function uploadBlobToDrive(
  blob: Blob,
  filename: string,
  mimeType: string,
  folderKind: 'files' | 'backups',
  existingFileId?: string
): Promise<GoogleDriveFile> {
  const token = requireToken();
  const folderId = existingFileId
    ? undefined
    : await getFolderIdForKind(token, folderKind);

  const boundary = `dn_drive_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
  const metadata: Record<string, unknown> = {
    name: filename,
    mimeType: mimeType || 'application/octet-stream',
    ...(folderId ? { parents: [folderId] } : {}),
  };

  const metaPart =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${mimeType || 'application/octet-stream'}\r\n\r\n`;
  const closePart = `\r\n--${boundary}--`;

  // Keep file bytes as a Blob chunk so binary PDFs, images, and ZIPs stay intact
  const multipartBody = new Blob([metaPart, blob, closePart], {
    type: `multipart/related; boundary=${boundary}`,
  });

  // Google allows 5 MB in one request. Backups with files in them get bigger.
  const large = folderKind === 'backups' && blob.size > 4 * 1024 * 1024;
  const uploadType = large ? 'resumable' : 'multipart';
  const url = existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingFileId)}?uploadType=${uploadType}&fields=id,name,mimeType,size,modifiedTime,webViewLink,webContentLink`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=${uploadType}&fields=id,name,mimeType,size,modifiedTime,webViewLink,webContentLink`;

  const sendLarge = async () => {
    const start = await driveFetch(url, token, {
      method: existingFileId ? 'PATCH' : 'POST',
      headers: {
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': mimeType || 'application/octet-stream',
      },
      body: JSON.stringify(metadata),
    });
    const uploadUrl = start.headers.get('Location');
    if (!start.ok || !uploadUrl) return start;
    return driveFetch(uploadUrl, token, { method: 'PUT', body: blob });
  };

  const res = large ? await sendLarge() : await driveFetch(url, token, {
    method: existingFileId ? 'PATCH' : 'POST',
    headers: {
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: multipartBody,
  });

  if (!res.ok) {
    let errMsg = `Google Drive upload failed (${res.status})`;
    try {
      const errJson = (await res.json()) as { error?: { message?: string } };
      if (errJson?.error?.message) errMsg = errJson.error.message;
    } catch {
      // ignore json parse error
    }
    throw new Error(errMsg);
  }

  const f = (await res.json()) as {
    id: string;
    name: string;
    mimeType?: string;
    size?: string;
    modifiedTime?: string;
    webViewLink?: string;
    webContentLink?: string;
  };
  return {
    id: f.id,
    name: f.name,
    mimeType: f.mimeType || mimeType || 'application/octet-stream',
    size: Number(f.size ?? blob.size),
    modifiedTime: f.modifiedTime || new Date().toISOString(),
    webViewLink: f.webViewLink,
    webContentLink: f.webContentLink,
  };
}

export async function downloadDriveFileBlob(fileId: string): Promise<Blob> {
  const token = requireToken();
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    token
  );
  if (!res.ok) {
    throw new Error('Failed to download file from Google Drive');
  }
  return res.blob();
}

export async function downloadDriveFileText(fileId: string): Promise<string> {
  const blob = await downloadDriveFileBlob(fileId);
  return blob.text();
}

export async function deleteDriveFile(fileId: string): Promise<void> {
  const token = requireToken();
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    token,
    { method: 'DELETE' }
  );
  if (!res.ok && res.status !== 204 && res.status !== 404) {
    throw new Error('Failed to delete file from Google Drive');
  }
}

export async function refreshDriveQuota(): Promise<GoogleDriveMeta | null> {
  const token = getValidDriveToken();
  const prev = loadDriveMeta();
  if (!token || !prev) return prev;
  try {
    const about = await fetchAboutMeta(token);
    const updated: GoogleDriveMeta = {
      ...prev,
      email: about.email,
      name: about.name,
      quotaUsed: about.quotaUsed,
      quotaLimit: about.quotaLimit,
    };
    saveDriveMeta(updated);
    return updated;
  } catch {
    return prev;
  }
}

function buildSnapshotFilename(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}${pad(now.getMinutes())}`;
  return `daily-notes-backup-${date}-${time}.json`;
}

export async function syncWorkspaceToGoogleDrive(
  createDatedSnapshot = true,
  onProgress?: (label: string, current: number, total: number) => void
): Promise<{
  latestFile: GoogleDriveFile;
  snapshotFile?: GoogleDriveFile;
  sizeBytes: number;
  leftOut: string[];
}> {
  const { blob, leftOut } = await createWorkspaceBackup(onProgress);
  onProgress?.('Uploading to Google Drive...', 0, 1);

  const existingBackups = await listDriveFiles('backups');
  const latestExisting = existingBackups.find(
    (f) => f.name === GDRIVE_LATEST_BACKUP_NAME
  );

  const latestFile = await uploadBlobToDrive(
    blob,
    GDRIVE_LATEST_BACKUP_NAME,
    'application/json',
    'backups',
    latestExisting?.id
  );

  let snapshotFile: GoogleDriveFile | undefined;
  if (createDatedSnapshot) {
    snapshotFile = await uploadBlobToDrive(
      blob,
      buildSnapshotFilename(),
      'application/json',
      'backups'
    );
  }

  const prev = loadDriveMeta();
  if (prev) {
    saveDriveMeta({
      ...prev,
      lastSyncedAt: new Date().toISOString(),
    });
  }
  await refreshDriveQuota();

  return {
    latestFile,
    snapshotFile,
    sizeBytes: blob.size,
    leftOut,
  };
}
