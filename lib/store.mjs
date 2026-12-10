import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.join(__dirname, '..');
export const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const DATA_DIR = IS_SERVERLESS ? path.join(os.tmpdir(), 'ideaforge-data') : path.join(ROOT_DIR, 'data');
const CONFIG_FILE = path.join(DATA_DIR, 'studio-config.json');
const ENV_FILE = path.join(ROOT_DIR, '.env');

function parseBoolEnv(val, fallback) {
  if (val === undefined || val === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(val).trim().toLowerCase());
}

function defaultState() {
  const adminPassHash = process.env.ADMIN_PASS_HASH
    ? process.env.ADMIN_PASS_HASH
    : process.env.ADMIN_PASSCODE
      ? hashPassword(process.env.ADMIN_PASSCODE)
      : null;

  return {
    sessionSecret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
    adminPassHash,
    adminEmails: process.env.ADMIN_EMAILS
      ? process.env.ADMIN_EMAILS.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean)
      : [],
    googleClientId: process.env.GOOGLE_CLIENT_ID || '',
    requireUserLogin: parseBoolEnv(process.env.REQUIRE_USER_LOGIN, false),
    allowGuestAnalyze: parseBoolEnv(process.env.ALLOW_GUEST_ANALYZE, true),
    defaultProvider: process.env.DEFAULT_PROVIDER || 'gemini',
    defaultModel: process.env.DEFAULT_MODEL || 'gemini-3.5-flash-lite',
    apiKeys: {
      gemini: process.env.GEMINI_API_KEY || '',
      groq: process.env.GROQ_API_KEY || '',
      openrouter: process.env.OPENROUTER_API_KEY || ''
    },
    usageLog: []
  };
}

let stateCache = null;

function parseDotEnv(text) {
  const out = {};
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

async function ensureDir() {
  await fs.mkdir(DATA_DIR, { recursive: true });
}

export async function loadStore() {
  if (stateCache) return stateCache;

  let envVars = {};
  try {
    const envRaw = await fs.readFile(ENV_FILE, 'utf8');
    envVars = parseDotEnv(envRaw);
  } catch {
    // .env is optional
  }

  let saved = {};
  try {
    const raw = await fs.readFile(CONFIG_FILE, 'utf8');
    saved = JSON.parse(raw);
  } catch {
    // First boot or cold serverless start
  }

  const base = defaultState();
  const envAdminEmails = envVars.ADMIN_EMAILS
    ? envVars.ADMIN_EMAILS.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean)
    : [];

  stateCache = {
    ...base,
    ...saved,
    sessionSecret: process.env.SESSION_SECRET || saved.sessionSecret || base.sessionSecret,
    adminPassHash: saved.adminPassHash || base.adminPassHash,
    apiKeys: {
      gemini: saved.apiKeys?.gemini || envVars.GEMINI_API_KEY || base.apiKeys.gemini,
      groq: saved.apiKeys?.groq || envVars.GROQ_API_KEY || base.apiKeys.groq,
      openrouter: saved.apiKeys?.openrouter || envVars.OPENROUTER_API_KEY || base.apiKeys.openrouter
    },
    googleClientId: saved.googleClientId || envVars.GOOGLE_CLIENT_ID || base.googleClientId,
    adminEmails:
      Array.isArray(saved.adminEmails) && saved.adminEmails.length
        ? saved.adminEmails.map((e) => String(e).trim().toLowerCase()).filter(Boolean)
        : base.adminEmails.length
          ? base.adminEmails
          : envAdminEmails,
    usageLog: Array.isArray(saved.usageLog) ? saved.usageLog.slice(0, 100) : []
  };

  await saveStore();
  return stateCache;
}

export async function saveStore() {
  if (!stateCache) return;
  try {
    await ensureDir();
    await fs.writeFile(CONFIG_FILE, JSON.stringify(stateCache, null, 2), 'utf8');
  } catch {
    // Ignore write failures on read-only serverless filesystems
  }
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(keyHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function signSessionToken(payload, secret) {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifySessionToken(token, secret) {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expectedSig = crypto.createHmac('sha256', secret).update(data).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (parsed.exp && Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function maskSecret(value) {
  const s = String(value || '').trim();
  if (!s) return '';
  if (s.length <= 8) return '••••••••';
  return `${s.slice(0, 4)}••••••••${s.slice(-4)}`;
}

async function upstashCommand(commandParts) {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(commandParts),
    signal: AbortSignal.timeout(4000)
  });
  if (!res.ok) return null;
  const data = await res.json().catch(() => null);
  return data?.result ?? null;
}

export async function appendUsageLog(entry) {
  const store = await loadStore();
  const record = {
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    ...entry
  };
  store.usageLog = [record, ...(store.usageLog || [])].slice(0, 100);
  await saveStore();

  // Optional durable audit log across Vercel serverless cold starts
  await upstashCommand(['LPUSH', 'ideaforge:audit_log', JSON.stringify(record)]).catch(() => null);
  await upstashCommand(['LTRIM', 'ideaforge:audit_log', 0, 99]).catch(() => null);
}

export async function getUsageLogs() {
  const store = await loadStore();
  try {
    const rawList = await upstashCommand(['LRANGE', 'ideaforge:audit_log', 0, 99]);
    if (Array.isArray(rawList)) {
      return rawList
        .map((item) => {
          try {
            return JSON.parse(item);
          } catch {
            return null;
          }
        })
        .filter(Boolean);
    }
  } catch {
    // Fallback to local/warm store
  }
  return store.usageLog || [];
}
