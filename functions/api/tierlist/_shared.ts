import {
  DEFAULT_CATEGORY_CONFIGS,
  TIERLIST_CATEGORIES,
  type TierListCategory,
  type TierListCategoryData,
} from '../../../src/sites/gardenleave/tierlist/types';
import {
  MAX_TIER_COUNT,
  MIN_TIER_COUNT,
  normalizeDistributionId,
  VALID_DISTRIBUTION_IDS,
} from '../../../src/sites/tiers/core/tierDistributions';
import type { RankedItem, TierConfig } from '../../../src/sites/tiers/core/types';

export interface TierlistEnv extends Env {
  TIERLIST_ADMIN_PASS_HASH?: string;
  TIERLIST_SESSION_SECRET?: string;
}

export const VALID_CATEGORIES: readonly TierListCategory[] = TIERLIST_CATEGORIES;

export function normalizeStoredTierConfig(config: TierConfig): TierConfig {
  const distribution = normalizeDistributionId(config.distribution);
  if (distribution === config.distribution) {
    return config;
  }
  return {
    ...config,
    distribution,
  };
}

const SESSION_COOKIE_NAME = 'gl_tierlist_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
const MAX_BODY_BYTES = 256 * 1024; // 256 KB hard cap
const MAX_ITEMS_PER_CATEGORY = 500;
const PBKDF2_MAX_ITERATIONS = 100_000;
const CONTROL_OR_WHITESPACE_RE = /[\u0000-\u0020\u007f]/;

export function jsonResponse(
  body: unknown,
  status = 200,
  headers?: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      ...(headers ?? {}),
    },
  });
}

export function isValidCategory(value: unknown): value is TierListCategory {
  return (
    typeof value === 'string' &&
    (VALID_CATEGORIES as readonly string[]).includes(value)
  );
}

/**
 * Rejects cross-origin state-changing requests (defense-in-depth alongside SameSite=Strict).
 */
export function verifySameOrigin(request: Request): boolean {
  const expectedOrigin = new URL(request.url).origin;
  const origin = request.headers.get('Origin');
  if (origin) {
    try {
      return new URL(origin).origin === expectedOrigin;
    } catch {
      return false;
    }
  }

  const fetchSite = request.headers.get('Sec-Fetch-Site')?.toLowerCase();
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    return false;
  }

  const referer = request.headers.get('Referer');
  if (referer) {
    try {
      return new URL(referer).origin === expectedOrigin;
    } catch {
      return false;
    }
  }

  return true;
}

/**
 * Reads a bounded UTF-8 JSON body without buffering arbitrarily large payloads.
 */
export async function readBoundedJson<T = unknown>(
  request: Request,
  maxBytes = MAX_BODY_BYTES
): Promise<{ ok: true; data: T } | { ok: false; status: number; error: string }> {
  const contentLengthHeader = request.headers.get('Content-Length');
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return { ok: false, status: 413, error: 'Request payload is too large.' };
    }
  }

  if (!request.body) {
    return { ok: false, status: 400, error: 'Missing request body.' };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return { ok: false, status: 413, error: 'Request payload is too large.' };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 400, error: 'Failed to read request body.' };
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(merged);
    const data = JSON.parse(text) as T;
    return { ok: true, data };
  } catch {
    return { ok: false, status: 400, error: 'Invalid JSON payload.' };
  }
}

// ---------- Base64URL & Constant-Time Helpers ----------

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(input: string): Uint8Array | null {
  try {
    const padded = input.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const binary = atob(padded + '='.repeat(padLen));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

// ---------- PBKDF2-SHA256 Passphrase Verification ----------

/**
 * Expected format: pbkdf2:<iterations>:<base64url-salt>:<base64url-hash>
 * Cloudflare Workers Web Crypto supports up to 100,000 PBKDF2 iterations.
 */
export async function verifyPassphrase(
  passphrase: string,
  storedHash: string
): Promise<boolean> {
  const parts = storedHash.trim().split(':');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;

  const iterations = Number(parts[1]);
  if (
    !Number.isInteger(iterations) ||
    iterations < 10_000 ||
    iterations > PBKDF2_MAX_ITERATIONS
  ) {
    return false;
  }

  const salt = fromBase64Url(parts[2]);
  const expected = fromBase64Url(parts[3]);
  if (!salt || !expected || salt.length < 8 || expected.length !== 32) {
    return false;
  }

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt,
      iterations,
    },
    keyMaterial,
    expected.length * 8
  );

  return timingSafeEqual(new Uint8Array(derivedBits), expected);
}

// ---------- HMAC-SHA256 Session Cookie ----------

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export async function createSessionToken(secret: string): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const nonceBytes = new Uint8Array(16);
  crypto.getRandomValues(nonceBytes);
  const payload = `v1.${exp}.${toBase64Url(nonceBytes)}`;

  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(payload)
  );
  return `${payload}.${toBase64Url(new Uint8Array(sig))}`;
}

async function verifySessionToken(
  token: string,
  secret: string
): Promise<boolean> {
  const parts = token.split('.');
  if (parts.length !== 4 || parts[0] !== 'v1') return false;

  const exp = Number(parts[1]);
  if (!Number.isInteger(exp) || exp <= Math.floor(Date.now() / 1000)) {
    return false;
  }

  const sigBytes = fromBase64Url(parts[3]);
  if (!sigBytes || sigBytes.length !== 32) return false;

  const payload = `${parts[0]}.${parts[1]}.${parts[2]}`;
  const key = await importHmacKey(secret);
  return crypto.subtle.verify(
    'HMAC',
    key,
    sigBytes,
    new TextEncoder().encode(payload)
  );
}

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get('Cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const k = part.slice(0, eq).trim();
    if (k === name) {
      try {
        return decodeURIComponent(part.slice(eq + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

export async function isAuthenticatedRequest(
  request: Request,
  env: TierlistEnv
): Promise<boolean> {
  const secret = env.TIERLIST_SESSION_SECRET?.trim();
  if (!secret) return false;
  const token = readCookie(request, SESSION_COOKIE_NAME);
  if (!token) return false;
  return verifySessionToken(token, secret);
}

export function buildSessionCookieHeader(
  request: Request,
  token: string,
  maxAgeSeconds = SESSION_TTL_SECONDS
): string {
  const isHttps = new URL(request.url).protocol === 'https:';
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/api/tierlist',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (maxAgeSeconds === 0) {
    attrs.push('Expires=Thu, 01 Jan 1970 00:00:00 GMT');
  }
  if (isHttps) attrs.push('Secure');
  return attrs.join('; ');
}

// ---------- Strict Schema Sanitization & Validation ----------

function sanitizeOptionalString(
  value: unknown,
  maxLen: number
): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

function validateImageReference(
  value: unknown
): { ok: true; value: string | undefined } | { ok: false; error: string } {
  if (value === undefined || value === null || value === '') {
    return { ok: true, value: undefined };
  }
  if (typeof value !== 'string') {
    return { ok: false, error: 'Image must be a URL string.' };
  }
  const trimmed = value.trim();
  if (!trimmed) return { ok: true, value: undefined };
  if (trimmed.length > 1024) {
    return { ok: false, error: 'Image URL is too long (max 1024 characters).' };
  }
  if (CONTROL_OR_WHITESPACE_RE.test(trimmed)) {
    return { ok: false, error: 'Image URL must not contain spaces or control characters.' };
  }
  if (/^data:/i.test(trimmed)) {
    return {
      ok: false,
      error: 'Inline base64 image uploads are disabled. Use an https:// URL or /gardenleave/photos/... path.',
    };
  }
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//')) {
      return { ok: false, error: 'Protocol-relative image URLs are not allowed.' };
    }
    return { ok: true, value: trimmed };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { ok: false, error: 'Image URL must use https:// or a / relative path.' };
    }
    return { ok: true, value: trimmed };
  } catch {
    return { ok: false, error: 'Image must be a valid https:// URL or / relative path.' };
  }
}

export function validateTierConfig(
  raw: unknown
): { ok: true; value: TierConfig } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'tierConfig must be an object.' };
  }
  const obj = raw as Record<string, unknown>;
  const tierCount = Number(obj.tierCount);
  if (!Number.isInteger(tierCount) || tierCount < MIN_TIER_COUNT || tierCount > MAX_TIER_COUNT) {
    return {
      ok: false,
      error: `tierCount must be an integer between ${MIN_TIER_COUNT} and ${MAX_TIER_COUNT}.`,
    };
  }
  if (typeof obj.distribution !== 'string' || !VALID_DISTRIBUTION_IDS.has(obj.distribution)) {
    return { ok: false, error: 'Invalid distribution type.' };
  }
  const spreadZ = Number(obj.spreadZ);
  if (!Number.isFinite(spreadZ) || spreadZ < 1.2 || spreadZ > 2.8) {
    return { ok: false, error: 'spreadZ must be between 1.2 and 2.8.' };
  }
  const pyramidRatio = Number(obj.pyramidRatio);
  if (!Number.isFinite(pyramidRatio) || pyramidRatio < 1.3 || pyramidRatio > 2.5) {
    return { ok: false, error: 'pyramidRatio must be between 1.3 and 2.5.' };
  }

  let customLabels: string[] | undefined;
  if (obj.customLabels !== undefined) {
    if (!Array.isArray(obj.customLabels) || obj.customLabels.length > MAX_TIER_COUNT) {
      return {
        ok: false,
        error: `customLabels must be an array of at most ${MAX_TIER_COUNT} strings.`,
      };
    }
    customLabels = obj.customLabels
      .slice(0, tierCount)
      .map((lbl) => (typeof lbl === 'string' ? lbl.trim().slice(0, 24) : ''));
  }

  return {
    ok: true,
    value: {
      tierCount,
      distribution: obj.distribution as TierConfig['distribution'],
      spreadZ: Math.round(spreadZ * 100) / 100,
      pyramidRatio: Math.round(pyramidRatio * 100) / 100,
      ...(customLabels ? { customLabels } : {}),
    },
  };
}

export function validateItems(
  raw: unknown
): { ok: true; value: RankedItem[] } | { ok: false; error: string } {
  if (!Array.isArray(raw)) {
    return { ok: false, error: 'items must be an array.' };
  }
  if (raw.length > MAX_ITEMS_PER_CATEGORY) {
    return {
      ok: false,
      error: `Too many items (maximum ${MAX_ITEMS_PER_CATEGORY} per category).`,
    };
  }

  const seenIds = new Set<string>();
  const cleaned: RankedItem[] = [];

  for (let i = 0; i < raw.length; i++) {
    const entry = raw[i];
    if (!entry || typeof entry !== 'object') {
      return { ok: false, error: `Item at index ${i} must be an object.` };
    }
    const obj = entry as Record<string, unknown>;
    const rawId = typeof obj.id === 'string' ? obj.id.trim() : '';
    if (!rawId) {
      return { ok: false, error: `Item at index ${i} is missing a valid id.` };
    }
    if (rawId.length > 120) {
      return { ok: false, error: `Item at index ${i} id exceeds 120 characters.` };
    }
    const title = sanitizeOptionalString(obj.title, 160);
    if (!title) {
      return { ok: false, error: `Item "${rawId}" is missing a non-empty title.` };
    }
    if (seenIds.has(rawId)) {
      return { ok: false, error: `Duplicate item id "${rawId}".` };
    }
    seenIds.add(rawId);

    const imageCheck = validateImageReference(obj.image);
    if (!imageCheck.ok) {
      return { ok: false, error: `Item "${title}": ${imageCheck.error}` };
    }

    const createdAt =
      typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt) && obj.createdAt >= 0
        ? Math.floor(obj.createdAt)
        : Date.now();

    const item: RankedItem = {
      id: rawId,
      title,
      createdAt,
    };

    const details = sanitizeOptionalString(obj.details, 2000);
    const date = sanitizeOptionalString(obj.date, 80);
    const city = sanitizeOptionalString(obj.city, 120);
    const country = sanitizeOptionalString(obj.country, 120);
    const flag = sanitizeOptionalString(obj.flag, 16);
    const tag = sanitizeOptionalString(obj.tag, 40);
    const subtitle = sanitizeOptionalString(obj.subtitle, 120);

    if (details) item.details = details;
    if (imageCheck.value) item.image = imageCheck.value;
    if (date) item.date = date;
    if (city) item.city = city;
    if (country) item.country = country;
    if (flag) item.flag = flag;
    if (tag) item.tag = tag;
    if (subtitle) item.subtitle = subtitle;

    cleaned.push(item);
  }

  return { ok: true, value: cleaned };
}

export function defaultCategoryData(category: TierListCategory): TierListCategoryData {
  return {
    category,
    tierConfig: { ...DEFAULT_CATEGORY_CONFIGS[category] },
    items: [],
    version: 0,
    updatedAt: '',
  };
}
