import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  backupBlob, collectFiles, filePath, fromBase64, MAX_BACKUP_FILES_BYTES,
  planFileRestore, readBackupFiles, toBase64, updateFileLinks,
} from './backupFiles.ts';

const file = (path, extra = {}) => ({
  name: path, category: 'general', contentType: 'image/png', sizeBytes: 3,
  createdAt: `made ${path}`, publicUrl: `https://api.test/api/uploads/file/${path}`, ...extra,
});

test('a backup holds every file byte for byte', async () => {
  const bytes = Uint8Array.from({ length: 200_000 }, (_, i) => (i * 7) % 256);
  assert.deepEqual(fromBase64(toBase64(bytes)), bytes);
  const { files, leftOut } = await collectFiles([file('1/a.png'), file('1/b.png')], async () => bytes);
  const parsed = JSON.parse(await backupBlob({ version: '1.0', notes: [{ id: 1 }] }, files).text());
  assert.deepEqual(leftOut, []);
  assert.deepEqual(parsed.notes, [{ id: 1 }]);
  const read = readBackupFiles(parsed.files);
  assert.deepEqual(read.map((f) => f.name), ['1/a.png', '1/b.png']);
  assert.deepEqual(fromBase64(read[1].data), bytes);
  const none = JSON.parse(await backupBlob({ version: '1.0' }, []).text());
  assert.deepEqual(none, { version: '1.0', files: [] });
  // Backups made before files were included.
  assert.deepEqual(readBackupFiles(undefined), []);
});

test('a file that fails or does not fit is named, and the rest are kept', async () => {
  const list = [file('1/a'), file('1/bad'), file('1/huge', { sizeBytes: MAX_BACKUP_FILES_BYTES }), file('1/c')];
  const { files, leftOut } = await collectFiles(list, async (f) => {
    if (f.name === '1/bad') throw new Error('offline');
    return new Uint8Array(3);
  });
  assert.deepEqual(files.map((f) => f.name), ['1/a', '1/c']);
  assert.deepEqual(leftOut, ['1/bad', '1/huge']);
});

test('restoring adds only missing files and can be repeated in another account', () => {
  const backup = [file('1/a', { data: '' }), file('1/b', { data: '' })];
  const same = planFileRestore(backup, [file('1/a')]);
  assert.deepEqual(same.missing.map((f) => f.name), ['1/b']);
  assert.equal(same.alreadyThere, 1);
  const moved = [file('2/x', { createdAt: 'made 1/a' }), file('2/y', { createdAt: 'made 1/b' })];
  const again = planFileRestore(backup, moved);
  assert.equal(again.missing.length, 0);
  assert.equal(again.links.get('1/a'), moved[0].publicUrl);
});

test('links in notes follow a file to its new address', () => {
  const links = new Map([['1/a-pic.png', 'https://new.test/api/uploads/file/2/z.png']]);
  assert.equal(
    updateFileLinks('![x](https://old.test/api/uploads/file/1/a-pic.png) and /api/uploads/file/1/other.png', links),
    '![x](https://new.test/api/uploads/file/2/z.png) and /api/uploads/file/1/other.png'
  );
  assert.equal(filePath('https://old.test/api/uploads/file/1/a.png?download=1'), '1/a.png');
  assert.equal(filePath('data:image/png;base64,xx'), '');
});
