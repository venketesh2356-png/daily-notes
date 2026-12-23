import { base64UrlDecodeToBytes, base64UrlEncode } from "./crypto";
import type { WorkerEnv } from "./http";

// Web Push: RFC 8291 (encryption) and RFC 8292 (VAPID, how push services know us).

export const MAX_DEVICES_PER_USER = 5;
/** 8 reminders on 5 devices stays under Cloudflare's 50 requests per run. */
const REMINDERS_PER_RUN = 8;
/** Do not surprise anyone with a reminder that is long past. */
const LATEST_MS = 60 * 60 * 1000;
const RECORD_SIZE = 4096;
const encoder = new TextEncoder();

// Only real push services, so nobody can make the API call other addresses.
const PUSH_HOSTS = [
  "fcm.googleapis.com",
  "push.services.mozilla.com",
  "push.apple.com",
  "notify.windows.com",
];

export interface PushDevice {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushMessage {
  title: string;
  body: string;
  tag: string;
  noteId?: number;
}

type SendResult = "sent" | "gone" | "retry" | "failed";

/** VAPID_KEYS is "<public key>.<private key>", both base64url. */
function vapidKeys(env: WorkerEnv): { publicKey: string; privateKey: string } | null {
  const [publicKey, privateKey] = (env.VAPID_KEYS ?? "").trim().split(".");
  return publicKey && privateKey ? { publicKey, privateKey } : null;
}

export function pushPublicKey(env: WorkerEnv): string | null {
  return vapidKeys(env)?.publicKey ?? null;
}

function isPushEndpoint(endpoint: string, env: WorkerEnv): boolean {
  try {
    const url = new URL(endpoint);
    if (env.PUSH_TEST_ORIGIN && url.origin === env.PUSH_TEST_ORIGIN) return true;
    return (
      url.protocol === "https:" &&
      !url.port &&
      PUSH_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`))
    );
  } catch {
    return false;
  }
}

/** The device described by a request, or null if it is not a usable one. */
export function parseDevice(body: unknown, env: WorkerEnv): PushDevice | null {
  const { endpoint, keys } = (body ?? {}) as {
    endpoint?: unknown;
    keys?: { p256dh?: unknown; auth?: unknown };
  };
  const p256dh = keys?.p256dh;
  const auth = keys?.auth;
  if (
    typeof endpoint !== "string" ||
    typeof p256dh !== "string" ||
    typeof auth !== "string" ||
    endpoint.length > 1000 ||
    !isPushEndpoint(endpoint, env)
  ) {
    return null;
  }
  try {
    const key = base64UrlDecodeToBytes(p256dh);
    if (key.length !== 65 || key[0] !== 4) return null;
    if (base64UrlDecodeToBytes(auth).length !== 16) return null;
  } catch {
    return null;
  }
  return { endpoint, p256dh, auth };
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

async function hkdf(
  salt: Uint8Array,
  secret: Uint8Array,
  info: Uint8Array,
  bytes: number
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(
    await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, bytes * 8)
  );
}

async function encrypt(device: PushDevice, text: string): Promise<Uint8Array> {
  const curve = { name: "ECDH", namedCurve: "P-256" };
  const devicePublic = base64UrlDecodeToBytes(device.p256dh);
  const deviceKey = await crypto.subtle.importKey("raw", devicePublic, curve, false, []);
  const own = (await crypto.subtle.generateKey(curve, true, ["deriveBits"])) as CryptoKeyPair;
  const ownPublic = new Uint8Array(
    (await crypto.subtle.exportKey("raw", own.publicKey)) as ArrayBuffer
  );
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits(
      // The generated types call this field "$public"; the real name is "public".
      { name: "ECDH", public: deviceKey } as unknown as SubtleCryptoDeriveKeyAlgorithm,
      own.privateKey,
      256
    )
  );
  const secret = await hkdf(
    base64UrlDecodeToBytes(device.auth),
    shared,
    concat(encoder.encode("WebPush: info\0"), devicePublic, ownPublic),
    32
  );
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const [contentKey, nonce] = await Promise.all([
    hkdf(salt, secret, encoder.encode("Content-Encoding: aes128gcm\0"), 16),
    hkdf(salt, secret, encoder.encode("Content-Encoding: nonce\0"), 12),
  ]);
  const aes = await crypto.subtle.importKey("raw", contentKey, "AES-GCM", false, ["encrypt"]);
  const sealed = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: nonce },
      aes,
      concat(encoder.encode(text), new Uint8Array([2])) // 2 marks the last record
    )
  );
  const head = new Uint8Array(21);
  head.set(salt);
  new DataView(head.buffer).setUint32(16, RECORD_SIZE);
  head[20] = ownPublic.length;
  return concat(head, ownPublic, sealed);
}

async function vapidHeader(
  endpoint: string,
  keys: { publicKey: string; privateKey: string }
): Promise<string> {
  const point = base64UrlDecodeToBytes(keys.publicKey);
  const key = await crypto.subtle.importKey(
    "jwk",
    {
      kty: "EC",
      crv: "P-256",
      x: base64UrlEncode(point.slice(1, 33)),
      y: base64UrlEncode(point.slice(33)),
      d: keys.privateKey,
    },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"]
  );
  const input = [
    { typ: "JWT", alg: "ES256" },
    {
      aud: new URL(endpoint).origin,
      exp: Math.floor(Date.now() / 1000) + 12 * 3600,
      sub: "https://daily-notes-os.pages.dev",
    },
  ]
    .map((part) => base64UrlEncode(JSON.stringify(part)))
    .join(".");
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    encoder.encode(input)
  );
  return `vapid t=${input}.${base64UrlEncode(new Uint8Array(signature))}, k=${keys.publicKey}`;
}

export async function sendPush(
  env: WorkerEnv,
  device: PushDevice,
  message: PushMessage
): Promise<SendResult> {
  const keys = vapidKeys(env);
  if (!keys) return "failed";
  const host = new URL(device.endpoint).host;
  try {
    const res = await fetch(device.endpoint, {
      method: "POST",
      headers: {
        Authorization: await vapidHeader(device.endpoint, keys),
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: String(24 * 3600), // keep it this long if the device is off
        Urgency: "high",
      },
      body: await encrypt(device, JSON.stringify(message)),
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    });
    await res.body?.cancel();
    if (res.ok) return "sent";
    if (res.status === 404 || res.status === 410) return "gone";
    console.error(JSON.stringify({ level: "error", push: host, status: res.status }));
    return res.status === 429 || res.status >= 500 ? "retry" : "failed";
  } catch (err) {
    console.error(JSON.stringify({ level: "error", push: host, error: String(err) }));
    return "retry";
  }
}

/** Runs every minute: notify people about reminders that are now due. */
export async function sendDueReminders(env: WorkerEnv): Promise<void> {
  if (!vapidKeys(env)) return;
  const now = Date.now();

  // Marked before sending, so two runs at once cannot both send it.
  const claimed = await env.DB.prepare(
    `UPDATE "Reminder" SET "notifiedAt" = ?1 WHERE "id" IN (
       SELECT r."id" FROM "Reminder" r
       JOIN "Note" n ON n."id" = r."noteId"
       JOIN "User" u ON u."id" = n."userId"
       WHERE r."fired" = 0 AND r."notifiedAt" IS NULL
         AND r."remindAt" <= ?1 AND r."remindAt" > ?2 AND n."isTrashed" = 0
         AND EXISTS (SELECT 1 FROM "PushDevice" d
                     WHERE d."userId" = u."id" AND d."tokenVersion" = u."tokenVersion")
       ORDER BY r."remindAt" LIMIT ?3
     ) RETURNING "id"`
  )
    .bind(new Date(now).toISOString(), new Date(now - LATEST_MS).toISOString(), REMINDERS_PER_RUN)
    .all<{ id: number }>();
  if (claimed.results.length === 0) return;

  const { results } = await env.DB.prepare(
    `SELECT r."id", r."message", n."id" AS "noteId", n."title",
            d."endpoint", d."p256dh", d."auth"
     FROM "Reminder" r
     JOIN "Note" n ON n."id" = r."noteId"
     JOIN "User" u ON u."id" = n."userId"
     JOIN "PushDevice" d ON d."userId" = u."id" AND d."tokenVersion" = u."tokenVersion"
     WHERE r."id" IN (SELECT "value" FROM json_each(?))`
  )
    .bind(JSON.stringify(claimed.results.map((r) => r.id)))
    .all<PushDevice & { id: number; message: string; noteId: number; title: string }>();

  const outcomes = await Promise.all(
    results.map(async (row) => ({
      row,
      result: await sendPush(env, row, {
        title: (row.title || "Note reminder").slice(0, 150),
        body: row.message || "Your reminder is due",
        tag: `reminder-${row.id}`,
        noteId: row.noteId,
      }),
    }))
  );

  const reached = new Set(outcomes.filter((o) => o.result === "sent").map((o) => o.row.id));
  const retry = new Set(
    outcomes.filter((o) => o.result === "retry" && !reached.has(o.row.id)).map((o) => o.row.id)
  );
  const gone = new Set(outcomes.filter((o) => o.result === "gone").map((o) => o.row.endpoint));
  await Promise.all([
    retry.size > 0 &&
      env.DB.prepare(
        `UPDATE "Reminder" SET "notifiedAt" = NULL WHERE "id" IN (SELECT "value" FROM json_each(?))`
      )
        .bind(JSON.stringify([...retry]))
        .run(),
    gone.size > 0 &&
      env.DB.prepare(
        `DELETE FROM "PushDevice" WHERE "endpoint" IN (SELECT "value" FROM json_each(?))`
      )
        .bind(JSON.stringify([...gone]))
        .run(),
  ]);
}
