import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cookies } from "next/headers";
import { SAFE_SITE_IMAGE_FILENAME_RE } from "./catalogue-validation";
import { MAX_IMAGE_DIMENSION } from "./image-verify";

export const ADMIN_SESSION_COOKIE = "inmap_admin_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
export const STAGING_RECEIPT_TTL_SECONDS = 60 * 60 * 2; // 2 hours
export const MIN_SESSION_SECRET_LENGTH = 32;

const ALLOWED_RECEIPT_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const BLOB_SHA_RE = /^[a-f0-9]{40,64}$/i;

type SessionPayload = {
  v: 1;
  jti: string;
  iat: number;
  exp: number;
  pwGen: string;
};

export type StagingReceiptPayload = {
  v: 1;
  blobSha: string;
  filename: string;
  src: string;
  width: number;
  height: number;
  mimeType: string;
  exp: number;
};

export type SignedStagingReceipt = StagingReceiptPayload & {
  signature: string;
};

let cachedDevSecret: string | null = null;

function sha256(input: string): Buffer {
  return createHash("sha256").update(input, "utf8").digest();
}

function passwordGeneration(password: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(`in-map-pw-gen-v1:${password}`, "utf8")
    .digest("base64url")
    .slice(0, 16);
}

export function getAdminPassword(): string | null {
  const pw = process.env.ADMIN_PASSWORD;
  return pw && pw.length > 0 ? pw : null;
}

/**
 * Returns the HMAC signing secret.
 * - Production or any environment with `GITHUB_TOKEN`: requires explicit `ADMIN_SESSION_SECRET` (>= 32 chars).
 * - Local-only development without `GITHUB_TOKEN`: generates and persists a random git-ignored secret under `.cache/`.
 */
export function getSessionSecret(): string | null {
  const explicit = process.env.ADMIN_SESSION_SECRET;
  if (explicit && explicit.length >= MIN_SESSION_SECRET_LENGTH) return explicit;
  if (process.env.NODE_ENV === "production" || process.env.GITHUB_TOKEN?.trim()) {
    return null;
  }

  if (cachedDevSecret) return cachedDevSecret;
  try {
    const cacheDir = join(/*turbopackIgnore: true*/ process.cwd(), ".cache");
    const secretFile = join(/*turbopackIgnore: true*/ cacheDir, ".dev-admin-secret");
    try {
      const existing = readFileSync(/*turbopackIgnore: true*/ secretFile, "utf8").trim();
      if (existing.length >= MIN_SESSION_SECRET_LENGTH) {
        cachedDevSecret = existing;
        return cachedDevSecret;
      }
    } catch {
      // generate below
    }
    mkdirSync(/*turbopackIgnore: true*/ cacheDir, { recursive: true });
    const generated = randomBytes(32).toString("base64url");
    writeFileSync(/*turbopackIgnore: true*/ secretFile, `${generated}\n`, { mode: 0o600 });
    cachedDevSecret = generated;
    return cachedDevSecret;
  } catch {
    cachedDevSecret = randomBytes(32).toString("base64url");
    return cachedDevSecret;
  }
}

export function isAdminAuthConfigured(): { ok: true } | { ok: false; reason: string } {
  if (!getAdminPassword()) {
    return { ok: false, reason: "ADMIN_PASSWORD is not configured on the server." };
  }
  if (!getSessionSecret()) {
    return {
      ok: false,
      reason: `ADMIN_SESSION_SECRET (at least ${MIN_SESSION_SECRET_LENGTH} characters) is required in production or GitHub mode.`,
    };
  }
  if (process.env.APP_ORIGIN?.trim()) {
    try {
      new URL(process.env.APP_ORIGIN.trim());
    } catch {
      return { ok: false, reason: "APP_ORIGIN is set to a malformed URL." };
    }
  }
  return { ok: true };
}

export function verifyPassword(candidate: string): boolean {
  const configured = getAdminPassword();
  if (!configured || !candidate) return false;
  return timingSafeEqual(sha256(candidate), sha256(configured));
}

function signHmac(data: string, secret: string): string {
  return createHmac("sha256", secret).update(data, "utf8").digest("base64url");
}

function constantTimeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function createSessionToken(nowSeconds = Math.floor(Date.now() / 1000)): string {
  const password = getAdminPassword();
  const secret = getSessionSecret();
  if (!password || !secret) {
    throw new Error("Admin authentication is not properly configured.");
  }
  const payload: SessionPayload = {
    v: 1,
    jti: randomBytes(12).toString("base64url"),
    iat: nowSeconds,
    exp: nowSeconds + SESSION_TTL_SECONDS,
    pwGen: passwordGeneration(password, secret),
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signHmac(`session:${encoded}`, secret);
  return `${encoded}.${sig}`;
}

export function verifySessionToken(
  token: string | undefined | null,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  if (!token || typeof token !== "string") return false;
  const password = getAdminPassword();
  const secret = getSessionSecret();
  if (!password || !secret) return false;

  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0 || dotIdx !== token.lastIndexOf(".")) return false;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig) return false;

  const expectedSig = signHmac(`session:${encoded}`, secret);
  if (!constantTimeStringEqual(sig, expectedSig)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionPayload;
    if (parsed.v !== 1) return false;
    if (typeof parsed.jti !== "string" || parsed.jti.length < 8) return false;
    if (typeof parsed.exp !== "number" || parsed.exp <= nowSeconds) return false;
    if (typeof parsed.iat !== "number" || parsed.iat > nowSeconds + 60) return false;
    if (typeof parsed.pwGen !== "string") return false;
    return constantTimeStringEqual(parsed.pwGen, passwordGeneration(password, secret));
  } catch {
    return false;
  }
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  return verifySessionToken(token);
}

export function signStagingReceipt(
  payload: Omit<StagingReceiptPayload, "v" | "exp">,
  nowSeconds = Math.floor(Date.now() / 1000),
): SignedStagingReceipt {
  const secret = getSessionSecret();
  if (!secret) {
    throw new Error("ADMIN_SESSION_SECRET is required to sign media receipts.");
  }
  const full: StagingReceiptPayload = {
    v: 1,
    ...payload,
    exp: nowSeconds + STAGING_RECEIPT_TTL_SECONDS,
  };
  const canonical = JSON.stringify([
    full.v,
    full.blobSha,
    full.filename,
    full.src,
    full.width,
    full.height,
    full.mimeType,
    full.exp,
  ]);
  return {
    ...full,
    signature: signHmac(`media-receipt:${canonical}`, secret),
  };
}

export function verifyStagingReceipt(
  receipt: unknown,
  nowSeconds = Math.floor(Date.now() / 1000),
): SignedStagingReceipt | null {
  const secret = getSessionSecret();
  if (!secret || !receipt || typeof receipt !== "object") return null;
  const r = receipt as Partial<SignedStagingReceipt>;
  if (
    r.v !== 1 ||
    typeof r.blobSha !== "string" ||
    !BLOB_SHA_RE.test(r.blobSha) ||
    typeof r.filename !== "string" ||
    !SAFE_SITE_IMAGE_FILENAME_RE.test(r.filename) ||
    typeof r.src !== "string" ||
    r.src !== `/sites/${r.filename}` ||
    typeof r.width !== "number" ||
    !Number.isInteger(r.width) ||
    r.width < 1 ||
    r.width > MAX_IMAGE_DIMENSION ||
    typeof r.height !== "number" ||
    !Number.isInteger(r.height) ||
    r.height < 1 ||
    r.height > MAX_IMAGE_DIMENSION ||
    typeof r.mimeType !== "string" ||
    !ALLOWED_RECEIPT_MIMES.has(r.mimeType) ||
    typeof r.exp !== "number" ||
    r.exp <= nowSeconds ||
    typeof r.signature !== "string"
  ) {
    return null;
  }

  const canonical = JSON.stringify([
    r.v,
    r.blobSha,
    r.filename,
    r.src,
    r.width,
    r.height,
    r.mimeType,
    r.exp,
  ]);
  const expected = signHmac(`media-receipt:${canonical}`, secret);
  if (!constantTimeStringEqual(r.signature, expected)) return null;

  return r as SignedStagingReceipt;
}

function collectAllowedOrigins(request: Request): { ok: true; origins: Set<string> } | { ok: false; message: string } {
  // When APP_ORIGIN is explicitly configured, treat it (comma-separated list supported) as authoritative.
  const configuredRaw = process.env.APP_ORIGIN?.trim();
  if (configuredRaw) {
    const origins = new Set<string>();
    for (const part of configuredRaw.split(",").map((s) => s.trim()).filter(Boolean)) {
      try {
        origins.add(new URL(part).origin);
      } catch {
        return { ok: false, message: "Server APP_ORIGIN configuration is malformed." };
      }
    }
    if (origins.size === 0) {
      return { ok: false, message: "Server APP_ORIGIN configuration is empty." };
    }
    return { ok: true, origins };
  }

  const allowed = new Set<string>();
  try {
    allowed.add(new URL(request.url).origin);
  } catch {
    // ignore
  }

  const host = request.headers.get("host");
  const proto =
    request.headers.get("x-forwarded-proto") ??
    (process.env.NODE_ENV === "production" ? "https" : "http");
  if (host) {
    allowed.add(`${proto}://${host}`);
  }

  if (process.env.VERCEL_URL) {
    allowed.add(`https://${process.env.VERCEL_URL}`);
  }

  return { ok: true, origins: allowed };
}

/**
 * Fail-closed CSRF validation for all mutating admin endpoints (login, logout, save, media, restore).
 * Rejects cross-site Sec-Fetch-Site headers and requires a matching Origin header.
 */
export function assertSameOriginCsrf(request: Request): { ok: true } | { ok: false; message: string } {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return { ok: false, message: "Cross-site requests are not permitted." };
  }

  const origin = request.headers.get("origin");
  if (!origin) {
    return { ok: false, message: "Missing Origin header on mutating request." };
  }

  let parsedOrigin: string;
  try {
    parsedOrigin = new URL(origin).origin;
  } catch {
    return { ok: false, message: "Malformed Origin header." };
  }

  const allowed = collectAllowedOrigins(request);
  if (!allowed.ok) return allowed;
  if (!allowed.origins.has(parsedOrigin)) {
    return { ok: false, message: "Request origin is not authorized." };
  }

  return { ok: true };
}

export async function requireAdminMutation(
  request: Request,
): Promise<{ ok: true } | { ok: false; status: 401 | 403; message: string }> {
  const csrf = assertSameOriginCsrf(request);
  if (!csrf.ok) {
    return { ok: false, status: 403, message: csrf.message };
  }
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return { ok: false, status: 401, message: "Authentication required." };
  }
  return { ok: true };
}

// Best-effort bounded per-instance sliding-window login rate limiter.
// For multi-instance production protection, pair with Vercel Firewall rate limiting.
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILURES = 10;
const LOGIN_MAX_TRACKED_IPS = 1000;
const loginFailuresByIp = new Map<string, number[]>();

function sweepExpiredFailures(nowMs: number): void {
  const cutoff = nowMs - LOGIN_WINDOW_MS;
  for (const [key, list] of loginFailuresByIp.entries()) {
    const active = list.filter((t) => t > cutoff);
    if (active.length === 0) loginFailuresByIp.delete(key);
    else loginFailuresByIp.set(key, active);
  }
  // Evict oldest keys if map still exceeds cap
  while (loginFailuresByIp.size >= LOGIN_MAX_TRACKED_IPS) {
    const firstKey = loginFailuresByIp.keys().next().value;
    if (!firstKey) break;
    loginFailuresByIp.delete(firstKey);
  }
}

export function extractClientIp(request: Request): string {
  // Prefer Vercel / platform-populated single-value IP header when available
  const vercelIp = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (vercelIp) return vercelIp;
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded.split(",").map((p) => p.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return "unknown";
}

export function checkLoginRateLimit(
  ip: string,
  nowMs = Date.now(),
): { allowed: boolean; retryAfterSeconds?: number } {
  if (loginFailuresByIp.size > LOGIN_MAX_TRACKED_IPS / 2) {
    sweepExpiredFailures(nowMs);
  }
  const cutoff = nowMs - LOGIN_WINDOW_MS;
  const timestamps = (loginFailuresByIp.get(ip) ?? []).filter((t) => t > cutoff);
  if (timestamps.length === 0) {
    loginFailuresByIp.delete(ip);
    return { allowed: true };
  }
  loginFailuresByIp.set(ip, timestamps);
  if (timestamps.length >= LOGIN_MAX_FAILURES) {
    const oldest = timestamps[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + LOGIN_WINDOW_MS - nowMs) / 1000));
    return { allowed: false, retryAfterSeconds };
  }
  return { allowed: true };
}

export function recordLoginFailure(ip: string, nowMs = Date.now()): void {
  if (loginFailuresByIp.size >= LOGIN_MAX_TRACKED_IPS) {
    sweepExpiredFailures(nowMs);
  }
  const cutoff = nowMs - LOGIN_WINDOW_MS;
  const timestamps = (loginFailuresByIp.get(ip) ?? []).filter((t) => t > cutoff);
  timestamps.push(nowMs);
  loginFailuresByIp.set(ip, timestamps);
}

export function clearLoginFailures(ip: string): void {
  loginFailuresByIp.delete(ip);
}
