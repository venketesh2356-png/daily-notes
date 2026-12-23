import type { WorkerEnv } from "./http";

const GOOGLE_CERTS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const CERTS_TTL_MS = 60 * 60 * 1000;
const CLOCK_SKEW_SECONDS = 60;

type GoogleKey = JsonWebKey & { kid?: string };

export interface GoogleIdentity {
  sub: string;
  email: string;
  /** Google itself runs this mailbox, so it still belongs to this person today. */
  ownsMailbox: boolean;
  issuedAt: number;
}

let cachedKeys: { keys: GoogleKey[]; fetchedAt: number } | null = null;

async function findKey(kid: string, env: WorkerEnv): Promise<GoogleKey | undefined> {
  const cached = cachedKeys?.keys.find((k) => k.kid === kid);
  if (cached && cachedKeys && Date.now() - cachedKeys.fetchedAt < CERTS_TTL_MS) {
    return cached;
  }
  const res = await fetch(env.GOOGLE_CERTS_URL || GOOGLE_CERTS_URL);
  if (!res.ok) throw new Error(`Google certificates unavailable: ${res.status}`);
  const { keys } = (await res.json()) as { keys: GoogleKey[] };
  cachedKeys = { keys, fetchedAt: Date.now() };
  return keys.find((k) => k.kid === kid);
}

function decode(part: string): Uint8Array {
  const binary = atob(part.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

function decodeJson(part: string): Record<string, unknown> {
  return JSON.parse(new TextDecoder().decode(decode(part)));
}

/** Returns who signed in, or null if the credential is not a valid one for this app. */
export async function verifyGoogleCredential(
  credential: unknown,
  env: WorkerEnv
): Promise<GoogleIdentity | null> {
  const clientId = env.GOOGLE_CLIENT_ID?.trim();
  if (!clientId || typeof credential !== "string") return null;
  const parts = credential.split(".");
  if (parts.length !== 3) return null;

  let header: Record<string, unknown>;
  let claims: Record<string, unknown>;
  let signature: Uint8Array;
  try {
    header = decodeJson(parts[0]);
    claims = decodeJson(parts[1]);
    signature = decode(parts[2]);
  } catch {
    return null;
  }
  if (header.alg !== "RS256" || typeof header.kid !== "string") return null;

  const jwk = await findKey(header.kid, env);
  if (!jwk) return null;
  const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
  const key = await crypto.subtle.importKey("jwk", jwk, algorithm, false, ["verify"]);
  const signed = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  if (!(await crypto.subtle.verify(algorithm, key, signature, signed))) return null;

  const now = Math.floor(Date.now() / 1000);
  const { iss, aud, sub, email, email_verified, exp, iat, hd } = claims;
  if (
    (iss !== "https://accounts.google.com" && iss !== "accounts.google.com") ||
    aud !== clientId ||
    typeof exp !== "number" ||
    exp + CLOCK_SKEW_SECONDS <= now ||
    typeof iat !== "number" ||
    typeof sub !== "string" ||
    !sub ||
    typeof email !== "string" ||
    !email ||
    email_verified !== true
  ) {
    return null;
  }

  const normalizedEmail = email.trim().toLowerCase();
  return {
    sub,
    email: normalizedEmail,
    ownsMailbox: normalizedEmail.endsWith("@gmail.com") || Boolean(hd),
    issuedAt: iat,
  };
}
