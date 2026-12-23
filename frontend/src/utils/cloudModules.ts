import type { QueryClient } from '@tanstack/react-query';
import { workspaceApi, type WorkspaceModuleResponse } from '../api/workspace';
import { mergeModule, sameJson } from './merge';

// Saves tool data (tasks, bookmarks, drawings...) for the signed-in person.
// It lives outside React so a save still finishes after its screen is closed, and
// unsaved changes are kept in this browser until the server has them.

const PREFIX = 'daily-notes-mod-';
const SAVE_DELAY_MS = 700;
const RETRY_DELAY_MS = 15_000;

interface ModuleRecord {
  data: unknown;
  /** The saved version `data` was edited from. */
  base: unknown;
  /** undefined: not loaded from the server yet. null: nothing saved there. */
  baseUpdatedAt?: string | null;
  dirty: boolean;
}

export interface ModuleStatus {
  unsaved: ReadonlySet<string>;
  /** Why the latest save failed, or null. */
  problem: string | null;
}

let userId: number | null = null;
let queryClient: QueryClient | null = null;
const records = new Map<string, ModuleRecord>();
const timers = new Map<string, number>();
const saving = new Map<string, Promise<void>>();
const problems = new Map<string, string>();
/** Too big for this browser's storage, so only held in memory. */
const unstored = new Set<string>();
const listeners = new Set<() => void>();
let status: ModuleStatus = { unsaved: new Set(), problem: null };

function publish() {
  status = {
    unsaved: new Set([...records].filter(([, r]) => r.dirty).map(([key]) => key)),
    problem: [...problems.values()][0] ?? null,
  };
  for (const listener of listeners) listener();
}

export function subscribeModules(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getModuleStatus(): ModuleStatus {
  return status;
}

function storageKey(key: string): string {
  return `${PREFIX}u${userId}-${key}`;
}

function persist(key: string, record: ModuleRecord) {
  try {
    localStorage.setItem(
      storageKey(key),
      JSON.stringify(record.dirty ? record : { ...record, base: undefined })
    );
    unstored.delete(key);
  } catch {
    unstored.add(key);
    try {
      localStorage.removeItem(storageKey(key)); // an older copy would mislead
    } catch {
      // storage unavailable
    }
  }
}

function readStored(key: string): ModuleRecord | null {
  try {
    const raw = localStorage.getItem(storageKey(key));
    if (!raw) return null;
    const saved = JSON.parse(raw) as ModuleRecord;
    return saved.dirty ? saved : { ...saved, base: saved.data };
  } catch {
    return null;
  }
}

function getRecord(key: string): ModuleRecord | null {
  if (userId === null) return null;
  const known = records.get(key);
  if (known) return known;
  const stored = readStored(key);
  if (stored) records.set(key, stored);
  return stored;
}

/** This browser's copy, shown while the server copy loads. */
export function peekModule<T>(key: string): T | null {
  const data = getRecord(key)?.data;
  return data === undefined || data === null ? null : (data as T);
}

function setRecord(key: string, record: ModuleRecord) {
  records.set(key, record);
  persist(key, record);
}

function show(key: string, record: ModuleRecord) {
  queryClient?.setQueryData<WorkspaceModuleResponse<unknown>>(['workspace', key], {
    key,
    data: record.data,
    updatedAt: record.baseUpdatedAt ?? null,
  });
}

/** Take in a server copy, combining it with changes not saved yet. */
function absorb(key: string, remote: WorkspaceModuleResponse<unknown>): ModuleRecord {
  const record = records.get(key);
  if (!record?.dirty) {
    const next = {
      data: remote.data,
      base: remote.data,
      baseUpdatedAt: remote.updatedAt,
      dirty: false,
    };
    setRecord(key, next);
    return next;
  }
  if (record.baseUpdatedAt !== remote.updatedAt || remote.updatedAt === null) {
    if (remote.data !== null) {
      record.data = mergeModule(record.base, record.data, remote.data);
      record.base = remote.data;
    }
    record.baseUpdatedAt = remote.updatedAt;
  }
  setRecord(key, record);
  return record;
}

export async function loadModule<T>(key: string): Promise<WorkspaceModuleResponse<T>> {
  const owner = userId;
  getRecord(key);
  const versionAtStart = records.get(key)?.baseUpdatedAt;
  let remote: WorkspaceModuleResponse<unknown>;
  try {
    remote = await workspaceApi.getModule<unknown>(key);
  } catch (err) {
    const local = records.get(key);
    if (owner === userId && local && getHttpStatus(err) === undefined) {
      return { key, data: local.data as T, updatedAt: local.baseUpdatedAt ?? null };
    }
    throw err;
  }
  if (owner !== userId) return remote as WorkspaceModuleResponse<T>;

  const now = records.get(key);
  // A save finished while this was loading, so what we hold is newer.
  const outdated = now && now.baseUpdatedAt !== versionAtStart;
  const record = outdated ? now : absorb(key, remote);
  if (record.dirty) schedule(key, SAVE_DELAY_MS);
  publish();
  return {
    key,
    data: record.data as T | null,
    updatedAt: record.baseUpdatedAt ?? null,
  };
}

export function changeModule<T>(key: string, shown: T, next: T) {
  if (userId === null) return;
  const record = getRecord(key);
  const loaded = queryClient?.getQueryData<WorkspaceModuleResponse<T>>([
    'workspace',
    key,
  ]);
  const updated: ModuleRecord = {
    data: next,
    base: record?.dirty ? record.base : shown,
    baseUpdatedAt: record ? record.baseUpdatedAt : loaded?.updatedAt,
    dirty: true,
  };
  setRecord(key, updated);
  show(key, updated);
  schedule(key, SAVE_DELAY_MS);
  publish();
}

/**
 * For Undo: a change that can still be made after leaving the tool's screen.
 * It applies to the newest data, and does nothing once someone else signs in.
 */
export function prepareLaterChange<T>(key: string): (updater: (now: T) => T) => void {
  const owner = userId;
  return (updater) => {
    if (owner === null || owner !== userId) return;
    const now = peekModule<T>(key);
    if (now !== null) changeModule(key, now, updater(now));
  };
}

function schedule(key: string, delay: number) {
  window.clearTimeout(timers.get(key));
  timers.set(
    key,
    window.setTimeout(() => void save(key), delay)
  );
}

function getHttpStatus(err: unknown): number | undefined {
  return (err as { response?: { status?: number } })?.response?.status;
}

function save(key: string): Promise<void> {
  window.clearTimeout(timers.get(key));
  timers.delete(key);
  // One save at a time per tool, so a save never conflicts with our own.
  const run = (saving.get(key) ?? Promise.resolve()).then(() => saveOnce(key));
  saving.set(key, run);
  return run;
}

async function saveOnce(key: string): Promise<void> {
  const owner = userId;
  const isCurrent = () => owner !== null && owner === userId;
  if (!isCurrent() || !records.get(key)?.dirty) return;
  try {
    for (let attempt = 0; ; attempt++) {
      const record = records.get(key);
      if (!record) return;
      if (record.baseUpdatedAt === undefined) {
        const remote = await workspaceApi.getModule<unknown>(key);
        if (!isCurrent()) return;
        absorb(key, remote);
        continue;
      }
      const sent = record.data;
      let saved: WorkspaceModuleResponse<unknown>;
      try {
        saved = await workspaceApi.saveModule(key, sent, record.baseUpdatedAt);
      } catch (err) {
        const current = (
          err as {
            response?: { data?: { current?: WorkspaceModuleResponse<unknown> } };
          }
        )?.response?.data?.current;
        if (!isCurrent()) return;
        if (getHttpStatus(err) !== 409 || !current || attempt >= 5) throw err;
        show(key, absorb(key, current));
        continue;
      }
      if (!isCurrent()) return;
      const latest = records.get(key);
      if (!latest) return;
      const next: ModuleRecord = {
        data: latest.data,
        base: sent,
        baseUpdatedAt: saved.updatedAt,
        dirty: !sameJson(latest.data, sent),
      };
      setRecord(key, next);
      show(key, next);
      problems.delete(key);
      if (next.dirty) schedule(key, SAVE_DELAY_MS);
      publish();
      return;
    }
  } catch (err) {
    if (!isCurrent()) return;
    const code = getHttpStatus(err);
    const message = (err as { response?: { data?: { error?: string } } })?.response
      ?.data?.error;
    const refused = code !== undefined && code >= 400 && code < 500 && code !== 429;
    if (code !== undefined) {
      problems.set(
        key,
        (refused && message) || 'The server could not save your latest changes.'
      );
    }
    // A refused save would fail again, so wait for the next change instead.
    if (!refused) schedule(key, RETRY_DELAY_MS);
    publish();
  }
}

/** Save everything now. Resolves once each save has been tried. */
export async function flushModules(): Promise<void> {
  await Promise.all(
    [...records].filter(([, r]) => r.dirty).map(([key]) => save(key))
  );
}

export function hasUnsavedModules(): boolean {
  return status.unsaved.size > 0;
}

/** Closing the page now would lose tool changes. */
export function wouldLoseModules(): boolean {
  return [...unstored].some((key) => records.get(key)?.dirty);
}

/** Say who is signed in. Pass null when nobody is. */
export function setModuleUser(id: number | null, client: QueryClient) {
  queryClient = client;
  if (id === userId) return;
  for (const timer of timers.values()) window.clearTimeout(timer);
  timers.clear();
  saving.clear();
  records.clear();
  problems.clear();
  unstored.clear();
  userId = id;
  try {
    for (const name of Object.keys(localStorage)) {
      if (!name.startsWith(PREFIX)) continue;
      if (!/^u\d+-/.test(name.slice(PREFIX.length))) {
        // Written by older versions without saying whose data it was.
        localStorage.removeItem(name);
      } else if (id !== null && name.startsWith(storageKey(''))) {
        const key = name.slice(storageKey('').length);
        if (getRecord(key)?.dirty) schedule(key, SAVE_DELAY_MS);
      }
    }
  } catch {
    // storage unavailable
  }
  publish();
}

/** Remove this person's tool data from this browser. */
export function forgetModules() {
  try {
    for (const name of Object.keys(localStorage)) {
      if (userId !== null && name.startsWith(storageKey(''))) {
        localStorage.removeItem(name);
      }
    }
  } catch {
    // storage unavailable
  }
  records.clear();
  problems.clear();
  publish();
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => void flushModules());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flushModules();
  });
}
