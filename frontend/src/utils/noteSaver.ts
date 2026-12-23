import type { UpdateNotePayload } from '../api/notes';
import type { Note } from '../types';
import {
  mergeChecklist,
  mergeText,
  plainChecklist,
  sameJson,
  type PlainChecklistItem,
} from './merge.ts';
import {
  decryptLockedNote,
  encryptLockedNote,
  isEncryptedContent,
} from './noteCrypto.ts';

// Saves note edits without losing text: a failed save is kept and retried, and an
// edit made elsewhere in the meantime is combined instead of overwritten.

export interface NoteLock {
  passphrase: string;
  hint: string;
}

/** A saved version of a note. Text is readable when its lock is open here. */
export interface NoteVersionBase {
  updatedAt: string;
  title: string;
  content?: string;
  checklistItems?: PlainChecklistItem[];
}

export type NoteEdit = Pick<UpdateNotePayload, 'title' | 'content'> & {
  checklistItems?: PlainChecklistItem[];
};

/** Resolves to the saved note, or null when it was queued to send later. */
export type SendNote = (
  id: number,
  payload: UpdateNotePayload,
  base?: NoteVersionBase
) => Promise<Note | null>;

export interface SaveOutcome {
  /** The note as it now stands, or null when the version is unknown. */
  base: NoteVersionBase | null;
  /** Changes from another device were brought in. */
  merged: boolean;
  /** Both devices changed the same lines; the other text is kept separately. */
  overlap: boolean;
  /** What the server or the offline queue now holds, still locked if it is. */
  stored: Required<NoteVersionBase> | null;
}

export interface SaveOptions {
  lock?: NoteLock | null;
  /** The lock it had before, when this save changes or removes it. */
  previousLock?: NoteLock | null;
  /** Keep the text being replaced, because it holds someone else's changes. */
  keep?: boolean;
}

export const OTHER_DEVICE_MESSAGE =
  'This note was also changed on another device. That version is kept in History, or as a separate note if it is large.';

/** A server copy as it is, without opening its lock. */
export function rawBase(
  note: Pick<Note, 'updatedAt' | 'title' | 'content' | 'checklistItems'>
): Required<NoteVersionBase> {
  return {
    updatedAt: note.updatedAt,
    title: note.title,
    content: note.content,
    checklistItems: plainChecklist(note.checklistItems),
  };
}

export class LockedElsewhereError extends Error {
  constructor() {
    super(
      'This note was locked on another device. Copy your text, then reopen the note.'
    );
    this.name = 'LockedElsewhereError';
  }
}

export function getConflict(err: unknown): Note | null {
  const e = err as {
    response?: { status?: number; data?: { current?: Note } };
  } | null;
  return e?.response?.status === 409 ? (e.response.data?.current ?? null) : null;
}

/** Read a server copy, opening its lock with one of `locks` when it has one. */
export async function readNote(
  note: Pick<Note, 'updatedAt' | 'title' | 'content' | 'checklistItems'>,
  locks: readonly (NoteLock | null | undefined)[] = []
): Promise<Required<NoteVersionBase>> {
  const raw = rawBase(note);
  if (!isEncryptedContent(note.content)) return raw;
  for (const lock of locks) {
    if (!lock) continue;
    try {
      const opened = await decryptLockedNote(note.content, lock.passphrase);
      return {
        ...raw,
        content: opened.content,
        // Notes locked by older versions kept their checklist outside the lock.
        checklistItems: mergeChecklist([], opened.checklistItems, raw.checklistItems),
      };
    } catch {
      // try the next one
    }
  }
  return raw;
}

async function toPayload(
  edit: NoteEdit,
  base: NoteVersionBase | undefined,
  lock: NoteLock | null
): Promise<UpdateNotePayload> {
  if (!lock || (edit.content === undefined && edit.checklistItems === undefined)) {
    return { ...edit };
  }
  const content = edit.content ?? base?.content ?? '';
  if (isEncryptedContent(content)) return { ...edit };
  return {
    ...edit,
    content: await encryptLockedNote(
      { content, checklistItems: edit.checklistItems ?? base?.checklistItems ?? [] },
      lock.passphrase,
      lock.hint
    ),
    checklistItems: [],
  };
}

function combine(
  base: NoteVersionBase | undefined,
  edit: NoteEdit,
  theirs: Required<NoteVersionBase>
): { edit: NoteEdit; overlap: boolean } {
  let overlap = false;
  const out: NoteEdit = {};
  if (edit.title !== undefined && edit.title !== base?.title) {
    out.title = edit.title;
    if (theirs.title !== base?.title && theirs.title !== edit.title) overlap = true;
  }
  if (edit.content !== undefined) {
    if (isEncryptedContent(theirs.content) && !isEncryptedContent(edit.content)) {
      throw new LockedElsewhereError();
    }
    if (
      base?.content === undefined ||
      isEncryptedContent(edit.content) ||
      isEncryptedContent(base.content)
    ) {
      out.content = edit.content;
      if (theirs.content !== edit.content && theirs.content !== base?.content) {
        overlap = true;
      }
    } else {
      const text = mergeText(base.content, edit.content, theirs.content);
      out.content = text.text;
      if (text.overlap) overlap = true;
    }
  }
  if (edit.checklistItems !== undefined) {
    if (isEncryptedContent(theirs.content) && edit.checklistItems.length > 0) {
      throw new LockedElsewhereError();
    }
    out.checklistItems = mergeChecklist(
      base?.checklistItems ?? [],
      edit.checklistItems,
      theirs.checklistItems
    );
  }
  return { edit: out, overlap };
}

export async function saveWithMerge(
  id: number,
  firstEdit: NoteEdit,
  firstBase: NoteVersionBase | undefined,
  send: SendNote,
  { lock = null, previousLock = null, keep = false }: SaveOptions = {}
): Promise<SaveOutcome> {
  let edit = firstEdit;
  let base = firstBase;
  let merged = false;
  let overlap = keep;
  for (let attempt = 0; ; attempt++) {
    const payload = await toPayload(edit, base, lock);
    if (base) payload.baseUpdatedAt = base.updatedAt;
    if (overlap) payload.keepOverwritten = true;
    try {
      const saved = await send(
        id,
        payload,
        // Never keep the readable text of a locked note in the offline queue.
        base && lock ? { updatedAt: base.updatedAt, title: base.title } : base
      );
      const updatedAt = saved?.updatedAt ?? base?.updatedAt;
      return {
        base:
          updatedAt === undefined
            ? null
            : {
                updatedAt,
                title: saved?.title ?? edit.title ?? base?.title ?? '',
                content: edit.content ?? base?.content ?? saved?.content,
                checklistItems:
                  edit.checklistItems ??
                  base?.checklistItems ??
                  plainChecklist(saved?.checklistItems),
              },
        merged,
        overlap,
        stored: saved
          ? rawBase(saved)
          : base?.content !== undefined
            ? {
                updatedAt: base.updatedAt,
                title: payload.title ?? base.title,
                content: payload.content ?? base.content,
                checklistItems: plainChecklist(
                  payload.checklistItems ?? base.checklistItems
                ),
              }
            : null,
      };
    } catch (err) {
      const current = getConflict(err);
      if (!current || attempt >= 5) throw err;
      const theirs = await readNote(current, [lock, previousLock]);
      const changedElsewhere =
        !base ||
        theirs.title !== base.title ||
        theirs.content !== base.content ||
        !sameJson(theirs.checklistItems, base.checklistItems);
      const next = combine(base, edit, theirs);
      edit = next.edit;
      overlap ||= next.overlap;
      merged ||= changedElsewhere;
      base = theirs;
    }
  }
}

interface Draft {
  edit: NoteEdit;
  lock: NoteLock | null;
  keep?: boolean;
}

const bases = new Map<number, NoteVersionBase>();
const drafts = new Map<number, Draft>();
const sending = new Map<number, Draft>();
const queues = new Map<number, Promise<unknown>>();
/** Notes whose last save was refused, so their text is only on this page. */
const failed = new Set<number>();

export const noteSaver = {
  getBase: (id: number) => bases.get(id),
  setBase: (id: number, base: NoteVersionBase) => void bases.set(id, base),

  hasDraft: (id: number) => drafts.has(id),
  isBusy: (id: number) => drafts.has(id) || sending.has(id),
  hasFailed: (id: number) => failed.has(id),
  hasUnsaved: () => drafts.size > 0 || sending.size > 0,

  /** Text typed here that the server does not have yet. */
  getUnsaved(id: number): Draft | null {
    const parts = [sending.get(id), drafts.get(id)].filter((d) => d !== undefined);
    if (parts.length === 0) return null;
    return {
      edit: Object.assign({}, ...parts.map((d) => d.edit)) as NoteEdit,
      lock: parts[parts.length - 1].lock,
    };
  },

  edit(id: number, change: NoteEdit, lock: NoteLock | null) {
    const old = drafts.get(id);
    drafts.set(id, { ...old, edit: { ...old?.edit, ...change }, lock });
  },

  /** Drop unsent text because something newer replaces it. */
  takeDraft(id: number): NoteEdit {
    const edit = drafts.get(id)?.edit ?? {};
    drafts.delete(id);
    failed.delete(id);
    return edit;
  },

  /** Saves of one note run one after another, so they never conflict. */
  async save(
    id: number,
    send: SendNote,
    previousLock: NoteLock | null = null
  ): Promise<SaveOutcome | null> {
    const run = (queues.get(id) ?? Promise.resolve())
      .catch(() => undefined)
      .then(async () => {
        const draft = drafts.get(id);
        if (!draft) return null;
        drafts.delete(id);
        sending.set(id, draft);
        try {
          const outcome = await saveWithMerge(
            id,
            draft.edit,
            bases.get(id),
            send,
            { lock: draft.lock, previousLock, keep: draft.keep }
          );
          failed.delete(id);
          const newer = drafts.get(id);
          if (outcome.base) {
            if (newer && outcome.merged) {
              // Typing went on during the save: carry it over to the merged note.
              const { updatedAt, title, content = '', checklistItems = [] } =
                outcome.base;
              const before = { ...bases.get(id), ...draft.edit, updatedAt };
              const next = combine({ title, ...before }, newer.edit, {
                updatedAt,
                title,
                content,
                checklistItems,
              });
              newer.edit = next.edit;
              newer.keep = next.overlap;
            }
            bases.set(id, outcome.base);
          }
          return outcome;
        } catch (err) {
          failed.add(id);
          const newer = drafts.get(id);
          drafts.set(id, {
            edit: { ...draft.edit, ...newer?.edit },
            lock: newer ? newer.lock : draft.lock,
            keep: draft.keep,
          });
          throw err;
        } finally {
          sending.delete(id);
        }
      });
    queues.set(id, run);
    return run;
  },

  clear() {
    for (const map of [bases, drafts, sending, queues]) map.clear();
    failed.clear();
  },
};
