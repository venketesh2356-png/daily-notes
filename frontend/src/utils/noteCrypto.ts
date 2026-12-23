import { plainChecklist, type PlainChecklistItem } from './merge.ts';

export const ENCRYPTED_NOTE_MARKER = '<!--DAILY_NOTES_ENCRYPTED_V1-->';
const PBKDF2_ITERATIONS = 150_000;

interface EncryptedEnvelope {
  v: 1;
  alg: 'AES-GCM';
  kdf: 'PBKDF2-SHA256';
  iter: number;
  salt: string;
  iv: string;
  ct: string;
  hint?: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function parseEnvelope(content: string): EncryptedEnvelope | null {
  if (!isEncryptedContent(content)) return null;
  const raw = content.slice(ENCRYPTED_NOTE_MARKER.length).trim();
  try {
    const parsed = JSON.parse(raw) as Partial<EncryptedEnvelope>;
    if (
      parsed.v !== 1 ||
      parsed.alg !== 'AES-GCM' ||
      parsed.kdf !== 'PBKDF2-SHA256' ||
      typeof parsed.iter !== 'number' ||
      typeof parsed.salt !== 'string' ||
      typeof parsed.iv !== 'string' ||
      typeof parsed.ct !== 'string'
    ) {
      return null;
    }
    return parsed as EncryptedEnvelope;
  } catch {
    return null;
  }
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number
): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export function isEncryptedContent(content: string): boolean {
  return content.startsWith(ENCRYPTED_NOTE_MARKER);
}

export function getEncryptedHint(content: string): string | null {
  const env = parseEnvelope(content);
  return env?.hint?.trim() || null;
}

export async function encryptNoteContent(
  plaintext: string,
  passphrase: string,
  hint?: string
): Promise<string> {
  if (!passphrase || passphrase.length < 4) {
    throw new Error('Passphrase or PIN must be at least 4 characters');
  }
  const saltBuf = new ArrayBuffer(16);
  const salt = new Uint8Array(saltBuf);
  crypto.getRandomValues(salt);

  const ivBuf = new ArrayBuffer(12);
  const iv = new Uint8Array(ivBuf);
  crypto.getRandomValues(iv);

  const key = await deriveAesKey(passphrase, salt, PBKDF2_ITERATIONS);
  const ciphertextBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(plaintext)
  );

  const trimmedHint = hint?.trim().slice(0, 120);
  const envelope: EncryptedEnvelope = {
    v: 1,
    alg: 'AES-GCM',
    kdf: 'PBKDF2-SHA256',
    iter: PBKDF2_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(ciphertextBuf)),
    ...(trimmedHint ? { hint: trimmedHint } : {}),
  };

  return `${ENCRYPTED_NOTE_MARKER}\n${JSON.stringify(envelope)}`;
}

const LOCKED_CHECKLIST = '\n<!--DAILY_NOTES_LOCKED_CHECKLIST:';

export interface LockedNote {
  content: string;
  checklistItems: PlainChecklistItem[];
}

/** Lock a note's text and checklist together. */
export function encryptLockedNote(
  note: LockedNote,
  passphrase: string,
  hint?: string
): Promise<string> {
  const items = plainChecklist(note.checklistItems);
  const checklist = items.length
    ? `${LOCKED_CHECKLIST}${encodeURIComponent(JSON.stringify(items))}-->`
    : '';
  return encryptNoteContent(note.content + checklist, passphrase, hint);
}

export async function decryptLockedNote(
  encrypted: string,
  passphrase: string
): Promise<LockedNote> {
  const plain = await decryptNoteContent(encrypted, passphrase);
  const at = plain.lastIndexOf(LOCKED_CHECKLIST);
  if (at === -1 || !plain.endsWith('-->')) {
    return { content: plain, checklistItems: [] };
  }
  try {
    const items = JSON.parse(
      decodeURIComponent(plain.slice(at + LOCKED_CHECKLIST.length, -3))
    ) as PlainChecklistItem[];
    return { content: plain.slice(0, at), checklistItems: plainChecklist(items) };
  } catch {
    return { content: plain, checklistItems: [] };
  }
}

export async function decryptNoteContent(
  encrypted: string,
  passphrase: string
): Promise<string> {
  const env = parseEnvelope(encrypted);
  if (!env) {
    throw new Error('Encrypted note payload is corrupted or unreadable');
  }
  const salt = base64ToBytes(env.salt);
  const iv = base64ToBytes(env.iv);
  const ct = base64ToBytes(env.ct);
  const key = await deriveAesKey(passphrase, salt, env.iter);

  try {
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      ct
    );
    return new TextDecoder().decode(plainBuf);
  } catch (err) {
    throw new Error('Incorrect passphrase or PIN', { cause: err });
  }
}
