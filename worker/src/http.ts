import { verifyJwt } from "./crypto";

export interface WorkerEnv extends Cloudflare.Env {
  STORAGE?: R2Bucket;
  JWT_SECRET?: string;
  PUBLIC_SIGNUP_ENABLED?: string;
  INVITE_CODE?: string;
  ADMIN_EMAILS?: string;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  MAX_TOTAL_USERS?: string;
  GOOGLE_CLIENT_ID?: string;
  /** Only set by tests. */
  GOOGLE_CERTS_URL?: string;
  /** Password sign-up cannot prove who owns an email, so it is off unless "true". */
  PASSWORD_SIGNUP_ENABLED?: string;
  /** Signs reminder notifications. Without it they are off. */
  VAPID_KEYS?: string;
  /** Only set by tests. */
  PUSH_TEST_ORIGIN?: string;
  R2_ACCOUNT_ID?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  R2_BUCKET_NAME?: string;
  R2_PUBLIC_URL?: string;
  S3_ENDPOINT?: string;
  S3_REGION?: string;
}

export function isAdminEmail(email: string, env: WorkerEnv): boolean {
  const list = (env.ADMIN_EMAILS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.trim().toLowerCase());
}

export function getClientIp(request: Request): string {
  const cfIp = request.headers.get("CF-Connecting-IP");
  if (cfIp) return cfIp.trim();
  const xff = request.headers.get("X-Forwarded-For");
  if (xff) return xff.split(",")[0].trim() || "unknown";
  return "unknown";
}

export function buildCorsHeaders(
  request: Request,
  env: WorkerEnv
): Record<string, string> {
  const origin = request.headers.get("Origin");
  const configured = (env.CORS_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  let allowedOrigin: string | null = null;
  if (origin) {
    if (configured.includes(origin)) {
      allowedOrigin = origin;
    } else {
      try {
        const parsed = new URL(origin);
        if (
          parsed.protocol === "https:" &&
          (parsed.hostname === "daily-notes-os.pages.dev" ||
            parsed.hostname.endsWith(".daily-notes-os.pages.dev") ||
            parsed.hostname === "daily-notes-dxf.pages.dev" ||
            parsed.hostname.endsWith(".daily-notes-dxf.pages.dev"))
        ) {
          allowedOrigin = origin;
        }
      } catch {
        // ignore invalid origin
      }
    }
  }

  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,Authorization,X-Filename,X-Category,X-Created-At,X-Restore-Path",
    "Access-Control-Allow-Credentials": "true",
    Vary: "Origin",
  };

  if (allowedOrigin) {
    headers["Access-Control-Allow-Origin"] = allowedOrigin;
  }

  return headers;
}

export function json(
  data: unknown,
  status = 200,
  corsHeaders: Record<string, string> = {}
): Response {
  return new Response(status === 204 ? null : JSON.stringify(data), {
    status,
    headers: {
      ...(status === 204 ? {} : { "Content-Type": "application/json" }),
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
      ...corsHeaders,
    },
  });
}

const MAX_BODY_BYTES = 14 * 1024 * 1024;

export async function parseJsonBody<T = Record<string, unknown>>(
  request: Request
): Promise<T> {
  const contentLength = request.headers.get("Content-Length");
  if (contentLength && parseInt(contentLength, 10) > MAX_BODY_BYTES) {
    throw new Error("PAYLOAD_TOO_LARGE");
  }
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) {
    throw new Error("PAYLOAD_TOO_LARGE");
  }
  if (!text.trim()) {
    return {} as T;
  }
  return JSON.parse(text) as T;
}

export async function requireAuth(
  request: Request,
  env: WorkerEnv
): Promise<{ userId: number; email: string } | null> {
  const auth = request.headers.get("Authorization");
  if (!auth || !auth.startsWith("Bearer ")) return null;
  const token = auth.slice(7).trim();
  if (!token) return null;
  const secret = env.JWT_SECRET?.trim();
  if (!secret) return null;
  const claims = await verifyJwt(token, secret);
  if (!claims) return null;

  const user = await env.DB.prepare(
    `SELECT "email", "tokenVersion" FROM "User" WHERE "id" = ?`
  )
    .bind(claims.userId)
    .first<{ email: string; tokenVersion: number }>();
  if (!user || user.tokenVersion !== claims.tokenVersion) return null;
  return { userId: claims.userId, email: user.email };
}
