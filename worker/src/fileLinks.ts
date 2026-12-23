import { base64UrlDecodeToBytes, base64UrlEncode } from "./crypto";

// Uploaded files are private. A link opens one only with "k": when it expires,
// and a signature that only this API can make for that file and time.

const HOUR = 3600_000;
const DAY = 24 * HOUR;
/** Rounded, so a picture keeps one address for the day and browsers can reuse it. */
const inDays = (days: number) => (Math.ceil(Date.now() / DAY) + days) * DAY;

/** For the owner's own screens: one to two days. */
export const viewExpiry = () => inDays(1);
/** For a link the owner copies to send to someone: at least 7 days. */
export const sendExpiry = () => inDays(7);
/** For files in a shared note: a few hours, and never longer than the share itself. */
export function shareExpiry(shareExpiresAt: string | null): number {
  const soon = (Math.ceil(Date.now() / HOUR) + 6) * HOUR;
  return shareExpiresAt ? Math.min(soon, Date.parse(shareExpiresAt)) : soon;
}

const encoder = new TextEncoder();

function signingKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

const signedText = (path: string, seconds: string) => encoder.encode(`file:${path}:${seconds}`);

/** `path` is "<user id>/<file name>". */
export async function signFileLink(
  origin: string,
  path: string,
  expiresAt: number,
  secret: string
): Promise<string> {
  const seconds = String(Math.floor(expiresAt / 1000));
  const signature = await crypto.subtle.sign(
    "HMAC",
    await signingKey(secret),
    signedText(path, seconds)
  );
  const k = `${seconds}.${base64UrlEncode(new Uint8Array(signature))}`;
  return `${origin}/api/uploads/file/${path}?k=${k}`;
}

export async function isFileLinkValid(
  path: string,
  k: string | null,
  secret: string
): Promise<boolean> {
  const [, seconds, signature] = /^(\d{1,12})\.([\w-]{43})$/.exec(k ?? "") ?? [];
  if (!signature || Number(seconds) * 1000 <= Date.now()) return false;
  return crypto.subtle.verify(
    "HMAC",
    await signingKey(secret),
    base64UrlDecodeToBytes(signature),
    signedText(path, seconds)
  );
}

const FILE_LINK =
  /(?:https?:\/\/[^/\s"'()<>]+)?\/api\/uploads\/file\/((\d+)\/[a-z0-9._-]*[a-z0-9_-])(\?[^\s"'()<>#]*)?/g;

/** Make the links to one person's files work for whoever is sent this text. */
export async function signLinksInText(
  text: string,
  ownerId: number,
  origin: string,
  expiresAt: number,
  secret: string
): Promise<string> {
  const signed = new Map<string, string>();
  for (const [, path, owner] of text.matchAll(FILE_LINK)) {
    if (owner === String(ownerId) && !signed.has(path)) {
      signed.set(path, await signFileLink(origin, path, expiresAt, secret));
    }
  }
  if (signed.size === 0) return text;
  return text.replace(FILE_LINK, (link, path: string, _owner: string, query?: string) => {
    const url = signed.get(path);
    if (!url) return link;
    return query?.includes("download=1") ? `${url}&download=1` : url;
  });
}
