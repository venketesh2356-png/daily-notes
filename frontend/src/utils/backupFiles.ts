/** An uploaded file inside a backup. */
export interface BackupFile {
  name: string;
  category: string;
  contentType: string;
  sizeBytes: number;
  createdAt: string;
  /** Where notes link to it. */
  publicUrl: string;
  /** The file itself, as base64. */
  data: string;
}

export type FileInfo = Omit<BackupFile, 'data'>;

/** Browsers cannot read back a backup much bigger than this. */
export const MAX_BACKUP_FILES_BYTES = 250 * 1024 * 1024;

const FILE_LINK =
  /(?:https?:\/\/[^/\s"'()<>]+)?\/api\/uploads\/file\/(\d+\/[a-z0-9._-]*[a-z0-9_-])/g;

/** "12/1700000000000-abc-photo.png", which stays the same on every web address. */
export function filePath(publicUrl: string): string {
  return publicUrl.split('/api/uploads/file/')[1]?.split(/[?#]/)[0] ?? '';
}

export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Download every file. One that fails is named in `leftOut` instead of stopping the backup. */
export async function collectFiles(
  files: readonly FileInfo[],
  download: (file: FileInfo) => Promise<Uint8Array>,
  onProgress?: (done: number, total: number) => void
): Promise<{ files: BackupFile[]; leftOut: string[] }> {
  const saved: (BackupFile | null)[] = files.map(() => null);
  let next = 0;
  let done = 0;
  let bytes = 0;
  const work = async () => {
    while (next < files.length) {
      const i = next++;
      const { name, category, contentType, sizeBytes, createdAt, publicUrl } = files[i];
      if (bytes + sizeBytes <= MAX_BACKUP_FILES_BYTES) {
        bytes += sizeBytes;
        try {
          const data = toBase64(await download(files[i]));
          saved[i] = { name, category, contentType, sizeBytes, createdAt, publicUrl, data };
        } catch {
          bytes -= sizeBytes;
        }
      }
      onProgress?.(++done, files.length);
    }
  };
  await Promise.all([work(), work(), work(), work()]);
  return {
    files: saved.filter((f) => f !== null),
    leftOut: files.filter((_, i) => saved[i] === null).map((f) => f.name),
  };
}

/** The backup as a file, built in parts because one text can get too long for a browser. */
export function backupBlob(account: Record<string, unknown>, files: readonly BackupFile[]): Blob {
  const parts = [JSON.stringify(account, null, 2).slice(0, -2), ',\n  "files": ['];
  files.forEach((f, i) => parts.push(i ? ',\n' : '\n', JSON.stringify(f)));
  parts.push('\n  ]\n}');
  return new Blob(parts, { type: 'application/json;charset=utf-8' });
}

export function readBackupFiles(raw: unknown): BackupFile[] {
  if (!Array.isArray(raw)) return [];
  return (raw as BackupFile[]).filter(
    (f) =>
      f &&
      typeof f.name === 'string' &&
      typeof f.data === 'string' &&
      typeof f.publicUrl === 'string' &&
      filePath(f.publicUrl) !== ''
  );
}

/**
 * Split a backup into files the account lacks and files it already has.
 * `links` says where a file that has moved can be found now.
 */
export function planFileRestore(
  backup: readonly BackupFile[],
  account: readonly FileInfo[]
): { missing: BackupFile[]; alreadyThere: number; links: Map<string, string> } {
  const byPath = new Map(account.map((f) => [filePath(f.publicUrl), f]));
  const free = new Set(account);
  const links = new Map<string, string>();
  const moved: BackupFile[] = [];
  for (const saved of backup) {
    const same = byPath.get(filePath(saved.publicUrl));
    if (same) free.delete(same);
    else moved.push(saved);
  }
  // Restored earlier into another account, where it got a new address.
  const missing = moved.filter((saved) => {
    for (const now of free) {
      if (now.createdAt !== saved.createdAt || now.sizeBytes !== saved.sizeBytes) continue;
      free.delete(now);
      links.set(filePath(saved.publicUrl), now.publicUrl);
      return false;
    }
    return true;
  });
  return { missing, alreadyThere: backup.length - missing.length, links };
}

/** Point links in a note at the files' new addresses. */
export function updateFileLinks(text: string, links: ReadonlyMap<string, string>): string {
  if (links.size === 0) return text;
  return text.replace(FILE_LINK, (link, path: string) => links.get(path) ?? link);
}
