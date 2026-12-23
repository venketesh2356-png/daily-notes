import { authApi } from '../api/auth';
import { filesApi } from '../api/files';
import { backupBlob, collectFiles } from './backupFiles';

/** Everything in the account, uploaded files included, as one JSON file. */
export async function createWorkspaceBackup(
  onProgress?: (label: string, current: number, total: number) => void
): Promise<{ blob: Blob; fileCount: number; leftOut: string[] }> {
  onProgress?.('Collecting notes...', 0, 1);
  const [account, list] = await Promise.all([authApi.exportAllData(), filesApi.listFiles()]);
  const { files, leftOut } = await collectFiles(list.files, filesApi.downloadBytes, (done, total) =>
    onProgress?.('Adding uploaded files...', done, total)
  );
  return { blob: backupBlob(account, files), fileCount: files.length, leftOut };
}

export function describeLeftOut(names: readonly string[]): string {
  const shown = names.slice(0, 3).join(', ');
  const more = names.length > 3 ? ` and ${names.length - 3} more` : '';
  return `Not in this backup: ${shown}${more}. Your notes and other files are included.`;
}
