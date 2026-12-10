import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.join(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const CONFIG_FILE = path.join(DATA_DIR, 'studio-config.json');
const ENV_FILE = path.join(ROOT_DIR, '.env');

function defaultState() {
  return {
    sessionSecret: crypto.randomBytes(32).toString('hex'),
    adminPassHash: null, // format: salt:hash
    adminEmails: [],
    googleClientId: process.env.GOOGLE_CLIENT_ID || '',
    requireUserLogin: false,
    allowGuestAnalyze: true,
    defaultProvider: 'gemini',
    defaultModel: 'gemini-3.5-flash-lite',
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
  await ensureDir();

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
    // First boot
  }

  const base = defaultState();
  stateCache = {
    ...base,
    ...saved,
    apiKeys: {
      gemini: saved.apiKeys?.gemini || envVars.GEMINI_API_KEY || base.apiKeys.gemini,
      groq: saved.apiKeys?.groq || envVars.GROQ_API_KEY || base.apiKeys.groq,
      openrouter: saved.apiKeys?.openrouter || envVars.OPENROUTER_API_KEY || base.apiKeys.openrouter
    },
    googleClientId: saved.googleClientId || envVars.GOOGLE_CLIENT_ID || base.googleClientId,
    adminEmails: Array.isArray(saved.adminEmails)
      ? saved.adminEmails.map((e) => String(e).trim().toLowerCase()).filter(Boolean)
      : envVars.ADMIN_EMAILS
        ? envVars.ADMIN_EMAILS.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)
        : [],
    usageLog: Array.isArray(saved.usageLog) ? saved.usageLog.slice(0, 100) : []
  };

  await saveStore();
  return stateCache;
}

export async function saveStore() {
  if (!stateCache) return;
  await ensureDir();
  await fs.writeFile(CONFIG_FILE, JSON.stringify(stateCache, null, 2), 'utf8');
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

export async function appendUsageLog(entry) {
  const store = await loadStore();
  store.usageLog = [
    {
      id: crypto.randomUUID(),
      at: new Date().toISOString(),
      ...entry
    },
    ...(store.usageLog || [])
  ].slice(0, 100);
  await saveStore();
}
