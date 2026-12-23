import {
  createPresignedPutUrl,
  hashPassword,
  randomHex,
  signJwt,
  verifyPassword,
} from "./crypto";
import { verifyGoogleCredential } from "./google";
import {
  buildCorsHeaders,
  getClientIp,
  isAdminEmail,
  json,
  parseJsonBody,
  requireAuth,
  type WorkerEnv,
} from "./http";
import {
  deleteR2Keys,
  getGlobalR2Bytes,
  getHydratedNoteById,
  getUserUsage,
  GLOBAL_R2_CAP_BYTES,
  handleCreateNote,
  handleCreateNoteVersion,
  handleDeleteNote,
  handleDeleteNoteVersion,
  handleDuplicateNote,
  handleEmptyTrash,
  handleListNotes,
  handleListNoteVersions,
  handleNoteStats,
  handleRestoreNote,
  handleRestoreNoteVersion,
  handleTodayNotes,
  handleTrashNote,
  handleUpdateNote,
  hydrateNotes,
  isChunkedPlaceholder,
  MAX_ADMIN_FILE_SIZE_BYTES,
  MAX_FREE_FILE_SIZE_BYTES,
  MAX_USER_STORAGE_BYTES,
  reassembleNoteContent,
} from "./notes";
import {
  MAX_DEVICES_PER_USER,
  parseDevice,
  pushPublicKey,
  sendDueReminders,
  sendPush,
} from "./push";
import {
  REPEATS,
  isTimeZone,
  moveRepeatingReminders,
  upcoming,
  type Repeat,
  type Series,
} from "./repeat";
import {
  isFileLinkValid,
  sendExpiry,
  shareExpiry,
  signFileLink,
  signLinksInText,
  viewExpiry,
} from "./fileLinks";

// Must match wrangler.jsonc, where the other schedule runs every minute.
const HOURLY_CRON = "0 * * * *";

// D1 rows hold at most 2 MB.
const MAX_MODULE_BYTES = 1_500_000;
const DISPOSABLE_EMAIL_DOMAINS = new Set([
  "mailinator.com",
  "guerrillamail.com",
  "guerrillamailblock.com",
  "sharklasers.com",
  "tempmail.com",
  "temp-mail.org",
  "10minutemail.com",
  "yopmail.com",
  "trashmail.com",
  "dispostable.com",
  "getnada.com",
  "maildrop.cc",
  "mohmal.com",
  "fakeinbox.com",
  "throwawaymail.com",
  "burnermail.io",
  "mintemail.com",
  "getairmail.com",
  "mailnesia.com",
  "spamgourmet.com",
  "mytemp.email",
  "emailondeck.com",
]);

async function verifyTurnstileToken(
  secret: string,
  token: string,
  ip: string
): Promise<boolean> {
  try {
    const form = new FormData();
    form.append("secret", secret);
    form.append("response", token);
    if (ip && ip !== "unknown") form.append("remoteip", ip);
    const res = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      { method: "POST", body: form }
    );
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: boolean };
    return Boolean(data.success);
  } catch {
    return false;
  }
}
const ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
];
const INLINE_VIEW_MIME_TYPES = ALLOWED_MIME_TYPES;
const ALLOWED_CLOUD_FILE_MIME_TYPES = [
  ...INLINE_VIEW_MIME_TYPES,
  "text/plain",
  "text/csv",
  "text/markdown",
  "application/json",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/zip",
];

const EXT_TO_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  pdf: "application/pdf",
  txt: "text/plain",
  csv: "text/csv",
  md: "text/markdown",
  markdown: "text/markdown",
  json: "application/json",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  zip: "application/zip",
};

function resolveCloudFileMime(
  rawContentType: string,
  filename: string
): string | null {
  const normalized = rawContentType.split(";")[0].trim().toLowerCase();
  if (normalized === "image/jpg") return "image/jpeg";
  if (normalized && ALLOWED_CLOUD_FILE_MIME_TYPES.includes(normalized)) {
    return normalized;
  }
  if (!normalized || normalized === "application/octet-stream") {
    const ext = filename.split(".").pop()?.toLowerCase() || "";
    const mapped = EXT_TO_MIME[ext];
    if (mapped) return mapped;
  }
  return null;
}

function sanitizeCategory(raw: unknown): string {
  if (typeof raw !== "string") return "general";
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  return cleaned || "general";
}

interface UserFileRow {
  id: number;
  userId: number;
  r2Key: string;
  name: string;
  category: string;
  contentType: string;
  sizeBytes: number;
  createdAt: string;
}

async function formatUserFile(row: UserFileRow, origin: string, env: WorkerEnv) {
  const path = row.r2Key.slice("uploads/".length);
  const secret = getJwtSecret(env);
  const [viewUrl, sendUrl] = await Promise.all([
    signFileLink(origin, path, viewExpiry(), secret),
    signFileLink(origin, path, sendExpiry(), secret),
  ]);
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    contentType: row.contentType,
    sizeBytes: Number(row.sizeBytes ?? 0),
    createdAt: row.createdAt,
    /** The lasting address, which notes and backups keep. It does not open the file. */
    publicUrl: `${origin}/api/uploads/file/${path}`,
    /** Opens the file for a day or two, for this person's own screens. */
    viewUrl,
    /** Opens the file for a week, to send to someone. */
    sendUrl,
  };
}

function getJwtSecret(env: WorkerEnv): string {
  const secret = env.JWT_SECRET?.trim();
  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }
  return secret;
}

function isR2Configured(env: WorkerEnv): boolean {
  const hasEndpointOrAccount = Boolean(env.S3_ENDPOINT || env.R2_ACCOUNT_ID);
  return Boolean(
    hasEndpointOrAccount &&
      env.R2_ACCESS_KEY_ID &&
      env.R2_SECRET_ACCESS_KEY &&
      env.R2_BUCKET_NAME
  );
}

function isValidHexColor(val: unknown): val is string {
  return typeof val === "string" && /^#[0-9a-fA-F]{6}$/.test(val);
}

function isUniqueConstraintError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes("UNIQUE constraint failed");
}

function sanitizeFilename(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "attachment"
  );
}

const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateRecoveryKey(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let raw = "";
  for (let i = 0; i < 16; i++) {
    raw += RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length];
  }
  return `DN-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}`;
}

function normalizeRecoveryKey(input: string): string {
  return input.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

async function checkRateLimit(
  db: D1Database,
  key: string,
  maxRequests: number,
  windowMs: number
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  const now = Date.now();
  const row = await db
    .prepare(`SELECT "count", "resetAt" FROM "RateLimit" WHERE "key" = ?`)
    .bind(key)
    .first<{ count: number; resetAt: number }>();

  if (!row || row.resetAt <= now) {
    await db
      .prepare(
        `INSERT INTO "RateLimit" ("key", "count", "resetAt")
         VALUES (?, 1, ?)
         ON CONFLICT("key") DO UPDATE SET
           "count" = 1,
           "resetAt" = excluded."resetAt"`
      )
      .bind(key, now + windowMs)
      .run();
    return { allowed: true, retryAfterSec: 0 };
  }

  if (row.count >= maxRequests) {
    const retryAfterSec = Math.max(1, Math.ceil((row.resetAt - now) / 1000));
    return { allowed: false, retryAfterSec };
  }

  await db
    .prepare(`UPDATE "RateLimit" SET "count" = "count" + 1 WHERE "key" = ?`)
    .bind(key)
    .run();
  return { allowed: true, retryAfterSec: 0 };
}

/** Limits on creating accounts. Returns the refusal, or null when sign-up may go ahead. */
async function checkSignupRate(
  request: Request,
  env: WorkerEnv,
  cors: Record<string, string>
): Promise<Response | null> {
  const clientIp = getClientIp(request);
  const rlHour = await checkRateLimit(
    env.DB,
    `reg:${clientIp}`,
    3,
    60 * 60 * 1000
  );
  if (!rlHour.allowed) {
    return json(
      { error: "Too many signup attempts. Please try again later." },
      429,
      { ...cors, "Retry-After": String(rlHour.retryAfterSec) }
    );
  }
  const rlDay = await checkRateLimit(
    env.DB,
    `regd:${clientIp}`,
    5,
    24 * 60 * 60 * 1000
  );
  if (!rlDay.allowed) {
    return json(
      { error: "Daily signup limit reached for this network." },
      429,
      { ...cors, "Retry-After": String(rlDay.retryAfterSec) }
    );
  }
  return null;
}

async function checkSignupAllowed(
  inviteCode: unknown,
  env: WorkerEnv,
  cors: Record<string, string>
): Promise<Response | null> {
  if (env.INVITE_CODE && env.INVITE_CODE.trim()) {
    const supplied =
      typeof inviteCode === "string" ? inviteCode.trim() : "";
    if (supplied !== env.INVITE_CODE.trim()) {
      return json(
        { error: "A valid invite code is required to register" },
        403,
        cors
      );
    }
  }

  const maxUsersRaw = env.MAX_TOTAL_USERS ? parseInt(env.MAX_TOTAL_USERS, 10) : 0;
  if (Number.isFinite(maxUsersRaw) && maxUsersRaw > 0) {
    const countRow = await env.DB.prepare(`SELECT COUNT(*) AS "cnt" FROM "User"`)
      .first<{ cnt: number | null }>();
    if (Number(countRow?.cnt ?? 0) >= maxUsersRaw) {
      return json(
        { error: "Public beta capacity reached. Please check back soon." },
        403,
        cors
      );
    }
  }
  return null;
}

interface ShareRow {
  id: number;
  noteId: number;
  userId: number;
  token: string;
  passwordHash: string | null;
  expiresAt: string | null;
  viewCount: number;
  createdAt: string;
  updatedAt: string;
}

async function loadPublicSharedNote(
  db: D1Database,
  storage: R2Bucket | undefined,
  noteId: number
) {
  const row = await db
    .prepare(
      `SELECT "id", "title", "content", "noteDate", "updatedAt", "icon", "coverColor"
       FROM "Note" WHERE "id" = ? AND "isTrashed" = 0`
    )
    .bind(noteId)
    .first<{
      id: number;
      title: string;
      content: string;
      noteDate: string;
      updatedAt: string;
      icon: string | null;
      coverColor: string | null;
    }>();
  if (!row) return null;

  const [fullContent, tagsRes, checklistRes] = await Promise.all([
    reassembleNoteContent(db, storage, row.id, row.content),
    db
      .prepare(
        `SELECT t."name", t."color"
         FROM "NoteTag" nt
         JOIN "Tag" t ON t."id" = nt."tagId"
         WHERE nt."noteId" = ?
         ORDER BY t."name" ASC`
      )
      .bind(row.id)
      .all<{ name: string; color: string }>(),
    db
      .prepare(
        `SELECT "text", "completed"
         FROM "ChecklistItem"
         WHERE "noteId" = ?
         ORDER BY "position" ASC, "id" ASC`
      )
      .bind(row.id)
      .all<{ text: string; completed: number }>(),
  ]);

  return {
    title: row.title,
    content: fullContent,
    noteDate: row.noteDate,
    updatedAt: row.updatedAt,
    icon: row.icon,
    coverColor: row.coverColor,
    tags: tagsRes.results.map((t) => ({ name: t.name, color: t.color })),
    checklistItems: checklistRes.results.map((c) => ({
      text: c.text,
      completed: Boolean(c.completed),
    })),
  };
}

export default {
  async fetch(
    request: Request,
    env: WorkerEnv,
    _ctx: ExecutionContext
  ): Promise<Response> {
    const cors = buildCorsHeaders(request, env);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method.toUpperCase();

    try {
      // Health check
      if (method === "GET" && path === "/api/health") {
        return json(
          { status: "ok", runtime: "cloudflare-workers", timestamp: new Date().toISOString() },
          200,
          cors
        );
      }

      // Public auth config (signup status & invite requirement)
      if (method === "GET" && path === "/api/auth/config") {
        return json(
          {
            publicSignupEnabled: env.PUBLIC_SIGNUP_ENABLED !== "false",
            inviteCodeRequired: Boolean(env.INVITE_CODE && env.INVITE_CODE.trim()),
            turnstileSiteKey: env.TURNSTILE_SITE_KEY?.trim() || null,
            googleClientId: env.GOOGLE_CLIENT_ID?.trim() || null,
            passwordSignupEnabled: env.PASSWORD_SIGNUP_ENABLED === "true",
          },
          200,
          cors
        );
      }

      // Auth: register / login
      if (method === "POST" && path === "/api/auth/register") {
        if (env.PUBLIC_SIGNUP_ENABLED === "false") {
          return json(
            { error: "Public signups are currently paused" },
            403,
            cors
          );
        }
        if (env.PASSWORD_SIGNUP_ENABLED !== "true") {
          return json(
            { error: "Create your account with Google so we can confirm your email" },
            403,
            cors
          );
        }

        const clientIp = getClientIp(request);
        const limited = await checkSignupRate(request, env, cors);
        if (limited) return limited;

        const body = await parseJsonBody<{
          email?: string;
          password?: string;
          inviteCode?: string;
          website?: string;
          formRenderedAt?: number;
          turnstileToken?: string;
        }>(request);

        if (typeof body.website === "string" && body.website.trim().length > 0) {
          return json({ error: "Unable to complete registration" }, 400, cors);
        }

        if (typeof body.formRenderedAt === "number" && Number.isFinite(body.formRenderedAt)) {
          const dwellMs = Date.now() - body.formRenderedAt;
          if (dwellMs >= 0 && dwellMs < 1200) {
            return json(
              { error: "Please take a moment before submitting." },
              400,
              cors
            );
          }
        }

        const turnstileSecret = env.TURNSTILE_SECRET_KEY?.trim();
        if (turnstileSecret) {
          const token =
            typeof body.turnstileToken === "string" ? body.turnstileToken.trim() : "";
          if (!token || !(await verifyTurnstileToken(turnstileSecret, token, clientIp))) {
            return json(
              { error: "Human verification failed. Please try again." },
              403,
              cors
            );
          }
        }

        const refused = await checkSignupAllowed(body.inviteCode, env, cors);
        if (refused) return refused;

        const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
        const password = typeof body.password === "string" ? body.password : "";

        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return json({ error: "Please enter a valid email address" }, 400, cors);
        }
        const emailDomain = email.split("@")[1] || "";
        if (DISPOSABLE_EMAIL_DOMAINS.has(emailDomain)) {
          return json(
            {
              error:
                "Disposable email addresses are not allowed. Please use a personal or work email.",
            },
            400,
            cors
          );
        }
        if (password.length < 6) {
          return json({ error: "Password must be at least 6 characters" }, 400, cors);
        }

        const existing = await env.DB.prepare(`SELECT "id" FROM "User" WHERE "email" = ?`)
          .bind(email)
          .first();
        if (existing) {
          return json({ error: "Email already registered" }, 409, cors);
        }

        const hashed = await hashPassword(password);
        const now = new Date().toISOString();
        const insert = await env.DB.prepare(
          `INSERT INTO "User" ("email", "password", "createdAt") VALUES (?, ?, ?)`
        )
          .bind(email, hashed, now)
          .run();

        const userId = Number(insert.meta.last_row_id);
        const recoveryKey = generateRecoveryKey();
        const recoveryHash = await hashPassword(normalizeRecoveryKey(recoveryKey));
        await env.DB.prepare(
          `INSERT INTO "RecoveryKey" ("userId", "keyHash", "createdAt") VALUES (?, ?, ?)`
        )
          .bind(userId, recoveryHash, now)
          .run();

        const token = await signJwt(
          { userId, email, tokenVersion: 0 },
          getJwtSecret(env)
        );
        return json(
          { user: { id: userId, email, hasPassword: true }, token, recoveryKey },
          201,
          cors
        );
      }

      if (method === "POST" && path === "/api/auth/login") {
        const rl = await checkRateLimit(
          env.DB,
          `login:${getClientIp(request)}`,
          15,
          15 * 60 * 1000
        );
        if (!rl.allowed) {
          return json(
            { error: "Too many login attempts. Please wait a few minutes." },
            429,
            { ...cors, "Retry-After": String(rl.retryAfterSec) }
          );
        }

        const body = await parseJsonBody<{ email?: string; password?: string }>(request);
        const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
        const password = typeof body.password === "string" ? body.password : "";

        if (!email || !password) {
          return json({ error: "Invalid email or password" }, 401, cors);
        }

        const user = await env.DB.prepare(
          `SELECT "id", "email", "password", "tokenVersion" FROM "User" WHERE "email" = ?`
        )
          .bind(email)
          .first<{
            id: number;
            email: string;
            password: string;
            tokenVersion: number;
          }>();

        if (!user || !(await verifyPassword(password, user.password))) {
          return json({ error: "Invalid email or password" }, 401, cors);
        }

        const token = await signJwt(
          { userId: user.id, email: user.email, tokenVersion: user.tokenVersion },
          getJwtSecret(env)
        );
        return json(
          { user: { id: user.id, email: user.email, hasPassword: true }, token },
          200,
          cors
        );
      }

      if (method === "POST" && path === "/api/auth/google") {
        const body = await parseJsonBody<{ credential?: unknown; inviteCode?: unknown }>(
          request
        );
        const google = await verifyGoogleCredential(body.credential, env);
        if (!google) {
          return json({ error: "Google sign-in failed. Please try again." }, 401, cors);
        }

        const user = await env.DB.prepare(
          `SELECT "id", "email", "password", "tokenVersion", "googleSub" FROM "User"
           WHERE "googleSub" = ? OR "email" = ?
           ORDER BY "googleSub" = ? DESC LIMIT 1`
        )
          .bind(google.sub, google.email, google.sub)
          .first<{
            id: number;
            email: string;
            password: string;
            tokenVersion: number;
            googleSub: string | null;
          }>();

        if (user) {
          if (user.googleSub !== google.sub) {
            // Same email, not linked yet. Link only when Google runs the mailbox:
            // other addresses may have changed hands since Google checked them.
            if (user.googleSub || !google.ownsMailbox) {
              return json(
                { error: "This email already has an account. Sign in with your password." },
                409,
                cors
              );
            }
            await env.DB.prepare(`UPDATE "User" SET "googleSub" = ? WHERE "id" = ?`)
              .bind(google.sub, user.id)
              .run();
          }
          const token = await signJwt(
            { userId: user.id, email: user.email, tokenVersion: user.tokenVersion },
            getJwtSecret(env)
          );
          return json(
            {
              user: { id: user.id, email: user.email, hasPassword: Boolean(user.password) },
              token,
            },
            200,
            cors
          );
        }

        if (env.PUBLIC_SIGNUP_ENABLED === "false") {
          return json({ error: "Public signups are currently paused" }, 403, cors);
        }
        const refused =
          (await checkSignupAllowed(body.inviteCode, env, cors)) ??
          (await checkSignupRate(request, env, cors));
        if (refused) return refused;

        // An empty password never verifies, so this account can only use Google.
        const insert = await env.DB.prepare(
          `INSERT INTO "User" ("email", "password", "createdAt", "googleSub") VALUES (?, '', ?, ?)`
        )
          .bind(google.email, new Date().toISOString(), google.sub)
          .run();
        const userId = Number(insert.meta.last_row_id);
        const token = await signJwt(
          { userId, email: google.email, tokenVersion: 0 },
          getJwtSecret(env)
        );
        return json(
          { user: { id: userId, email: google.email, hasPassword: false }, token },
          201,
          cors
        );
      }

      if (method === "POST" && path === "/api/auth/reset-with-recovery-key") {
        const ipRl = await checkRateLimit(
          env.DB,
          `reset-ip:${getClientIp(request)}`,
          5,
          15 * 60 * 1000
        );
        if (!ipRl.allowed) {
          return json(
            { error: "Too many reset attempts. Please wait a few minutes." },
            429,
            { ...cors, "Retry-After": String(ipRl.retryAfterSec) }
          );
        }

        const body = await parseJsonBody<{
          email?: string;
          recoveryKey?: string;
          newPassword?: string;
        }>(request);
        const email =
          typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
        const normalizedKey =
          typeof body.recoveryKey === "string"
            ? normalizeRecoveryKey(body.recoveryKey)
            : "";
        const newPassword =
          typeof body.newPassword === "string" ? body.newPassword : "";

        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return json({ error: "Please enter a valid email address" }, 400, cors);
        }
        if (normalizedKey.length < 12) {
          return json({ error: "Please enter your valid Recovery Key" }, 400, cors);
        }
        if (newPassword.length < 6) {
          return json(
            { error: "New password must be at least 6 characters" },
            400,
            cors
          );
        }

        const emailRl = await checkRateLimit(
          env.DB,
          `reset-email:${email}`,
          5,
          15 * 60 * 1000
        );
        if (!emailRl.allowed) {
          return json(
            { error: "Too many reset attempts for this email. Try again later." },
            429,
            { ...cors, "Retry-After": String(emailRl.retryAfterSec) }
          );
        }

        const user = await env.DB.prepare(
          `SELECT "id" FROM "User" WHERE "email" = ?`
        )
          .bind(email)
          .first<{ id: number }>();
        const rec = user
          ? await env.DB.prepare(
              `SELECT "keyHash" FROM "RecoveryKey" WHERE "userId" = ?`
            )
              .bind(user.id)
              .first<{ keyHash: string }>()
          : null;

        if (
          !user ||
          !rec ||
          !(await verifyPassword(normalizedKey, rec.keyHash))
        ) {
          return json(
            { error: "Invalid email or recovery key" },
            401,
            cors
          );
        }

        const nextPasswordHash = await hashPassword(newPassword);
        const nextRecoveryKey = generateRecoveryKey();
        const nextKeyHash = await hashPassword(
          normalizeRecoveryKey(nextRecoveryKey)
        );
        const now = new Date().toISOString();

        await Promise.all([
          env.DB.prepare(
            `UPDATE "User" SET "password" = ?, "tokenVersion" = "tokenVersion" + 1 WHERE "id" = ?`
          )
            .bind(nextPasswordHash, user.id)
            .run(),
          env.DB.prepare(
            `UPDATE "RecoveryKey" SET "keyHash" = ?, "createdAt" = ? WHERE "userId" = ?`
          )
            .bind(nextKeyHash, now, user.id)
            .run(),
        ]);

        return json({ reset: true, recoveryKey: nextRecoveryKey }, 200, cors);
      }

      // Uploaded files: opened with a signed link, or by their owner
      const uploadFileMatch =
        /^\/api\/uploads\/file\/(\d+)\/([a-z0-9._-]{1,140})$/.exec(path);
      if (uploadFileMatch && method === "GET") {
        if (!env.STORAGE) {
          return json({ error: "Not found" }, 404, cors);
        }
        const uid = uploadFileMatch[1];
        const fname = uploadFileMatch[2];
        if (fname.includes("..")) {
          return json({ error: "Not found" }, 404, cors);
        }
        const allowed =
          (await isFileLinkValid(
            `${uid}/${fname}`,
            url.searchParams.get("k"),
            getJwtSecret(env)
          )) || String((await requireAuth(request, env))?.userId) === uid;
        if (!allowed) {
          return json(
            { error: "This file is private, or the link to it has expired." },
            403,
            { ...cors, "Cache-Control": "no-store" }
          );
        }

        const r2Key = `uploads/${uid}/${fname}`;
        const obj = await env.STORAGE.get(r2Key);
        if (!obj) {
          return json({ error: "Not found" }, 404, cors);
        }

        const ifNoneMatch = request.headers.get("If-None-Match");
        if (ifNoneMatch && obj.httpEtag && ifNoneMatch === obj.httpEtag) {
          return new Response(null, {
            status: 304,
            headers: {
              ETag: obj.httpEtag,
              "Cache-Control": "private, max-age=86400",
              ...cors,
            },
          });
        }

        const rawMime = (obj.httpMetadata?.contentType || "")
          .split(";")[0]
          .trim()
          .toLowerCase();
        const forceDownload = url.searchParams.get("download") === "1";
        const isInlineAllowed = INLINE_VIEW_MIME_TYPES.includes(rawMime);
        const isKnownAllowed = ALLOWED_CLOUD_FILE_MIME_TYPES.includes(rawMime);
        const contentType = isKnownAllowed ? rawMime : "application/octet-stream";

        const headers: Record<string, string> = {
          "Content-Type": contentType,
          "Cache-Control": "private, max-age=86400",
          "Referrer-Policy": "no-referrer",
          "X-Content-Type-Options": "nosniff",
          "Cross-Origin-Resource-Policy": "cross-origin",
          ...cors,
        };
        if (obj.httpEtag) {
          headers["ETag"] = obj.httpEtag;
        }
        if (forceDownload || !isInlineAllowed) {
          const safeDownloadName = fname.replace(/^\d+-[a-f0-9]+-/, "") || fname;
          headers["Content-Disposition"] =
            `attachment; filename="${safeDownloadName.replace(/"/g, "")}"`;
        }

        return new Response(obj.body, { status: 200, headers });
      }

      // Public read-only shared notes & HTML documents
      const publicShareMatch = /^\/api\/public\/share\/([a-f0-9]{16,48})$/.exec(path);
      if (publicShareMatch && method === "GET") {
        const token = publicShareMatch[1];
        const share = await env.DB.prepare(
          `SELECT s."id", s."noteId", s."userId", s."token", s."passwordHash", s."expiresAt", s."viewCount", s."createdAt",
                  n."title", n."icon"
           FROM "NoteShare" s
           INNER JOIN "Note" n ON n."id" = s."noteId"
           WHERE s."token" = ? AND n."isTrashed" = 0`
        )
          .bind(token)
          .first<{
            id: number;
            noteId: number;
            userId: number;
            token: string;
            passwordHash: string | null;
            expiresAt: string | null;
            viewCount: number;
            createdAt: string;
            title: string;
            icon: string | null;
          }>();

        if (!share) {
          return json({ error: "Shared link not found or revoked" }, 404, cors);
        }
        if (share.expiresAt && new Date(share.expiresAt).getTime() <= Date.now()) {
          return json({ error: "This shared link has expired" }, 410, cors);
        }
        if (share.passwordHash) {
          return json(
            {
              requiresPassword: true,
              title: share.title,
              icon: share.icon,
              expiresAt: share.expiresAt,
            },
            200,
            cors
          );
        }

        const note = await loadPublicSharedNote(env.DB, env.STORAGE, share.noteId);
        if (!note) {
          return json({ error: "Shared note is no longer available" }, 404, cors);
        }
        note.content = await signLinksInText(
          note.content,
          share.userId,
          url.origin,
          shareExpiry(share.expiresAt),
          getJwtSecret(env)
        );

        await env.DB.prepare(
          `UPDATE "NoteShare" SET "viewCount" = "viewCount" + 1 WHERE "id" = ?`
        )
          .bind(share.id)
          .run();

        return json(
          {
            requiresPassword: false,
            note,
            share: {
              expiresAt: share.expiresAt,
              viewCount: Number(share.viewCount ?? 0) + 1,
              createdAt: share.createdAt,
            },
          },
          200,
          cors
        );
      }

      const publicShareUnlockMatch =
        /^\/api\/public\/share\/([a-f0-9]{16,48})\/unlock$/.exec(path);
      if (publicShareUnlockMatch && method === "POST") {
        const token = publicShareUnlockMatch[1];
        const rl = await checkRateLimit(
          env.DB,
          `share-unlock:${getClientIp(request)}:${token}`,
          10,
          15 * 60 * 1000
        );
        if (!rl.allowed) {
          return json(
            { error: "Too many password attempts. Please wait a few minutes." },
            429,
            { ...cors, "Retry-After": String(rl.retryAfterSec) }
          );
        }

        const share = await env.DB.prepare(
          `SELECT s."id", s."noteId", s."userId", s."passwordHash", s."expiresAt", s."viewCount", s."createdAt"
           FROM "NoteShare" s
           INNER JOIN "Note" n ON n."id" = s."noteId"
           WHERE s."token" = ? AND n."isTrashed" = 0`
        )
          .bind(token)
          .first<{
            id: number;
            noteId: number;
            userId: number;
            passwordHash: string | null;
            expiresAt: string | null;
            viewCount: number;
            createdAt: string;
          }>();

        if (!share) {
          return json({ error: "Shared link not found or revoked" }, 404, cors);
        }
        if (share.expiresAt && new Date(share.expiresAt).getTime() <= Date.now()) {
          return json({ error: "This shared link has expired" }, 410, cors);
        }

        const body = await parseJsonBody<{ password?: string }>(request);
        const password = typeof body.password === "string" ? body.password : "";
        if (share.passwordHash) {
          if (!password || !(await verifyPassword(password, share.passwordHash))) {
            return json({ error: "Incorrect password" }, 401, cors);
          }
        }

        const note = await loadPublicSharedNote(env.DB, env.STORAGE, share.noteId);
        if (!note) {
          return json({ error: "Shared note is no longer available" }, 404, cors);
        }
        note.content = await signLinksInText(
          note.content,
          share.userId,
          url.origin,
          shareExpiry(share.expiresAt),
          getJwtSecret(env)
        );

        await env.DB.prepare(
          `UPDATE "NoteShare" SET "viewCount" = "viewCount" + 1 WHERE "id" = ?`
        )
          .bind(share.id)
          .run();

        return json(
          {
            requiresPassword: false,
            note,
            share: {
              expiresAt: share.expiresAt,
              viewCount: Number(share.viewCount ?? 0) + 1,
              createdAt: share.createdAt,
            },
          },
          200,
          cors
        );
      }

      // All routes below require JWT auth
      const auth = await requireAuth(request, env);
      if (!auth) {
        return json({ error: "Unauthorized" }, 401, cors);
      }
      const userId = auth.userId;
      const isAdmin = isAdminEmail(auth.email, env);
      const userMaxFileBytes = isAdmin
        ? MAX_ADMIN_FILE_SIZE_BYTES
        : MAX_FREE_FILE_SIZE_BYTES;
      const userMaxFileLabel = isAdmin ? "10 MB" : "2 MB";

      // Auth: verify / password / account / export
      if (method === "GET" && path === "/api/auth/verify") {
        const user = await env.DB.prepare(
          `SELECT "id", "email", "createdAt", "password" <> '' AS "hasPassword"
           FROM "User" WHERE "id" = ?`
        )
          .bind(userId)
          .first<{ id: number; email: string; createdAt: string; hasPassword: number }>();
        if (!user) {
          return json({ error: "User not found" }, 401, cors);
        }
        return json(
          {
            authenticated: true,
            userId: user.id,
            user: { ...user, hasPassword: Boolean(user.hasPassword) },
          },
          200,
          cors
        );
      }

      if (method === "PATCH" && path === "/api/auth/password") {
        const body = await parseJsonBody<{
          currentPassword?: string;
          newPassword?: string;
        }>(request);
        const currentPassword =
          typeof body.currentPassword === "string" ? body.currentPassword : "";
        const newPassword =
          typeof body.newPassword === "string" ? body.newPassword : "";

        if (!currentPassword || newPassword.length < 6) {
          return json(
            { error: "New password must be at least 6 characters" },
            400,
            cors
          );
        }

        const user = await env.DB.prepare(
          `SELECT "id", "password" FROM "User" WHERE "id" = ?`
        )
          .bind(userId)
          .first<{ id: number; password: string }>();
        if (!user || !(await verifyPassword(currentPassword, user.password))) {
          // 403, not 401: the app treats 401 as "signed out".
          return json({ error: "Current password is incorrect" }, 403, cors);
        }

        const hashed = await hashPassword(newPassword);
        const updated = await env.DB.prepare(
          `UPDATE "User" SET "password" = ?, "tokenVersion" = "tokenVersion" + 1
           WHERE "id" = ? RETURNING "tokenVersion"`
        )
          .bind(hashed, userId)
          .first<{ tokenVersion: number }>();
        if (!updated) return json({ error: "User not found" }, 401, cors);
        // Every other login just ended; this device continues with a new token.
        const token = await signJwt(
          { userId, email: auth.email, tokenVersion: updated.tokenVersion },
          getJwtSecret(env)
        );
        return json({ updated: true, token }, 200, cors);
      }

      if (method === "GET" && path === "/api/auth/recovery-key") {
        const rec = await env.DB.prepare(
          `SELECT "createdAt" FROM "RecoveryKey" WHERE "userId" = ?`
        )
          .bind(userId)
          .first<{ createdAt: string }>();
        return json(
          { configured: Boolean(rec), createdAt: rec?.createdAt ?? null },
          200,
          cors
        );
      }

      if (method === "POST" && path === "/api/auth/recovery-key/regenerate") {
        const body = await parseJsonBody<{ password?: string }>(request);
        const password = typeof body.password === "string" ? body.password : "";
        if (!password) {
          return json({ error: "Password confirmation is required" }, 400, cors);
        }

        const user = await env.DB.prepare(
          `SELECT "id", "password" FROM "User" WHERE "id" = ?`
        )
          .bind(userId)
          .first<{ id: number; password: string }>();
        if (!user || !(await verifyPassword(password, user.password))) {
          return json({ error: "Incorrect password" }, 403, cors);
        }

        const recoveryKey = generateRecoveryKey();
        const keyHash = await hashPassword(normalizeRecoveryKey(recoveryKey));
        const now = new Date().toISOString();
        await env.DB.prepare(
          `INSERT INTO "RecoveryKey" ("userId", "keyHash", "createdAt")
           VALUES (?, ?, ?)
           ON CONFLICT("userId") DO UPDATE SET
             "keyHash" = excluded."keyHash",
             "createdAt" = excluded."createdAt"`
        )
          .bind(userId, keyHash, now)
          .run();

        return json({ recoveryKey, createdAt: now }, 200, cors);
      }

      if (method === "DELETE" && path === "/api/auth/account") {
        const body = await parseJsonBody<{
          password?: string;
          googleCredential?: unknown;
        }>(request);
        const password = typeof body.password === "string" ? body.password : "";
        const user = await env.DB.prepare(
          `SELECT "id", "password", "googleSub" FROM "User" WHERE "id" = ?`
        )
          .bind(userId)
          .first<{ id: number; password: string; googleSub: string | null }>();
        let confirmed = false;
        if (user && body.googleCredential !== undefined) {
          const google = await verifyGoogleCredential(body.googleCredential, env);
          confirmed =
            google !== null &&
            google.sub === user.googleSub &&
            google.issuedAt > Date.now() / 1000 - 5 * 60;
        } else if (user) {
          confirmed = await verifyPassword(password, user.password);
        }
        if (!confirmed) {
          return json(
            {
              error:
                body.googleCredential !== undefined
                  ? "Confirm with the Google account you sign in with"
                  : "Incorrect password",
            },
            403,
            cors
          );
        }

        const r2Rows = env.STORAGE
          ? await env.DB.prepare(`SELECT "key" FROM "R2Object" WHERE "userId" = ?`)
              .bind(userId)
              .all<{ key: string }>()
          : { results: [] as Array<{ key: string }> };

        await env.DB.prepare(`DELETE FROM "User" WHERE "id" = ?`)
          .bind(userId)
          .run();

        if (r2Rows.results.length > 0) {
          await deleteR2Keys(
            env.STORAGE,
            r2Rows.results.map((r) => r.key)
          );
        }
        return json({ deleted: true }, 200, cors);
      }

      if (method === "GET" && path === "/api/auth/usage") {
        return json(await getUserUsage(env.DB, userId, isAdmin), 200, cors);
      }

      if (method === "GET" && path === "/api/auth/export") {
        const [user, foldersRes, tagsRes, notesRes, modulesRes] = await Promise.all([
          env.DB.prepare(`SELECT "id", "email", "createdAt" FROM "User" WHERE "id" = ?`)
            .bind(userId)
            .first(),
          env.DB.prepare(
            `SELECT * FROM "Folder" WHERE "userId" = ? ORDER BY "position" ASC, "name" ASC`
          )
            .bind(userId)
            .all(),
          env.DB.prepare(`SELECT * FROM "Tag" WHERE "userId" = ? ORDER BY "name" ASC`)
            .bind(userId)
            .all(),
          env.DB.prepare(
            `SELECT * FROM "Note" WHERE "userId" = ? ORDER BY "updatedAt" DESC`
          )
            .bind(userId)
            .all(),
          env.DB.prepare(
            `SELECT "moduleKey", "data", "updatedAt" FROM "WorkspaceModule" WHERE "userId" = ?`
          )
            .bind(userId)
            .all(),
        ]);

        if (!user) return json({ error: "User not found" }, 404, cors);

        const hydratedNotes = await hydrateNotes(
          env.DB,
          notesRes.results as unknown as Parameters<typeof hydrateNotes>[1]
        );

        let cumulativeBytes = 0;
        const EXPORT_REASSEMBLE_BUDGET = 25 * 1024 * 1024;
        for (const note of hydratedNotes) {
          if (
            isChunkedPlaceholder(note.content) &&
            cumulativeBytes < EXPORT_REASSEMBLE_BUDGET
          ) {
            const full = await reassembleNoteContent(
              env.DB,
              env.STORAGE,
              note.id,
              note.content
            );
            if (cumulativeBytes + full.length <= EXPORT_REASSEMBLE_BUDGET) {
              note.content = full;
              cumulativeBytes += full.length;
            }
          }
        }

        return json(
          {
            exportedAt: new Date().toISOString(),
            version: "1.0",
            user,
            folders: foldersRes.results,
            tags: tagsRes.results,
            notes: hydratedNotes,
            workspaceModules: modulesRes.results,
          },
          200,
          cors
        );
      }

      // Notes routes
      if (path === "/api/notes/stats" && method === "GET") {
        return handleNoteStats(env.DB, userId, url, cors);
      }
      if (path === "/api/notes/today" && method === "GET") {
        return handleTodayNotes(env.DB, userId, url, cors);
      }
      if (path === "/api/notes/trash" && method === "DELETE") {
        return handleEmptyTrash(env.DB, env.STORAGE, userId, cors);
      }
      if (path === "/api/notes") {
        if (method === "GET") return handleListNotes(env.DB, userId, url, cors);
        if (method === "POST") {
          const body = await parseJsonBody(request);
          return handleCreateNote(env.DB, env.STORAGE, userId, body, cors, isAdmin);
        }
      }

      const noteShareMatch = /^\/api\/notes\/(\d+)\/share$/.exec(path);
      if (noteShareMatch) {
        const noteId = parseInt(noteShareMatch[1], 10);
        const noteRow = await env.DB.prepare(
          `SELECT "id", "isTrashed" FROM "Note" WHERE "id" = ? AND "userId" = ?`
        )
          .bind(noteId, userId)
          .first<{ id: number; isTrashed: number }>();
        if (!noteRow) {
          return json({ error: "Note not found" }, 404, cors);
        }

        if (method === "GET") {
          const share = await env.DB.prepare(
            `SELECT * FROM "NoteShare" WHERE "noteId" = ? AND "userId" = ?`
          )
            .bind(noteId, userId)
            .first<ShareRow>();
          if (!share) {
            return json({ shared: false }, 200, cors);
          }
          return json(
            {
              shared: true,
              token: share.token,
              hasPassword: Boolean(share.passwordHash),
              expiresAt: share.expiresAt,
              viewCount: Number(share.viewCount ?? 0),
              createdAt: share.createdAt,
              updatedAt: share.updatedAt,
            },
            200,
            cors
          );
        }

        if (method === "POST") {
          if (noteRow.isTrashed === 1) {
            return json(
              { error: "Restore this note from Trash before sharing" },
              400,
              cors
            );
          }
          const body = await parseJsonBody<{
            password?: string | null;
            expiresInDays?: number | null;
            regenerate?: boolean;
          }>(request);

          const existing = await env.DB.prepare(
            `SELECT * FROM "NoteShare" WHERE "noteId" = ? AND "userId" = ?`
          )
            .bind(noteId, userId)
            .first<ShareRow>();

          let nextExpiresAt: string | null = existing?.expiresAt ?? null;
          if (body.expiresInDays === null) {
            nextExpiresAt = null;
          } else if (typeof body.expiresInDays === "number" && Number.isFinite(body.expiresInDays) && body.expiresInDays > 0) {
            const days = Math.min(365, Math.max(1, Math.round(body.expiresInDays)));
            nextExpiresAt = new Date(Date.now() + days * 86_400_000).toISOString();
          }

          let nextPasswordHash: string | null = existing?.passwordHash ?? null;
          if (body.password === null || body.password === "") {
            nextPasswordHash = null;
          } else if (typeof body.password === "string") {
            if (body.password.length < 4) {
              return json(
                { error: "Share password must be at least 4 characters" },
                400,
                cors
              );
            }
            nextPasswordHash = await hashPassword(body.password);
          }

          const nextToken =
            existing && !body.regenerate ? existing.token : randomHex(12);
          const now = new Date().toISOString();

          if (existing) {
            await env.DB.prepare(
              `UPDATE "NoteShare"
               SET "token" = ?, "passwordHash" = ?, "expiresAt" = ?, "updatedAt" = ?
               WHERE "id" = ? AND "userId" = ?`
            )
              .bind(nextToken, nextPasswordHash, nextExpiresAt, now, existing.id, userId)
              .run();
            return json(
              {
                shared: true,
                token: nextToken,
                hasPassword: Boolean(nextPasswordHash),
                expiresAt: nextExpiresAt,
                viewCount: Number(existing.viewCount ?? 0),
                createdAt: existing.createdAt,
                updatedAt: now,
              },
              200,
              cors
            );
          }

          await env.DB.prepare(
            `INSERT INTO "NoteShare" ("noteId", "userId", "token", "passwordHash", "expiresAt", "viewCount", "createdAt", "updatedAt")
             VALUES (?, ?, ?, ?, ?, 0, ?, ?)`
          )
            .bind(noteId, userId, nextToken, nextPasswordHash, nextExpiresAt, now, now)
            .run();

          return json(
            {
              shared: true,
              token: nextToken,
              hasPassword: Boolean(nextPasswordHash),
              expiresAt: nextExpiresAt,
              viewCount: 0,
              createdAt: now,
              updatedAt: now,
            },
            200,
            cors
          );
        }

        if (method === "DELETE") {
          await env.DB.prepare(
            `DELETE FROM "NoteShare" WHERE "noteId" = ? AND "userId" = ?`
          )
            .bind(noteId, userId)
            .run();
          return json({ shared: false }, 200, cors);
        }
      }

      const noteVersionsMatch = /^\/api\/notes\/(\d+)\/versions$/.exec(path);
      if (noteVersionsMatch) {
        const noteId = parseInt(noteVersionsMatch[1], 10);
        if (method === "GET") {
          return handleListNoteVersions(env.DB, userId, noteId, cors);
        }
        if (method === "POST") {
          const body = await parseJsonBody(request);
          return handleCreateNoteVersion(env.DB, userId, noteId, body, cors);
        }
      }

      const noteVersionRestoreMatch =
        /^\/api\/notes\/(\d+)\/versions\/(\d+)\/restore$/.exec(path);
      if (noteVersionRestoreMatch && method === "POST") {
        const noteId = parseInt(noteVersionRestoreMatch[1], 10);
        const versionId = parseInt(noteVersionRestoreMatch[2], 10);
        return handleRestoreNoteVersion(
          env.DB,
          env.STORAGE,
          userId,
          noteId,
          versionId,
          cors
        );
      }

      const noteVersionIdMatch =
        /^\/api\/notes\/(\d+)\/versions\/(\d+)$/.exec(path);
      if (noteVersionIdMatch && method === "DELETE") {
        const noteId = parseInt(noteVersionIdMatch[1], 10);
        const versionId = parseInt(noteVersionIdMatch[2], 10);
        return handleDeleteNoteVersion(env.DB, userId, noteId, versionId, cors);
      }

      const noteActionMatch = /^\/api\/notes\/(\d+)\/(duplicate|trash|restore)$/.exec(path);
      if (noteActionMatch && method === "POST") {
        const noteId = parseInt(noteActionMatch[1], 10);
        const action = noteActionMatch[2];
        if (action === "duplicate")
          return handleDuplicateNote(env.DB, env.STORAGE, userId, noteId, cors, isAdmin);
        if (action === "trash")
          return handleTrashNote(env.DB, env.STORAGE, userId, noteId, cors);
        if (action === "restore")
          return handleRestoreNote(env.DB, env.STORAGE, userId, noteId, cors);
      }

      const noteIdMatch = /^\/api\/notes\/(\d+)$/.exec(path);
      if (noteIdMatch) {
        const noteId = parseInt(noteIdMatch[1], 10);
        if (method === "GET") {
          const note = await getHydratedNoteById(env.DB, env.STORAGE, userId, noteId);
          return note
            ? json(note, 200, cors)
            : json({ error: "Note not found" }, 404, cors);
        }
        if (method === "PATCH") {
          const body = await parseJsonBody(request);
          return handleUpdateNote(env.DB, env.STORAGE, userId, noteId, body, cors, isAdmin);
        }
        if (method === "DELETE") {
          return handleDeleteNote(env.DB, env.STORAGE, userId, noteId, cors);
        }
      }

      // Folders routes
      if (path === "/api/folders") {
        if (method === "GET") {
          const res = await env.DB.prepare(
            `SELECT f.*, COUNT(n."id") AS "noteCount"
             FROM "Folder" f
             LEFT JOIN "Note" n ON n."folderId" = f."id" AND n."isTrashed" = 0 AND n."isArchived" = 0
             WHERE f."userId" = ?
             GROUP BY f."id"
             ORDER BY f."position" ASC, f."name" ASC`
          )
            .bind(userId)
            .all();
          return json(
            res.results.map((r) => ({ ...r, noteCount: Number(r.noteCount ?? 0) })),
            200,
            cors
          );
        }
        if (method === "POST") {
          const body = await parseJsonBody<{
            name?: string;
            icon?: string;
            color?: string;
            position?: number;
          }>(request);
          const name = typeof body.name === "string" ? body.name.trim().slice(0, 60) : "";
          if (!name) return json({ error: "Notebook name is required" }, 400, cors);
          const icon =
            typeof body.icon === "string" && body.icon.trim()
              ? body.icon.trim().slice(0, 16)
              : "📁";
          const color = isValidHexColor(body.color) ? body.color : "#6366f1";
          const position = typeof body.position === "number" ? body.position : 0;
          const now = new Date().toISOString();

          const insert = await env.DB.prepare(
            `INSERT INTO "Folder" ("name", "icon", "color", "position", "userId", "createdAt", "updatedAt")
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          )
            .bind(name, icon, color, position, userId, now, now)
            .run();

          const created = await env.DB.prepare(`SELECT * FROM "Folder" WHERE "id" = ?`)
            .bind(Number(insert.meta.last_row_id))
            .first();
          return json({ ...created, noteCount: 0 }, 201, cors);
        }
      }

      const folderIdMatch = /^\/api\/folders\/(\d+)$/.exec(path);
      if (folderIdMatch) {
        const folderId = parseInt(folderIdMatch[1], 10);
        if (method === "PATCH") {
          const existing = await env.DB.prepare(
            `SELECT * FROM "Folder" WHERE "id" = ? AND "userId" = ?`
          )
            .bind(folderId, userId)
            .first();
          if (!existing) return json({ error: "Folder not found" }, 404, cors);

          const body = await parseJsonBody<Record<string, unknown>>(request);
          const sets: string[] = [];
          const binds: unknown[] = [];

          if (typeof body.name === "string" && body.name.trim()) {
            sets.push(`"name" = ?`);
            binds.push(body.name.trim().slice(0, 60));
          }
          if (typeof body.icon === "string" && body.icon.trim()) {
            sets.push(`"icon" = ?`);
            binds.push(body.icon.trim().slice(0, 16));
          }
          if (isValidHexColor(body.color)) {
            sets.push(`"color" = ?`);
            binds.push(body.color);
          }
          if (typeof body.position === "number") {
            sets.push(`"position" = ?`);
            binds.push(body.position);
          }
          sets.push(`"updatedAt" = ?`);
          binds.push(new Date().toISOString(), folderId, userId);

          await env.DB.prepare(
            `UPDATE "Folder" SET ${sets.join(", ")} WHERE "id" = ? AND "userId" = ?`
          )
            .bind(...binds)
            .run();

          const updated = await env.DB.prepare(
            `SELECT f.*, COUNT(n."id") AS "noteCount"
             FROM "Folder" f
             LEFT JOIN "Note" n ON n."folderId" = f."id" AND n."isTrashed" = 0 AND n."isArchived" = 0
             WHERE f."id" = ?
             GROUP BY f."id"`
          )
            .bind(folderId)
            .first();
          return json(
            { ...updated, noteCount: Number(updated?.noteCount ?? 0) },
            200,
            cors
          );
        }
        if (method === "DELETE") {
          const res = await env.DB.prepare(
            `DELETE FROM "Folder" WHERE "id" = ? AND "userId" = ?`
          )
            .bind(folderId, userId)
            .run();
          if (!res.meta.changes) {
            return json({ error: "Folder not found" }, 404, cors);
          }
          return json(null, 204, cors);
        }
      }

      // Tags routes
      if (path === "/api/tags") {
        if (method === "GET") {
          const res = await env.DB.prepare(
            `SELECT t.*, COUNT(CASE WHEN n."id" IS NOT NULL AND n."isTrashed" = 0 THEN 1 END) AS "noteCount"
             FROM "Tag" t
             LEFT JOIN "NoteTag" nt ON nt."tagId" = t."id"
             LEFT JOIN "Note" n ON n."id" = nt."noteId"
             WHERE t."userId" = ?
             GROUP BY t."id"
             ORDER BY t."name" ASC`
          )
            .bind(userId)
            .all();
          return json(
            res.results.map((r) => ({ ...r, noteCount: Number(r.noteCount ?? 0) })),
            200,
            cors
          );
        }
        if (method === "POST") {
          const body = await parseJsonBody<{ name?: string; color?: string }>(request);
          const name = typeof body.name === "string" ? body.name.trim().slice(0, 40) : "";
          if (!name) return json({ error: "Tag name is required" }, 400, cors);
          const color = isValidHexColor(body.color) ? body.color : "#6366f1";

          const insert = await env.DB.prepare(
            `INSERT INTO "Tag" ("name", "color", "userId") VALUES (?, ?, ?)`
          )
            .bind(name, color, userId)
            .run();
          const created = await env.DB.prepare(`SELECT * FROM "Tag" WHERE "id" = ?`)
            .bind(Number(insert.meta.last_row_id))
            .first();
          return json({ ...created, noteCount: 0 }, 201, cors);
        }
      }

      const tagIdMatch = /^\/api\/tags\/(\d+)$/.exec(path);
      if (tagIdMatch) {
        const tagId = parseInt(tagIdMatch[1], 10);
        if (method === "PATCH") {
          const existing = await env.DB.prepare(
            `SELECT * FROM "Tag" WHERE "id" = ? AND "userId" = ?`
          )
            .bind(tagId, userId)
            .first();
          if (!existing) return json({ error: "Tag not found" }, 404, cors);

          const body = await parseJsonBody<{ name?: string; color?: string }>(request);
          const sets: string[] = [];
          const binds: unknown[] = [];
          if (typeof body.name === "string" && body.name.trim()) {
            sets.push(`"name" = ?`);
            binds.push(body.name.trim().slice(0, 40));
          }
          if (isValidHexColor(body.color)) {
            sets.push(`"color" = ?`);
            binds.push(body.color);
          }
          if (sets.length > 0) {
            binds.push(tagId, userId);
            await env.DB.prepare(
              `UPDATE "Tag" SET ${sets.join(", ")} WHERE "id" = ? AND "userId" = ?`
            )
              .bind(...binds)
              .run();
          }
          const updated = await env.DB.prepare(`SELECT * FROM "Tag" WHERE "id" = ?`)
            .bind(tagId)
            .first();
          return json(updated, 200, cors);
        }
        if (method === "DELETE") {
          const res = await env.DB.prepare(
            `DELETE FROM "Tag" WHERE "id" = ? AND "userId" = ?`
          )
            .bind(tagId, userId)
            .run();
          if (!res.meta.changes) return json({ error: "Tag not found" }, 404, cors);
          return json(null, 204, cors);
        }
      }

      // Reminders routes
      if (path === "/api/reminders" && method === "GET") {
        const res = await env.DB.prepare(
          `SELECT r.*, n."id" AS "note_id", n."title" AS "note_title", n."icon" AS "note_icon"
           FROM "Reminder" r
           JOIN "Note" n ON n."id" = r."noteId"
           WHERE n."userId" = ? AND n."isTrashed" = 0 AND r."fired" = 0
           ORDER BY r."remindAt" ASC`
        )
          .bind(userId)
          .all<Record<string, unknown>>();
        return json(
          res.results.map((r) => ({
            id: r.id,
            noteId: r.noteId,
            remindAt: r.remindAt,
            message: r.message,
            repeat: r.repeat,
            repeatFrom: r.repeatFrom,
            fired: Boolean(r.fired),
            createdAt: r.createdAt,
            note: { id: r.note_id, title: r.note_title, icon: r.note_icon },
          })),
          200,
          cors
        );
      }

      if (path === "/api/reminders/due" && method === "GET") {
        const now = new Date().toISOString();
        const res = await env.DB.prepare(
          `SELECT r.*, n."id" AS "note_id", n."title" AS "note_title", n."icon" AS "note_icon"
           FROM "Reminder" r
           JOIN "Note" n ON n."id" = r."noteId"
           WHERE n."userId" = ? AND n."isTrashed" = 0 AND r."fired" = 0 AND r."remindAt" <= ?
           ORDER BY r."remindAt" ASC`
        )
          .bind(userId, now)
          .all<Record<string, unknown>>();
        return json(
          res.results.map((r) => ({
            id: r.id,
            noteId: r.noteId,
            remindAt: r.remindAt,
            message: r.message,
            repeat: r.repeat,
            repeatFrom: r.repeatFrom,
            fired: Boolean(r.fired),
            createdAt: r.createdAt,
            note: { id: r.note_id, title: r.note_title, icon: r.note_icon },
          })),
          200,
          cors
        );
      }

      if (path === "/api/reminders" && method === "POST") {
        const body = await parseJsonBody<{
          noteId?: number;
          remindAt?: string;
          message?: string;
          repeat?: Repeat | null;
          timeZone?: string;
        }>(request);
        const noteId = Number(body.noteId);
        if (!Number.isInteger(noteId) || !body.remindAt) {
          return json({ error: "noteId and remindAt are required" }, 400, cors);
        }
        const first = Date.parse(body.remindAt);
        if (Number.isNaN(first)) return json({ error: "Invalid remindAt" }, 400, cors);
        const repeat = body.repeat ?? null;
        if (repeat !== null && (!REPEATS.includes(repeat) || !isTimeZone(body.timeZone))) {
          return json({ error: "Invalid repeat or timeZone" }, 400, cors);
        }

        const note = await env.DB.prepare(
          `SELECT "id" FROM "Note" WHERE "id" = ? AND "userId" = ?`
        )
          .bind(noteId, userId)
          .first();
        if (!note) return json({ error: "Note not found" }, 404, cors);

        const firstIso = new Date(first).toISOString();
        const series: Series | null =
          repeat && body.timeZone
            ? { repeat, timeZone: body.timeZone, repeatFrom: firstIso }
            : null;
        const times = series
          ? upcoming(series, Date.now())
          : { remindAt: firstIso, nextAt: null };
        const message = typeof body.message === "string" ? body.message.trim().slice(0, 300) : "";
        const now = new Date().toISOString();

        const insert = await env.DB.prepare(
          `INSERT INTO "Reminder" ("noteId", "remindAt", "message", "fired", "createdAt",
                                   "repeat", "timeZone", "repeatFrom", "nextAt")
           VALUES (?, ?, ?, 0, ?, ?, ?, ?, ?)`
        )
          .bind(
            noteId,
            times.remindAt,
            message,
            now,
            series?.repeat ?? null,
            series?.timeZone ?? null,
            series?.repeatFrom ?? null,
            times.nextAt
          )
          .run();

        const created = await env.DB.prepare(`SELECT * FROM "Reminder" WHERE "id" = ?`)
          .bind(Number(insert.meta.last_row_id))
          .first<Record<string, unknown>>();
        return json({ ...created, fired: Boolean(created?.fired) }, 201, cors);
      }

      // Devices that get reminders while the app is closed
      if (path === "/api/push/config" && method === "GET") {
        return json({ publicKey: pushPublicKey(env) }, 200, cors);
      }

      if (path === "/api/push/device" && method === "POST") {
        const rl = await checkRateLimit(env.DB, `push:${userId}`, 60, 60 * 60 * 1000);
        if (!rl.allowed) {
          return json({ error: "Too many tries. Please wait a while." }, 429, {
            ...cors,
            "Retry-After": String(rl.retryAfterSec),
          });
        }
        const body = await parseJsonBody<{ sayHello?: boolean }>(request);
        const device = parseDevice(body, env);
        if (!pushPublicKey(env) || !device) {
          return json({ error: "Notifications are not available on this device" }, 400, cors);
        }
        await env.DB.batch([
          env.DB.prepare(
            `INSERT INTO "PushDevice" ("endpoint", "userId", "p256dh", "auth", "tokenVersion", "seenAt")
             SELECT ?1, "id", ?3, ?4, "tokenVersion", ?5 FROM "User" WHERE "id" = ?2
             ON CONFLICT("endpoint") DO UPDATE SET
               "userId" = excluded."userId",
               "p256dh" = excluded."p256dh",
               "auth" = excluded."auth",
               "tokenVersion" = excluded."tokenVersion",
               "seenAt" = excluded."seenAt"`
          ).bind(device.endpoint, userId, device.p256dh, device.auth, new Date().toISOString()),
          env.DB.prepare(
            `DELETE FROM "PushDevice" WHERE "userId" = ?1 AND "endpoint" NOT IN (
               SELECT "endpoint" FROM "PushDevice" WHERE "userId" = ?1
               ORDER BY "seenAt" DESC LIMIT ?2)`
          ).bind(userId, MAX_DEVICES_PER_USER),
        ]);
        if (body.sayHello) {
          const result = await sendPush(env, device, {
            title: "Reminders are on",
            body: "This device will tell you when a reminder is due.",
            tag: "reminders-on",
          });
          if (result !== "sent") {
            await env.DB.prepare(`DELETE FROM "PushDevice" WHERE "endpoint" = ?`)
              .bind(device.endpoint)
              .run();
            return json({ error: "Could not reach this device. Please try again." }, 502, cors);
          }
        }
        return json({ on: true }, 200, cors);
      }

      if (path === "/api/push/device" && method === "DELETE") {
        const { endpoint } = await parseJsonBody<{ endpoint?: string }>(request);
        await env.DB.prepare(`DELETE FROM "PushDevice" WHERE "endpoint" = ? AND "userId" = ?`)
          .bind(String(endpoint ?? ""), userId)
          .run();
        return json(null, 204, cors);
      }

      const remAckMatch = /^\/api\/reminders\/(\d+)\/acknowledge$/.exec(path);
      if (remAckMatch && method === "POST") {
        const remId = parseInt(remAckMatch[1], 10);
        const existing = await env.DB.prepare(
          `SELECT r.* FROM "Reminder" r JOIN "Note" n ON n."id" = r."noteId" WHERE r."id" = ? AND n."userId" = ?`
        )
          .bind(remId, userId)
          .first<{ remindAt: string; repeat: Repeat | null } & Omit<Series, "repeat">>();
        if (!existing) return json({ error: "Reminder not found" }, 404, cors);

        if (existing.repeat) {
          // Dismissing one time of a repeating reminder moves it to the next.
          if (Date.parse(existing.remindAt) <= Date.now()) {
            const times = upcoming(existing as Series, Date.now());
            await env.DB.prepare(
              `UPDATE "Reminder" SET "remindAt" = ?, "nextAt" = ?, "notifiedAt" = NULL WHERE "id" = ?`
            )
              .bind(times.remindAt, times.nextAt, remId)
              .run();
          }
        } else {
          await env.DB.prepare(`UPDATE "Reminder" SET "fired" = 1 WHERE "id" = ?`)
            .bind(remId)
            .run();
        }
        const updated = await env.DB.prepare(`SELECT * FROM "Reminder" WHERE "id" = ?`)
          .bind(remId)
          .first<Record<string, unknown>>();
        return json({ ...updated, fired: Boolean(updated?.fired) }, 200, cors);
      }

      const remIdMatch = /^\/api\/reminders\/(\d+)$/.exec(path);
      if (remIdMatch) {
        const remId = parseInt(remIdMatch[1], 10);
        const existing = await env.DB.prepare(
          `SELECT r.* FROM "Reminder" r JOIN "Note" n ON n."id" = r."noteId" WHERE r."id" = ? AND n."userId" = ?`
        )
          .bind(remId, userId)
          .first<{ remindAt: string; repeat: Repeat | null } & Omit<Series, "repeat">>();
        if (!existing) return json({ error: "Reminder not found" }, 404, cors);

        if (method === "PATCH") {
          const body = await parseJsonBody<{
            remindAt?: string;
            message?: string;
            fired?: boolean;
          }>(request);
          const sets: string[] = [];
          const binds: unknown[] = [];
          if (body.remindAt !== undefined) {
            const remindAt = new Date(body.remindAt).toISOString();
            sets.push(`"remindAt" = ?`, `"notifiedAt" = NULL`);
            if (existing.repeat) {
              const times = upcoming(
                { ...(existing as Series), repeatFrom: remindAt },
                Date.now()
              );
              sets.push(`"nextAt" = ?`, `"repeatFrom" = ?`);
              binds.push(times.remindAt, times.nextAt, remindAt);
            } else {
              binds.push(remindAt);
            }
          }
          if (typeof body.message === "string") {
            sets.push(`"message" = ?`);
            binds.push(body.message.trim().slice(0, 300));
          }
          if (body.fired !== undefined) {
            sets.push(`"fired" = ?`);
            binds.push(body.fired ? 1 : 0);
          }
          if (sets.length > 0) {
            binds.push(remId);
            await env.DB.prepare(`UPDATE "Reminder" SET ${sets.join(", ")} WHERE "id" = ?`)
              .bind(...binds)
              .run();
          }
          const updated = await env.DB.prepare(`SELECT * FROM "Reminder" WHERE "id" = ?`)
            .bind(remId)
            .first<Record<string, unknown>>();
          return json({ ...updated, fired: Boolean(updated?.fired) }, 200, cors);
        }

        if (method === "DELETE") {
          await env.DB.prepare(`DELETE FROM "Reminder" WHERE "id" = ?`).bind(remId).run();
          return json(null, 204, cors);
        }
      }

      // Uploads (native R2 Worker binding preferred, S3 presign fallback)
      if (path === "/api/uploads/status" && method === "GET") {
        const mode = env.STORAGE
          ? "direct"
          : isR2Configured(env)
            ? "presign"
            : "inline";
        return json(
          {
            configured: Boolean(env.STORAGE || isR2Configured(env)),
            mode,
            maxSizeBytes: userMaxFileBytes,
            allowedTypes: ALLOWED_MIME_TYPES,
          },
          200,
          cors
        );
      }

      if (path === "/api/uploads/direct" && method === "POST") {
        if (!env.STORAGE) {
          return json(
            {
              error:
                "Cloud storage (Cloudflare R2) is not enabled on this Worker yet.",
            },
            503,
            cors
          );
        }

        const contentType = (request.headers.get("Content-Type") || "")
          .split(";")[0]
          .trim()
          .toLowerCase();
        if (!ALLOWED_MIME_TYPES.includes(contentType)) {
          return json({ error: "Unsupported file type" }, 400, cors);
        }

        const rawHeaderName = request.headers.get("X-Filename") || "attachment";
        let decodedName = rawHeaderName;
        try {
          decodedName = decodeURIComponent(rawHeaderName);
        } catch {
          decodedName = rawHeaderName;
        }
        const safeName = sanitizeFilename(decodedName);

        const contentLengthHeader = request.headers.get("Content-Length");
        if (contentLengthHeader) {
          const parsedLen = parseInt(contentLengthHeader, 10);
          if (Number.isFinite(parsedLen) && parsedLen > userMaxFileBytes) {
            return json(
              { error: `File size exceeds ${userMaxFileLabel} limit` },
              413,
              cors
            );
          }
        }

        const buf = await request.arrayBuffer();
        if (buf.byteLength === 0) {
          return json({ error: "Uploaded file is empty" }, 400, cors);
        }
        if (buf.byteLength > userMaxFileBytes) {
          return json(
            { error: `File size exceeds ${userMaxFileLabel} limit` },
            413,
            cors
          );
        }

        const globalBytes = await getGlobalR2Bytes(env.DB);
        if (globalBytes + buf.byteLength > GLOBAL_R2_CAP_BYTES) {
          return json(
            {
              error:
                "Global cloud storage safety cap (9 GB free-tier limit) reached. Delete old files to free space.",
            },
            507,
            cors
          );
        }

        if (!isAdmin) {
          const usage = await getUserUsage(env.DB, userId, false);
          if (usage.usedBytes + buf.byteLength > MAX_USER_STORAGE_BYTES) {
            return json(
              {
                error:
                  "Storage quota exceeded (15 MB free limit). Delete large files or empty Trash to free space.",
              },
              413,
              cors
            );
          }
        }

        const key = `uploads/${userId}/${Date.now()}-${randomHex(6)}-${safeName}`;
        await env.STORAGE.put(key, buf, {
          httpMetadata: { contentType },
        });

        const now = new Date().toISOString();
        const displayName = decodedName.trim().slice(0, 160) || safeName;
        await env.DB.batch([
          env.DB.prepare(
            `INSERT INTO "R2Object" ("key", "userId", "noteId", "kind", "sizeBytes", "contentType", "createdAt")
             VALUES (?, ?, NULL, 'upload', ?, ?, ?)`
          ).bind(key, userId, buf.byteLength, contentType, now),
          env.DB.prepare(
            `INSERT INTO "UserFile" ("userId", "r2Key", "name", "category", "contentType", "sizeBytes", "createdAt")
             VALUES (?, ?, ?, 'note-media', ?, ?, ?)`
          ).bind(userId, key, displayName, contentType, buf.byteLength, now),
        ]);

        const publicUrl = `${url.origin}/api/uploads/file/${key.slice("uploads/".length)}`;
        return json(
          { key, publicUrl, sizeBytes: buf.byteLength, contentType },
          201,
          cors
        );
      }

      // Cloud Files Vault (R2-backed documents, PDFs, images, spreadsheets, archives)
      if (path === "/api/files" && method === "GET") {
        const categoryFilter = url.searchParams.get("category")?.trim().toLowerCase();
        const searchFilter = url.searchParams.get("search")?.trim().toLowerCase();

        const conditions: string[] = [`"userId" = ?`];
        const binds: unknown[] = [userId];

        if (categoryFilter && categoryFilter !== "all") {
          conditions.push(`"category" = ?`);
          binds.push(sanitizeCategory(categoryFilter));
        }
        if (searchFilter) {
          conditions.push(`LOWER("name") LIKE ?`);
          binds.push(`%${searchFilter}%`);
        }

        const [rowsRes, statsRow] = await Promise.all([
          env.DB.prepare(
            `SELECT * FROM "UserFile"
             WHERE ${conditions.join(" AND ")}
             ORDER BY "createdAt" DESC`
          )
            .bind(...binds)
            .all<UserFileRow>(),
          env.DB.prepare(
            `SELECT COUNT(*) AS "totalCount", COALESCE(SUM("sizeBytes"), 0) AS "totalBytes"
             FROM "UserFile" WHERE "userId" = ?`
          )
            .bind(userId)
            .first<{ totalCount: number | null; totalBytes: number | null }>(),
        ]);

        return json(
          {
            files: await Promise.all(
              rowsRes.results.map((r) => formatUserFile(r, url.origin, env))
            ),
            totalCount: Number(statsRow?.totalCount ?? 0),
            totalBytes: Number(statsRow?.totalBytes ?? 0),
            maxFileSizeBytes: userMaxFileBytes,
          },
          200,
          cors
        );
      }

      // Links that open this person's files in notes
      if (path === "/api/files/links" && method === "POST") {
        const { paths } = await parseJsonBody<{ paths?: unknown }>(request);
        const own = new RegExp(`^${userId}/[a-z0-9._-]{1,140}$`);
        const expiresAt = viewExpiry();
        const links: Record<string, string> = {};
        for (const p of Array.isArray(paths) ? paths.slice(0, 200) : []) {
          if (typeof p === "string" && own.test(p)) {
            links[p] = await signFileLink(url.origin, p, expiresAt, getJwtSecret(env));
          }
        }
        return json({ links, expiresAt }, 200, cors);
      }

      if (path === "/api/files/upload" && method === "POST") {
        if (!env.STORAGE) {
          return json(
            {
              error:
                "Cloud storage (Cloudflare R2) is not enabled on this Worker yet.",
            },
            503,
            cors
          );
        }

        const rawHeaderName = request.headers.get("X-Filename") || "file";
        let decodedName = rawHeaderName;
        try {
          decodedName = decodeURIComponent(rawHeaderName);
        } catch {
          decodedName = rawHeaderName;
        }
        const safeName = sanitizeFilename(decodedName);
        const displayName = decodedName.trim().slice(0, 160) || safeName;
        const category = sanitizeCategory(request.headers.get("X-Category"));

        const contentType = resolveCloudFileMime(
          request.headers.get("Content-Type") || "",
          decodedName
        );
        if (!contentType) {
          return json(
            {
              error:
                "Unsupported file type. Allowed: images, PDF, TXT, MD, CSV, JSON, DOC/DOCX, XLS/XLSX, PPT/PPTX, ZIP.",
            },
            400,
            cors
          );
        }

        const contentLengthHeader = request.headers.get("Content-Length");
        if (contentLengthHeader) {
          const parsedLen = parseInt(contentLengthHeader, 10);
          if (Number.isFinite(parsedLen) && parsedLen > userMaxFileBytes) {
            return json(
              { error: `File size exceeds ${userMaxFileLabel} limit` },
              413,
              cors
            );
          }
        }

        const buf = await request.arrayBuffer();
        if (buf.byteLength === 0) {
          return json({ error: "Uploaded file is empty" }, 400, cors);
        }
        if (buf.byteLength > userMaxFileBytes) {
          return json(
            { error: `File size exceeds ${userMaxFileLabel} limit` },
            413,
            cors
          );
        }

        const globalBytes = await getGlobalR2Bytes(env.DB);
        if (globalBytes + buf.byteLength > GLOBAL_R2_CAP_BYTES) {
          return json(
            {
              error:
                "Global cloud storage safety cap (9 GB free-tier limit) reached. Delete old files to free space.",
            },
            507,
            cors
          );
        }

        if (!isAdmin) {
          const usage = await getUserUsage(env.DB, userId, false);
          if (usage.usedBytes + buf.byteLength > MAX_USER_STORAGE_BYTES) {
            return json(
              {
                error:
                  "Storage quota exceeded (15 MB free limit). Delete large files or empty Trash to free space.",
              },
              413,
              cors
            );
          }
        }

        // Restoring a backup: use the old address if it is this person's and free,
        // so links in notes work again.
        const oldPath = request.headers.get("X-Restore-Path") ?? "";
        const oldKey =
          /^(\d+)\/[a-z0-9_-][a-z0-9._-]{0,139}$/.exec(oldPath)?.[1] === String(userId) &&
          !oldPath.includes("..")
            ? `uploads/${oldPath}`
            : null;
        const oldKeyFree =
          oldKey !== null &&
          !(await env.DB.prepare(`SELECT 1 FROM "R2Object" WHERE "key" = ?1
                                  UNION SELECT 1 FROM "UserFile" WHERE "r2Key" = ?1`)
            .bind(oldKey)
            .first());
        const key =
          oldKey && oldKeyFree
            ? oldKey
            : `uploads/${userId}/${Date.now()}-${randomHex(6)}-${safeName}`;
        await env.STORAGE.put(key, buf, {
          httpMetadata: { contentType },
        });

        const madeAt = Date.parse(request.headers.get("X-Created-At") ?? "");
        const now = new Date(madeAt <= Date.now() ? madeAt : Date.now()).toISOString();
        const [, insertRes] = await env.DB.batch([
          env.DB.prepare(
            `INSERT INTO "R2Object" ("key", "userId", "noteId", "kind", "sizeBytes", "contentType", "createdAt")
             VALUES (?, ?, NULL, 'upload', ?, ?, ?)`
          ).bind(key, userId, buf.byteLength, contentType, now),
          env.DB.prepare(
            `INSERT INTO "UserFile" ("userId", "r2Key", "name", "category", "contentType", "sizeBytes", "createdAt")
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          ).bind(userId, key, displayName, category, contentType, buf.byteLength, now),
        ]);

        const createdId = Number(insertRes.meta.last_row_id);
        return json(
          await formatUserFile(
            {
              id: createdId,
              userId,
              r2Key: key,
              name: displayName,
              category,
              contentType,
              sizeBytes: buf.byteLength,
              createdAt: now,
            },
            url.origin,
            env
          ),
          201,
          cors
        );
      }

      const fileIdMatch = /^\/api\/files\/(\d+)$/.exec(path);
      if (fileIdMatch) {
        const fileId = parseInt(fileIdMatch[1], 10);
        const existing = await env.DB.prepare(
          `SELECT * FROM "UserFile" WHERE "id" = ? AND "userId" = ?`
        )
          .bind(fileId, userId)
          .first<UserFileRow>();
        if (!existing) {
          return json({ error: "File not found" }, 404, cors);
        }

        if (method === "PATCH") {
          const body = await parseJsonBody<{
            name?: string;
            category?: string;
          }>(request);
          const nextName =
            typeof body.name === "string" && body.name.trim()
              ? body.name.trim().slice(0, 160)
              : existing.name;
          const nextCategory =
            body.category !== undefined
              ? sanitizeCategory(body.category)
              : existing.category;

          await env.DB.prepare(
            `UPDATE "UserFile" SET "name" = ?, "category" = ? WHERE "id" = ? AND "userId" = ?`
          )
            .bind(nextName, nextCategory, fileId, userId)
            .run();

          return json(
            await formatUserFile(
              { ...existing, name: nextName, category: nextCategory },
              url.origin,
              env
            ),
            200,
            cors
          );
        }

        if (method === "DELETE") {
          await env.DB.batch([
            env.DB.prepare(
              `DELETE FROM "UserFile" WHERE "id" = ? AND "userId" = ?`
            ).bind(fileId, userId),
            env.DB.prepare(
              `DELETE FROM "R2Object" WHERE "key" = ? AND "userId" = ?`
            ).bind(existing.r2Key, userId),
          ]);
          await deleteR2Keys(env.STORAGE, [existing.r2Key]);
          return json({ deleted: true }, 200, cors);
        }
      }

      if (path === "/api/uploads/presign" && method === "POST") {
        if (!isR2Configured(env)) {
          return json(
            {
              error:
                "Cloud storage (Cloudflare R2) is not enabled on this account yet. You can still insert images using https:// URLs.",
            },
            503,
            cors
          );
        }

        const body = await parseJsonBody<{
          filename?: string;
          contentType?: string;
          sizeBytes?: number;
        }>(request);

        const filename = typeof body.filename === "string" ? body.filename.trim() : "";
        const contentType = typeof body.contentType === "string" ? body.contentType : "";
        const sizeBytes = Number(body.sizeBytes);

        if (!filename || filename.length > 160) {
          return json({ error: "Invalid filename" }, 400, cors);
        }
        if (!ALLOWED_MIME_TYPES.includes(contentType)) {
          return json({ error: "Unsupported file type" }, 400, cors);
        }
        if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > userMaxFileBytes) {
          return json(
            { error: `File size exceeds ${userMaxFileLabel} limit` },
            400,
            cors
          );
        }

        const key = `users/${userId}/${Date.now()}-${randomHex(6)}-${sanitizeFilename(filename)}`;
        const presigned = await createPresignedPutUrl({
          accountId: env.R2_ACCOUNT_ID,
          accessKeyId: env.R2_ACCESS_KEY_ID!,
          secretAccessKey: env.R2_SECRET_ACCESS_KEY!,
          bucket: env.R2_BUCKET_NAME!,
          publicUrl: env.R2_PUBLIC_URL,
          endpoint: env.S3_ENDPOINT,
          region: env.S3_REGION,
          key,
          contentType,
          expiresIn: 300,
        });
        return json(presigned, 200, cors);
      }

      // Workspace OS cloud-synced modules
      const wsMatch = path.match(/^\/api\/workspace\/([a-z0-9_-]{1,40})$/);
      if (wsMatch) {
        const moduleKey = wsMatch[1];
        if (method === "GET") {
          const row = await env.DB.prepare(
            `SELECT "data", "updatedAt" FROM "WorkspaceModule" WHERE "userId" = ? AND "moduleKey" = ?`
          )
            .bind(userId, moduleKey)
            .first<{ data: string; updatedAt: string }>();
          if (!row) {
            return json({ key: moduleKey, data: null, updatedAt: null }, 200, cors);
          }
          let parsed: unknown = null;
          try {
            parsed = JSON.parse(row.data);
          } catch {
            parsed = null;
          }
          return json(
            { key: moduleKey, data: parsed, updatedAt: row.updatedAt },
            200,
            cors
          );
        }
        if (method === "PUT") {
          const body = await parseJsonBody<{
            data?: unknown;
            baseUpdatedAt?: unknown;
          }>(request);
          const payload = body.data ?? null;
          const serialized = JSON.stringify(payload);
          const incomingBytes = new TextEncoder().encode(serialized).byteLength;
          if (incomingBytes > MAX_MODULE_BYTES) {
            return json(
              { error: "This tool is full (1.5 MB limit). Delete something to save new changes." },
              413,
              cors
            );
          }
          const current = await env.DB.prepare(
            `SELECT "data", "updatedAt" FROM "WorkspaceModule" WHERE "userId" = ? AND "moduleKey" = ?`
          )
            .bind(userId, moduleKey)
            .first<{ data: string; updatedAt: string }>();
          if (!isAdmin && incomingBytes > (current?.data.length ?? 0)) {
            const usage = await getUserUsage(env.DB, userId, false);
            const growth = incomingBytes - (current?.data.length ?? 0);
            if (usage.usedBytes + growth > MAX_USER_STORAGE_BYTES) {
              return json(
                { error: "Storage quota exceeded (15 MB free limit)" },
                413,
                cors
              );
            }
          }
          // Always later than the version it replaces, so a version is never reused.
          const now = new Date(
            Math.max(Date.now(), (Date.parse(current?.updatedAt ?? "") || 0) + 1)
          ).toISOString();
          // Apps that say which version they edited must not overwrite a newer one.
          // Older open pages send no version and keep the previous behaviour.
          const checksVersion = body.baseUpdatedAt !== undefined;
          const base =
            typeof body.baseUpdatedAt === "string" ? body.baseUpdatedAt : null;
          const res = await env.DB.prepare(
            `INSERT INTO "WorkspaceModule" ("userId", "moduleKey", "data", "updatedAt")
             VALUES (?, ?, ?, ?)
             ON CONFLICT("userId", "moduleKey") DO UPDATE SET
               "data" = excluded."data",
               "updatedAt" = excluded."updatedAt"
             ${checksVersion ? `WHERE "WorkspaceModule"."updatedAt" = ?` : ""}`
          )
            .bind(
              userId,
              moduleKey,
              serialized,
              now,
              ...(checksVersion ? [base ?? ""] : [])
            )
            .run();
          if (checksVersion && Number(res.meta.changes ?? 0) === 0) {
            const latest = await env.DB.prepare(
              `SELECT "data", "updatedAt" FROM "WorkspaceModule" WHERE "userId" = ? AND "moduleKey" = ?`
            )
              .bind(userId, moduleKey)
              .first<{ data: string; updatedAt: string }>();
            return json(
              {
                error: "Changed on another device",
                current: {
                  key: moduleKey,
                  data: latest ? JSON.parse(latest.data) : null,
                  updatedAt: latest?.updatedAt ?? null,
                },
              },
              409,
              cors
            );
          }
          return json(
            { key: moduleKey, data: payload, updatedAt: now },
            200,
            cors
          );
        }
      }

      return json({ error: "Not found" }, 404, cors);
    } catch (err) {
      if (err instanceof Error && err.message === "PAYLOAD_TOO_LARGE") {
        return json({ error: "Request body too large" }, 413, cors);
      }
      if (isUniqueConstraintError(err)) {
        return json({ error: "Already exists" }, 409, cors);
      }
      console.error(
        JSON.stringify({
          level: "error",
          path,
          method,
          error: err instanceof Error ? err.message : String(err),
        })
      );
      return json({ error: "Internal server error" }, 500, cors);
    }
  },

  async scheduled(
    controller: ScheduledController,
    env: WorkerEnv,
    ctx: ExecutionContext
  ): Promise<void> {
    if (controller.cron !== HOURLY_CRON) {
      await moveRepeatingReminders(env.DB);
      await sendDueReminders(env);
      return;
    }

    const now = Date.now();
    const oneWeekAgo = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();
    const thirtyDaysAgo = new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();

    const cleanupExpiredTrash = async () => {
      const r2Rows = env.STORAGE
        ? await env.DB.prepare(
            `SELECT r."key" FROM "R2Object" r
             INNER JOIN "Note" n ON n."id" = r."noteId"
             WHERE n."isTrashed" = 1 AND n."trashedAt" IS NOT NULL AND n."trashedAt" < ?`
          )
            .bind(thirtyDaysAgo)
            .all<{ key: string }>()
        : { results: [] as Array<{ key: string }> };

      await env.DB.prepare(
        `DELETE FROM "Note" WHERE "isTrashed" = 1 AND "trashedAt" IS NOT NULL AND "trashedAt" < ?`
      )
        .bind(thirtyDaysAgo)
        .run();

      if (r2Rows.results.length > 0) {
        await deleteR2Keys(
          env.STORAGE,
          r2Rows.results.map((r) => r.key)
        );
      }
    };

    const cleanupOrphanedR2Objects = async () => {
      const orphans = await env.DB.prepare(
        `SELECT "key" FROM "R2Object"
         WHERE ("kind" = 'note' AND ("noteId" IS NULL OR NOT EXISTS (SELECT 1 FROM "Note" n WHERE n."id" = "R2Object"."noteId")))
            OR ("kind" = 'upload' AND NOT EXISTS (SELECT 1 FROM "UserFile" f WHERE f."r2Key" = "R2Object"."key"))
         LIMIT 200`
      ).all<{ key: string }>();

      if (orphans.results.length === 0) return;

      const keys = orphans.results.map((r) => r.key);
      if (env.STORAGE) {
        await deleteR2Keys(env.STORAGE, keys);
      }

      await env.DB.prepare(
        `DELETE FROM "R2Object" WHERE "key" IN (SELECT "value" FROM json_each(?))`
      )
        .bind(JSON.stringify(keys))
        .run();
    };

    ctx.waitUntil(
      Promise.all([
        env.DB.prepare(
          `UPDATE "Reminder" SET "fired" = 1
           WHERE "fired" = 0 AND "repeat" IS NULL AND "remindAt" < ?`
        )
          .bind(oneWeekAgo)
          .run(),
        cleanupExpiredTrash(),
        cleanupOrphanedR2Objects(),
        env.DB.prepare(`DELETE FROM "RateLimit" WHERE "resetAt" < ?`)
          .bind(now)
          .run(),
      ]).catch((err) => {
        console.error(
          JSON.stringify({
            level: "error",
            cron: true,
            error: err instanceof Error ? err.message : String(err),
          })
        );
      })
    );
  },
};
