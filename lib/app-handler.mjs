import { gatherEvidence } from './evidence.mjs';
import { analyzeWithAI, followUpAdvisor, verifyAndListModels } from './ai.mjs';
import {
  IS_SERVERLESS,
  appendUsageLog,
  getUsageLogs,
  hashPassword,
  loadStore,
  maskSecret,
  saveStore,
  signSessionToken,
  verifyPassword,
  verifySessionToken
} from './store.mjs';

const COOKIE_NAME = 'ideaforge_session';

export function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...extraHeaders
  });
  res.end(body);
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function isHttpsRequest(req) {
  return String(req.headers['x-forwarded-proto'] || '').toLowerCase() === 'https';
}

function makeSessionCookie(req, token, maxAgeSec = 7 * 24 * 3600) {
  const secure = isHttpsRequest(req) ? '; Secure' : '';
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSec}${secure}`;
}

function clearSessionCookie(req) {
  const secure = isHttpsRequest(req) ? '; Secure' : '';
  return `${COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`;
}

function getSession(req, store) {
  const cookies = parseCookies(req);
  const raw = cookies[COOKIE_NAME];
  if (!raw) return null;
  return verifySessionToken(raw, store.sessionSecret);
}

async function readJsonBody(req, maxBytes = 1024 * 1024) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  if (typeof req.body === 'string') {
    return req.body.trim() ? JSON.parse(req.body) : {};
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      throw new Error('Request payload too large.');
    }
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  return text ? JSON.parse(text) : {};
}

async function verifyGoogleIdToken(credential, expectedClientId) {
  if (!expectedClientId) {
    throw new Error('Google Sign-In is not configured by the Admin yet.');
  }
  const url = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) {
    throw new Error('Google token verification failed.');
  }
  const info = await res.json();
  if (info.aud !== expectedClientId) {
    throw new Error('Google token audience mismatch.');
  }
  if (info.email_verified !== 'true' && info.email_verified !== true) {
    throw new Error('Google email is not verified.');
  }
  return {
    email: String(info.email || '').toLowerCase(),
    name: info.name || info.email || 'Google User',
    picture: info.picture || ''
  };
}

function buildPublicSessionPayload(session, store) {
  const activeProvider = store.defaultProvider || 'gemini';
  const activeKey = store.apiKeys?.[activeProvider] || '';
  return {
    user: session
      ? {
          name: session.name,
          email: session.email || null,
          role: session.role,
          provider: session.authProvider || 'local',
          picture: session.picture || ''
        }
      : null,
    isServerless: IS_SERVERLESS,
    adminConfigured: Boolean(store.adminPassHash || (store.adminEmails && store.adminEmails.length > 0)),
    googleClientId: store.googleClientId || '',
    requireUserLogin: Boolean(store.requireUserLogin),
    allowGuestAnalyze: Boolean(store.allowGuestAnalyze),
    serverEngine: {
      configured: Boolean(activeKey),
      provider: activeProvider,
      model: store.defaultModel || 'gemini-3.5-flash-lite'
    }
  };
}

/**
 * Handle all /api/* routes for both local server.mjs and Vercel serverless functions.
 * Returns true if the request was handled as an API route, false otherwise.
 */
export async function handleApiRequest(req, res, pathname) {
  if (!pathname.startsWith('/api/')) {
    return false;
  }

  try {
    const store = await loadStore();
    const session = getSession(req, store);

    if (req.method === 'GET' && pathname === '/api/health') {
      sendJson(res, 200, { ok: true, service: 'Venture Feasibility Studio', time: new Date().toISOString() });
      return true;
    }

    if (req.method === 'GET' && pathname === '/api/session') {
      sendJson(res, 200, buildPublicSessionPayload(session, store));
      return true;
    }

    if (req.method === 'POST' && pathname === '/api/auth/admin-setup') {
      if (store.adminPassHash) {
        sendJson(res, 403, { error: 'Admin passcode is already configured. Please sign in.' });
        return true;
      }
      const body = await readJsonBody(req);
      const passcode = String(body.passcode || '').trim();
      if (passcode.length < 6) {
        sendJson(res, 400, { error: 'Admin passcode must be at least 6 characters.' });
        return true;
      }
      store.adminPassHash = hashPassword(passcode);
      if (body.adminEmail && String(body.adminEmail).includes('@')) {
        const em = String(body.adminEmail).trim().toLowerCase();
        if (!store.adminEmails.includes(em)) store.adminEmails.push(em);
      }
      await saveStore();

      const payload = {
        role: 'admin',
        name: 'Admin',
        email: store.adminEmails[0] || null,
        authProvider: 'passcode',
        exp: Date.now() + 7 * 24 * 3600 * 1000
      };
      const token = signSessionToken(payload, store.sessionSecret);
      console.info(JSON.stringify({ event: 'admin_setup', role: 'admin', at: new Date().toISOString() }));
      await appendUsageLog({
        event: 'Admin Setup',
        actor: payload.email || 'Admin',
        role: 'admin',
        track: 'passcode',
        topic: 'Initialized Admin account',
        mode: 'auth',
        score: null
      });
      sendJson(res, 200, buildPublicSessionPayload(payload, store), {
        'Set-Cookie': makeSessionCookie(req, token)
      });
      return true;
    }

    if (req.method === 'POST' && pathname === '/api/auth/admin-login') {
      if (!store.adminPassHash) {
        sendJson(res, 400, { error: 'Admin passcode not set up yet. Complete first-run setup.' });
        return true;
      }
      const body = await readJsonBody(req);
      const passcode = String(body.passcode || '');
      if (!verifyPassword(passcode, store.adminPassHash)) {
        sendJson(res, 401, { error: 'Invalid admin passcode.' });
        return true;
      }
      const payload = {
        role: 'admin',
        name: 'Admin',
        email: store.adminEmails[0] || null,
        authProvider: 'passcode',
        exp: Date.now() + 7 * 24 * 3600 * 1000
      };
      const token = signSessionToken(payload, store.sessionSecret);
      console.info(JSON.stringify({ event: 'admin_login', role: 'admin', at: new Date().toISOString() }));
      await appendUsageLog({
        event: 'Admin Sign-In',
        actor: payload.email || 'Admin',
        role: 'admin',
        track: 'passcode',
        topic: 'Signed in via Admin passcode',
        mode: 'auth',
        score: null
      });
      sendJson(res, 200, buildPublicSessionPayload(payload, store), {
        'Set-Cookie': makeSessionCookie(req, token)
      });
      return true;
    }

    if (req.method === 'POST' && pathname === '/api/auth/user-login') {
      const body = await readJsonBody(req);
      const name = String(body.name || '').trim().slice(0, 60);
      if (!name) {
        sendJson(res, 400, { error: 'Please enter your name to sign in as a User.' });
        return true;
      }
      const email = String(body.email || '').trim().toLowerCase().slice(0, 100) || null;
      const payload = {
        role: 'user',
        name,
        email,
        authProvider: 'local-user',
        exp: Date.now() + 7 * 24 * 3600 * 1000
      };
      const token = signSessionToken(payload, store.sessionSecret);
      console.info(JSON.stringify({ event: 'user_login', name, email, role: 'user', at: new Date().toISOString() }));
      await appendUsageLog({
        event: 'Sign-In',
        actor: `${name}${email ? ` (${email})` : ''}`,
        role: 'user',
        track: 'local-user',
        topic: 'Signed in as User',
        mode: 'auth',
        score: null
      });
      sendJson(res, 200, buildPublicSessionPayload(payload, store), {
        'Set-Cookie': makeSessionCookie(req, token)
      });
      return true;
    }

    if (req.method === 'POST' && pathname === '/api/auth/google') {
      const body = await readJsonBody(req);
      const credential = String(body.credential || '').trim();
      if (!credential) {
        sendJson(res, 400, { error: 'Missing Google credential token.' });
        return true;
      }
      const profile = await verifyGoogleIdToken(credential, store.googleClientId);
      const isAdmin = store.adminEmails.includes(profile.email);
      const payload = {
        role: isAdmin ? 'admin' : 'user',
        name: profile.name,
        email: profile.email,
        picture: profile.picture,
        authProvider: 'google',
        exp: Date.now() + 7 * 24 * 3600 * 1000
      };
      const token = signSessionToken(payload, store.sessionSecret);
      console.info(
        JSON.stringify({
          event: 'google_signin',
          name: profile.name,
          email: profile.email,
          role: payload.role,
          at: new Date().toISOString()
        })
      );
      await appendUsageLog({
        event: 'Google Sign-In',
        actor: `${profile.name} (${profile.email})`,
        role: payload.role,
        track: 'google',
        topic: 'Signed in with Google',
        mode: 'auth',
        score: null
      });
      sendJson(res, 200, buildPublicSessionPayload(payload, store), {
        'Set-Cookie': makeSessionCookie(req, token)
      });
      return true;
    }

    if (req.method === 'POST' && pathname === '/api/auth/logout') {
      sendJson(res, 200, buildPublicSessionPayload(null, store), {
        'Set-Cookie': clearSessionCookie(req)
      });
      return true;
    }

    if (pathname.startsWith('/api/admin/')) {
      if (!session || session.role !== 'admin') {
        sendJson(res, 403, { error: 'Admin access required.' });
        return true;
      }

      if (req.method === 'GET' && pathname === '/api/admin/config') {
        sendJson(res, 200, {
          isServerless: IS_SERVERLESS,
          defaultProvider: store.defaultProvider,
          defaultModel: store.defaultModel,
          googleClientId: store.googleClientId,
          adminEmails: store.adminEmails,
          requireUserLogin: Boolean(store.requireUserLogin),
          allowGuestAnalyze: Boolean(store.allowGuestAnalyze),
          keys: {
            gemini: { configured: Boolean(store.apiKeys.gemini), masked: maskSecret(store.apiKeys.gemini) },
            groq: { configured: Boolean(store.apiKeys.groq), masked: maskSecret(store.apiKeys.groq) },
            openrouter: { configured: Boolean(store.apiKeys.openrouter), masked: maskSecret(store.apiKeys.openrouter) }
          },
          usageLog: await getUsageLogs(),
          hasDurableLogs: Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN)
        });
        return true;
      }

      if (req.method === 'POST' && pathname === '/api/admin/config') {
        const body = await readJsonBody(req);
        if (body.defaultProvider && ['gemini', 'groq', 'openrouter'].includes(body.defaultProvider)) {
          store.defaultProvider = body.defaultProvider;
        }
        if (typeof body.defaultModel === 'string' && body.defaultModel.trim()) {
          store.defaultModel = body.defaultModel.trim();
        }
        if (typeof body.googleClientId === 'string') {
          store.googleClientId = body.googleClientId.trim();
        }
        if (Array.isArray(body.adminEmails)) {
          store.adminEmails = body.adminEmails.map((e) => String(e).trim().toLowerCase()).filter(Boolean);
        } else if (typeof body.adminEmailsText === 'string') {
          store.adminEmails = body.adminEmailsText
            .split(/[\s,;]+/)
            .map((e) => e.trim().toLowerCase())
            .filter(Boolean);
        }
        if (typeof body.requireUserLogin === 'boolean') {
          store.requireUserLogin = body.requireUserLogin;
        }
        if (typeof body.allowGuestAnalyze === 'boolean') {
          store.allowGuestAnalyze = body.allowGuestAnalyze;
        }

        for (const p of ['gemini', 'groq', 'openrouter']) {
          if (body.clearKeys?.[p]) {
            store.apiKeys[p] = '';
          } else if (typeof body.apiKeys?.[p] === 'string' && body.apiKeys[p].trim()) {
            store.apiKeys[p] = body.apiKeys[p].trim();
          }
        }

        if (typeof body.newAdminPasscode === 'string' && body.newAdminPasscode.trim()) {
          if (body.newAdminPasscode.trim().length < 6) {
            sendJson(res, 400, { error: 'New admin passcode must be at least 6 characters.' });
            return true;
          }
          store.adminPassHash = hashPassword(body.newAdminPasscode.trim());
        }

        await saveStore();
        sendJson(res, 200, {
          ok: true,
          publicSession: buildPublicSessionPayload(session, store),
          keys: {
            gemini: { configured: Boolean(store.apiKeys.gemini), masked: maskSecret(store.apiKeys.gemini) },
            groq: { configured: Boolean(store.apiKeys.groq), masked: maskSecret(store.apiKeys.groq) },
            openrouter: { configured: Boolean(store.apiKeys.openrouter), masked: maskSecret(store.apiKeys.openrouter) }
          }
        });
        return true;
      }

      if (req.method === 'POST' && pathname === '/api/admin/verify-key') {
        const body = await readJsonBody(req);
        const provider = body.provider || store.defaultProvider || 'gemini';
        const keyToCheck = (body.apiKey && String(body.apiKey).trim()) || store.apiKeys?.[provider] || '';
        const result = await verifyAndListModels({ provider, apiKey: keyToCheck });
        sendJson(res, 200, result);
        return true;
      }
    }

    if (req.method === 'POST' && pathname === '/api/analyze') {
      if (store.requireUserLogin && !session) {
        sendJson(res, 401, { error: 'Sign in required. Please sign in as a User or Admin to run an analysis.' });
        return true;
      }
      if (!session && !store.allowGuestAnalyze) {
        sendJson(res, 401, { error: 'Guest analysis is disabled by Admin. Please sign in first.' });
        return true;
      }

      const body = await readJsonBody(req);
      const intake = body.intake || {};
      if (!intake.topic || !String(intake.topic).trim()) {
        sendJson(res, 400, { error: 'Please enter a topic or idea title.' });
        return true;
      }

      const isAdmin = session?.role === 'admin';
      const provider = isAdmin && body.provider ? body.provider : store.defaultProvider || 'gemini';
      const model = isAdmin && body.model ? body.model : store.defaultModel || 'gemini-3.5-flash-lite';
      const apiKey = (isAdmin && body.apiKey ? String(body.apiKey).trim() : '') || store.apiKeys?.[provider] || '';

      const evidence = await gatherEvidence(intake);
      const analysis = await analyzeWithAI({
        provider,
        apiKey,
        model,
        intake,
        evidence
      });

      await appendUsageLog({
        event: 'Analyze',
        actor: session ? `${session.name}${session.email ? ` (${session.email})` : ''}` : 'Guest',
        role: session?.role || 'guest',
        track: intake.track || 'venture',
        topic: String(intake.topic).slice(0, 120),
        mode: analysis.mode,
        score: analysis.report?.overallScore ?? null
      });

      sendJson(res, 200, { intake, evidence, analysis });
      return true;
    }

    if (req.method === 'POST' && pathname === '/api/followup') {
      if (store.requireUserLogin && !session) {
        sendJson(res, 401, { error: 'Sign in required to use the AI Advisor.' });
        return true;
      }
      if (!session && !store.allowGuestAnalyze) {
        sendJson(res, 401, { error: 'Guest access is disabled by Admin. Please sign in first.' });
        return true;
      }

      const body = await readJsonBody(req);
      if (!body.question || !String(body.question).trim()) {
        sendJson(res, 400, { error: 'Please enter a follow-up question.' });
        return true;
      }

      const isAdmin = session?.role === 'admin';
      const provider = isAdmin && body.provider ? body.provider : store.defaultProvider || 'gemini';
      const model = isAdmin && body.model ? body.model : store.defaultModel || 'gemini-3.5-flash-lite';
      const apiKey = (isAdmin && body.apiKey ? String(body.apiKey).trim() : '') || store.apiKeys?.[provider] || '';

      const result = await followUpAdvisor({
        provider,
        apiKey,
        model,
        intake: body.intake || {},
        evidence: body.evidence || {},
        report: body.report || {},
        history: body.history || [],
        question: body.question
      });
      sendJson(res, 200, result);
      return true;
    }

    sendJson(res, 404, { error: 'API route not found.' });
    return true;
  } catch (err) {
    console.error('[API Error]', err);
    sendJson(res, 500, { error: err.message || 'Internal server error' });
    return true;
  }
}
