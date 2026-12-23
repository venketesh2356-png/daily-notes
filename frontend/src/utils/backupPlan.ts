import { mergeModule } from './merge.ts';

export interface NoteIdentity {
  id?: number;
  title?: string;
  content?: string;
  createdAt?: string;
}

const sameText = (a: NoteIdentity, b: NoteIdentity) =>
  (a.title ?? '').trim() === (b.title ?? '').trim() &&
  (a.content ?? '') === (b.content ?? '');

/** Split a backup into notes the account lacks and notes it already has. */
export function planNoteRestore<T extends NoteIdentity>(
  backup: readonly T[],
  account: readonly NoteIdentity[]
): { missing: T[]; alreadyThere: number } {
  // Each note in the account can account for only one note in the backup.
  const free = new Set(account);
  const unmatched = new Set(backup);
  const match = (isSame: (saved: T, now: NoteIdentity) => boolean) => {
    for (const saved of unmatched) {
      for (const now of free) {
        if (!isSame(saved, now)) continue;
        free.delete(now);
        unmatched.delete(saved);
        break;
      }
    }
  };
  const sameBirth = (a: NoteIdentity, b: NoteIdentity) =>
    a.createdAt !== undefined && a.createdAt === b.createdAt;

  match((a, b) => sameBirth(a, b) && a.id !== undefined && a.id === b.id);
  match((a, b) => sameBirth(a, b) && (a.title ?? '') === (b.title ?? ''));
  // Restored earlier (so it has a new id) and renamed since.
  match(sameBirth);
  // Restored before the creation time was kept.
  match(sameText);
  return { missing: [...unmatched], alreadyThere: backup.length - unmatched.size };
}

/** Add what a backup has to a tool without undoing changes made since. */
export function mergeToolBackup(current: unknown, backup: unknown): unknown {
  if (current === null || current === undefined) return backup;
  if (typeof current === 'string' && typeof backup === 'string') {
    if (current.includes(backup)) return current;
    if (backup.includes(current)) return backup;
    return `${current}\n\n--- From backup ---\n${backup}`;
  }
  return mergeModule(undefined, current, backup);
}
