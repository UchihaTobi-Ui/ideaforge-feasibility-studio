const STORAGE_KEYS = {
  history: 'ideaforge_saved_reports_v1',
  theme: 'ideaforge_theme_v1'
};

const PROVIDER_DEFAULTS = {
  gemini: ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.8-pro'],
  groq: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'qwen/qwen3-32b'],
  openrouter: [
    'meta-llama/llama-3.3-70b-instruct:free',
    'google/gemini-2.0-flash-exp:free',
    'deepseek/deepseek-r1:free',
    'qwen/qwen-2.5-72b-instruct:free'
  ]
};

const PRESETS = {
  venture: {
    track: 'venture',
    topic: 'Offline-First AI Triage Copilot for Rural PHCs & ASHA Workers',
    domain: 'HealthTech / Bharat Clinical AI',
    searchKeywords: 'clinical triage rural health offline AI',
    pitch: 'We help rural ASHA workers and Primary Health Centres screen patients in <90 seconds using an offline-first vernacular voice & symptom copilot.',
    problem: 'Rural PHCs face acute doctor shortages and patchy 4G connectivity; ASHA workers rely on paper registers, causing delayed high-risk referrals and 3+ hour outpatient queues.',
    audience: 'ASHA workers, ANMs, and Primary Health Centre staff across India',
    marketFocus: 'India — Tier-2/3 & Rural Bharat (Vernacular / Mobile-First)',
    geography: 'Tier-3 districts (UP, Bihar, Odisha, Rajasthan)',
    proposedSolution: 'Android app running quantized local speech-to-text + Bhashini translation + structured clinical decision trees synced via SMS/opportunistic Wi-Fi to ABDM-linked district hospitals.',
    coreFeatures: 'Indic voice intake (Hindi/Marathi/Odia), Red-flag symptom escalation, Offline patient queue, ABDM-ready referral slip, SMS sync fallback',
    differentiator: 'Works 100% offline on ₹7,000 Android phones with deterministic clinical guardrails rather than unverified LLM chat.',
    teamSize: '2 full-stack engineers, 1 ML engineer, 1 MBBS clinical advisor',
    timeline: '4 months to 5-PHC pilot',
    budget: '< ₹15,000 (Student / Bootstrap)',
    techConstraints: '3GB RAM Android devices, intermittent 4G, DPDP Act 2023 & ABDM clinical safety',
    successGoal: 'Deploy 5-PHC district pilot and apply for DST NIDHI-PRAYAS / SISFS grant'
  },
  project: {
    track: 'project',
    topic: 'Mandi & Cold-Chain Spoilage + e-NAM Price Copilot for FPOs',
    domain: 'AgriTech / Supply Chain',
    searchKeywords: 'agricultural cold chain monitoring crop price prediction',
    pitch: 'Low-cost IoT + WhatsApp decision assistant helping Indian Farmer Producer Organizations cut post-harvest spoilage and pick the best mandi via e-NAM price trends.',
    problem: 'Smallholder FPOs lose 18–25% of perishable produce in transit/storage and sell below fair value due to fragmented mandi price visibility.',
    audience: 'Farmer Producer Organizations (FPOs), cold storage operators, and mandi aggregators',
    marketFocus: 'India — Tier-2/3 & Rural Bharat (Vernacular / Mobile-First)',
    geography: 'Maharashtra, MP & Punjab agricultural belts',
    proposedSolution: 'ESP32 temperature/humidity telemetry + e-NAM mandi price scraper feeding a lightweight spoilage-risk engine that sends Hindi/Marathi WhatsApp & IVR alerts.',
    coreFeatures: 'Cold-room threshold alerts on WhatsApp, Nearby mandi price comparison, Spoilage countdown score, FPO batch ledger, Regional language voice summary',
    differentiator: 'Zero-app WhatsApp/IVR delivery for farmers paired with sub-₹1,500 DIY sensor nodes.',
    teamSize: '3 final-year B.Tech (CSE + ECE) students',
    timeline: '10 weeks (Capstone)',
    budget: '₹0 (Free tiers / open source only)',
    techConstraints: 'Simulates ESP32 MQTT stream if field hardware limited; zero recurring cloud spend',
    successGoal: 'Demonstrate 25% spoilage alert lead-time improvement in capstone evaluation'
  },
  hackathon: {
    track: 'hackathon',
    topic: 'JanSetu: Bhashini Voice Copilot for Govt Schemes & Citizen Legal Aid',
    domain: 'GovTech / Social Impact (SIH)',
    searchKeywords: 'multilingual voice assistant government schemes NLP',
    pitch: 'Voice-first vernacular copilot using Bhashini and DigiLocker eligibility rules so citizens discover welfare schemes and draft grievances in 22 Indian languages.',
    problem: 'Millions of eligible citizens miss central/state welfare schemes (PM-KISAN, Ayushman Bharat, state scholarships) because portals are English-heavy and form rules are complex.',
    audience: 'Rural/semi-urban citizens, CSC (Common Service Centre) operators, and students',
    marketFocus: 'India — Smart India Hackathon (SIH) / Campus',
    geography: 'Pan-India (22 Scheduled Languages)',
    proposedSolution: 'Browser/PWA voice interface routing Indic speech through Bhashini ASR/TTS + deterministic eligibility tree + RAG over official scheme PDFs, outputting pre-filled checklists.',
    coreFeatures: 'Live Indic voice Q&A, Eligibility verifier (income/caste/state), Step-by-step DigiLocker document checklist, Grievance letter generator, Audio playback',
    differentiator: 'Zero typing required—works via 20-second voice query with verifiable source citations from official scheme PDFs.',
    teamSize: '4 B.Tech hackers (2 full-stack, 1 AI/ML, 1 UI/pitch)',
    timeline: '36 hours (Smart India Hackathon)',
    budget: '₹0 (Free tiers / open source only)',
    techConstraints: 'Must run reliably during live 3-minute SIH jury demo with fallback if external TTS lags',
    successGoal: 'Win Smart India Hackathon (SIH) Grand Finale in GovTech / Public Service track'
  }
};

const state = {
  track: 'venture',
  session: null,
  currentResult: null,
  advisorHistory: [],
  savedReports: [],
  pendingClearKeys: {},
  gisLoadedClientId: null
};

const el = (id) => document.getElementById(id);

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function scoreColor(score) {
  if (score >= 75) return 'var(--emerald)';
  if (score >= 55) return 'var(--amber)';
  return 'var(--rose)';
}

async function readApiJson(res) {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return { error: text ? text.slice(0, 200) : `HTTP ${res.status}` };
  }
}

/* Initialization */
async function init() {
  loadTheme();
  loadHistory();
  bindEvents();
  await refreshSession();
}

function loadTheme() {
  const saved = localStorage.getItem(STORAGE_KEYS.theme) || 'dark';
  document.documentElement.setAttribute('data-theme', saved);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme') || 'dark';
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem(STORAGE_KEYS.theme, next);
}

/* Session & Role Management */
async function refreshSession() {
  try {
    const res = await fetch('/api/session');
    const data = await readApiJson(res);
    state.session = data;
    applySessionToUI(data);
  } catch (err) {
    console.error('Session load failed:', err);
  }
}

function applySessionToUI(sess) {
  const user = sess.user;
  const isAdmin = user?.role === 'admin';
  const engineReady = Boolean(sess.serverEngine?.configured);

  // Engine status pill (never exposes secret key to users!)
  const pill = el('engine-status-pill');
  if (engineReady) {
    pill.textContent = isAdmin
      ? `Engine: ${sess.serverEngine.provider} (${sess.serverEngine.model})`
      : 'AI Engine: Ready';
    pill.className = 'status-pill status-ok';
  } else {
    pill.textContent = isAdmin ? 'No API Key Saved' : 'Preview Mode';
    pill.className = 'status-pill status-neutral';
  }

  // Submit note
  el('submit-mode-note').textContent = engineReady
    ? 'Live GitHub, OpenAlex & Hacker News data + persistent server AI engine ready.'
    : 'Running in Live Data Empirical Preview. Admin can configure a persistent free API key in Admin Console.';

  // Admin Console button ONLY for Admins
  el('btn-admin-console').classList.toggle('hidden', !isAdmin);

  // User chip vs Sign In button
  if (user) {
    el('auth-user-chip').classList.remove('hidden');
    el('btn-open-signin').classList.add('hidden');
    el('auth-name').textContent = user.name || 'User';
    el('auth-role-badge').textContent = isAdmin ? 'Admin' : 'User';
    el('auth-role-badge').className = `pill ${isAdmin ? 'pill-indigo' : 'pill-emerald'}`;
    if (user.picture) {
      el('auth-avatar').src = user.picture;
      el('auth-avatar').classList.remove('hidden');
    } else {
      el('auth-avatar').classList.add('hidden');
    }
  } else {
    el('auth-user-chip').classList.add('hidden');
    el('btn-open-signin').classList.remove('hidden');
    el('btn-open-signin').textContent = sess.adminConfigured ? 'Sign In' : 'Setup Admin / Sign In';
  }

  // Access notice banner
  const banner = el('access-banner');
  const bannerText = el('access-banner-text');
  const bannerBtn = el('btn-banner-action');

  if (!sess.adminConfigured) {
    banner.classList.remove('hidden');
    bannerText.textContent = 'First-time setup: Initialize your Admin account to store a persistent free API key and enable Google Sign-In.';
    bannerBtn.textContent = 'Setup Admin';
    bannerBtn.onclick = () => openSignInModal('admin');
  } else if (isAdmin && !engineReady) {
    banner.classList.remove('hidden');
    bannerText.textContent = 'You are signed in as Admin, but no server API key is saved yet. Add your key once so all users can run AI feasibility reports without entering keys.';
    bannerBtn.textContent = 'Open Admin Console';
    bannerBtn.onclick = openAdminConsole;
  } else if (!user && sess.requireUserLogin) {
    banner.classList.remove('hidden');
    bannerText.textContent = 'Sign-in is required by Admin before running an analysis.';
    bannerBtn.textContent = 'Sign In';
    bannerBtn.onclick = () => openSignInModal('user');
  } else {
    banner.classList.add('hidden');
  }

  // Configure Sign-In modal state (first-run vs login)
  el('admin-setup-block').classList.toggle('hidden', Boolean(sess.adminConfigured));
  el('admin-login-block').classList.toggle('hidden', !sess.adminConfigured);

  // Google Sign-In initialization
  renderGoogleSignInArea(sess);
}

function renderGoogleSignInArea(sess) {
  const hint = el('google-signin-hint');
  const container = el('google-btn-render');

  if (!sess.googleClientId) {
    container.innerHTML = '';
    hint.textContent = 'Google Sign-In is not configured yet. An Admin can add a Google OAuth Client ID in Admin Console -> Google Sign-In & Policies.';
    return;
  }

  hint.textContent = 'Sign in with your Google account. Authorized Admin emails automatically receive Admin access; all other accounts receive User access.';
  loadGoogleIdentityScript(sess.googleClientId);
}

function loadGoogleIdentityScript(clientId) {
  const renderBtn = () => {
    if (!window.google?.accounts?.id) return;
    if (state.gisLoadedClientId !== clientId) {
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: handleGoogleCredentialResponse
      });
      state.gisLoadedClientId = clientId;
    }
    const container = el('google-btn-render');
    container.innerHTML = '';
    window.google.accounts.id.renderButton(container, {
      theme: 'outline',
      size: 'large',
      width: 280,
      text: 'continue_with'
    });
  };

  if (window.google?.accounts?.id) {
    renderBtn();
    return;
  }

  if (!document.getElementById('google-gsi-script')) {
    const script = document.createElement('script');
    script.id = 'google-gsi-script';
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = renderBtn;
    script.onerror = () => {
      el('google-signin-hint').textContent = 'Could not load Google Sign-In script (check network). Use User or Admin passcode sign-in below.';
    };
    document.head.appendChild(script);
  }
}

async function handleGoogleCredentialResponse(response) {
  hideAuthError();
  try {
    const res = await fetch('/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential: response.credential })
    });
    const data = await readApiJson(res);
    if (!res.ok) throw new Error(data.error || 'Google Sign-In failed');
    state.session = data;
    applySessionToUI(data);
    closeModals();
  } catch (err) {
    showAuthError(err.message);
  }
}

function showAuthError(msg) {
  const box = el('auth-error');
  box.textContent = msg;
  box.classList.remove('hidden');
}

function hideAuthError() {
  el('auth-error').classList.add('hidden');
}

function openSignInModal(defaultTab = 'user') {
  hideAuthError();
  switchAuthTab(defaultTab);
  openModal('modal-signin');
  if (state.session?.googleClientId) {
    loadGoogleIdentityScript(state.session.googleClientId);
  }
}

function switchAuthTab(tab) {
  document.querySelectorAll('.auth-tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.authTab === tab));
  el('form-user-login').classList.toggle('hidden', tab !== 'user');
  el('form-admin-auth').classList.toggle('hidden', tab !== 'admin');
}

/* Admin Console */
async function openAdminConsole() {
  if (state.session?.user?.role !== 'admin') return;
  el('admin-save-status').textContent = '';
  state.pendingClearKeys = {};
  openModal('modal-admin');

  try {
    const res = await fetch('/api/admin/config');
    const cfg = await readApiJson(res);
    if (!res.ok) throw new Error(cfg.error || 'Failed to load admin config');

    el('adm-default-provider').value = cfg.defaultProvider || 'gemini';
    populateAdminModels(cfg.defaultProvider || 'gemini', cfg.defaultModel);

    for (const p of ['gemini', 'groq', 'openrouter']) {
      const k = cfg.keys?.[p] || {};
      const badge = el(`adm-status-${p}`);
      badge.textContent = k.configured ? `Saved (${k.masked})` : 'Not set';
      badge.className = `pill ${k.configured ? 'pill-emerald' : 'pill-neutral'}`;
      el(`adm-key-${p}`).value = '';
    }

    el('adm-google-client-id').value = cfg.googleClientId || '';
    el('adm-admin-emails').value = (cfg.adminEmails || []).join(', ');
    el('adm-require-login').checked = Boolean(cfg.requireUserLogin);
    el('adm-allow-guest').checked = Boolean(cfg.allowGuestAnalyze);
    el('adm-new-passcode').value = '';

    renderUsageLog(cfg.usageLog || [], Boolean(cfg.hasDurableLogs), Boolean(cfg.isServerless));
  } catch (err) {
    el('admin-save-status').textContent = `Error: ${err.message}`;
  }
}

function populateAdminModels(provider, preferredModel = '') {
  const list = PROVIDER_DEFAULTS[provider] || PROVIDER_DEFAULTS.gemini;
  const select = el('adm-default-model');
  const options = preferredModel && !list.includes(preferredModel) ? [preferredModel, ...list] : list;
  select.innerHTML = options.map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('');
  if (preferredModel) select.value = preferredModel;
}

function renderUsageLog(logs, hasDurableLogs = false, isServerless = false) {
  const note = el('adm-logs-note');
  if (note) {
    if (hasDurableLogs) {
      note.textContent = 'Durable database logging is active (Upstash Redis). Sign-ins and analyses persist across restarts.';
    } else if (isServerless) {
      note.textContent = 'Every Google Sign-In and analysis is logged in Vercel Project -> Logs. This table shows the active serverless instance (add UPSTASH_REDIS_REST_URL & UPSTASH_REDIS_REST_TOKEN for permanent DB history).';
    } else {
      note.textContent = 'Showing persistent local sign-in and analysis logs.';
    }
  }
  const tbody = el('adm-usage-tbody');
  if (!logs.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="muted">No sign-ins or analyses logged yet.</td></tr>';
    return;
  }
  tbody.innerHTML = logs
    .map(
      (l) => `
      <tr>
        <td class="mono">${escapeHtml((l.at || '').slice(0, 19).replace('T', ' '))}</td>
        <td><span class="pill ${l.mode === 'auth' ? 'pill-emerald' : 'pill-neutral'}">${escapeHtml(l.event || 'Analyze')}</span></td>
        <td>${escapeHtml(l.actor || 'Guest')}</td>
        <td><span class="pill ${l.role === 'admin' ? 'pill-indigo' : 'pill-neutral'}">${escapeHtml(l.role || 'guest')}</span></td>
        <td>${escapeHtml(l.topic || '')}</td>
        <td class="mono">${l.score !== null && l.score !== undefined ? `${l.score}/100` : '--'}</td>
      </tr>
    `
    )
    .join('');
}

async function handleVerifyAdminKey(provider) {
  const inputVal = el(`adm-key-${provider}`).value.trim();
  const badge = el(`adm-status-${provider}`);
  badge.textContent = 'Verifying...';
  badge.className = 'pill pill-neutral';

  try {
    const res = await fetch('/api/admin/verify-key', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider, apiKey: inputVal })
    });
    const data = await readApiJson(res);
    if (!res.ok) throw new Error(data.error || 'Verification failed');

    badge.textContent = `Verified (${data.models.length} models)`;
    badge.className = 'pill pill-emerald';
    if (el('adm-default-provider').value === provider && data.models?.length) {
      const sel = el('adm-default-model');
      sel.innerHTML = data.models.map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('');
    }
  } catch (err) {
    badge.textContent = err.message.slice(0, 38);
    badge.className = 'pill pill-rose';
  }
}

async function handleSaveAdminConfig(e) {
  e.preventDefault();
  const statusEl = el('admin-save-status');
  statusEl.textContent = 'Saving...';
  el('btn-save-admin').disabled = true;

  try {
    const payload = {
      defaultProvider: el('adm-default-provider').value,
      defaultModel: el('adm-default-model').value,
      googleClientId: el('adm-google-client-id').value.trim(),
      adminEmailsText: el('adm-admin-emails').value,
      requireUserLogin: el('adm-require-login').checked,
      allowGuestAnalyze: el('adm-allow-guest').checked,
      newAdminPasscode: el('adm-new-passcode').value.trim(),
      apiKeys: {
        gemini: el('adm-key-gemini').value.trim(),
        groq: el('adm-key-groq').value.trim(),
        openrouter: el('adm-key-openrouter').value.trim()
      },
      clearKeys: state.pendingClearKeys
    };

    const res = await fetch('/api/admin/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await readApiJson(res);
    if (!res.ok) throw new Error(data.error || 'Save failed');

    state.pendingClearKeys = {};
    if (data.publicSession) {
      state.session = data.publicSession;
      applySessionToUI(data.publicSession);
    }
    for (const p of ['gemini', 'groq', 'openrouter']) {
      const k = data.keys?.[p] || {};
      const badge = el(`adm-status-${p}`);
      badge.textContent = k.configured ? `Saved (${k.masked})` : 'Not set';
      badge.className = `pill ${k.configured ? 'pill-emerald' : 'pill-neutral'}`;
      el(`adm-key-${p}`).value = '';
    }
    el('adm-new-passcode').value = '';
    statusEl.textContent = 'Admin settings saved to server. Keys persist across restarts.';
  } catch (err) {
    statusEl.textContent = `Save failed: ${err.message}`;
  } finally {
    el('btn-save-admin').disabled = false;
  }
}

/* Event Bindings */
function bindEvents() {
  el('btn-theme').addEventListener('click', toggleTheme);
  el('btn-open-signin').addEventListener('click', () => openSignInModal(state.session?.adminConfigured ? 'user' : 'admin'));
  el('btn-admin-console').addEventListener('click', openAdminConsole);
  el('btn-logout').addEventListener('click', async () => {
    const res = await fetch('/api/auth/logout', { method: 'POST' });
    const data = await readApiJson(res);
    state.session = data;
    applySessionToUI(data);
  });

  document.querySelectorAll('.auth-tab-btn').forEach((b) => {
    b.addEventListener('click', () => switchAuthTab(b.dataset.authTab));
  });

  document.querySelectorAll('.admin-tab-btn').forEach((b) => {
    b.addEventListener('click', () => {
      document.querySelectorAll('.admin-tab-btn').forEach((x) => x.classList.toggle('active', x === b));
      document.querySelectorAll('.admin-panel').forEach((p) => p.classList.toggle('active', p.id === `admin-panel-${b.dataset.adminTab}`));
    });
  });

  el('adm-default-provider').addEventListener('change', () => {
    populateAdminModels(el('adm-default-provider').value);
  });

  document.querySelectorAll('.btn-verify-adm').forEach((btn) => {
    btn.addEventListener('click', () => handleVerifyAdminKey(btn.dataset.provider));
  });

  document.querySelectorAll('.btn-clear-adm').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = btn.dataset.provider;
      state.pendingClearKeys[p] = true;
      el(`adm-key-${p}`).value = '';
      const badge = el(`adm-status-${p}`);
      badge.textContent = 'Marked to clear (save to apply)';
      badge.className = 'pill pill-amber';
    });
  });

  el('form-user-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    hideAuthError();
    try {
      const res = await fetch('/api/auth/user-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: el('user-login-name').value.trim(),
          email: el('user-login-email').value.trim()
        })
      });
      const data = await readApiJson(res);
      if (!res.ok) throw new Error(data.error || 'User sign-in failed');
      state.session = data;
      applySessionToUI(data);
      closeModals();
    } catch (err) {
      showAuthError(err.message);
    }
  });

  el('form-admin-auth').addEventListener('submit', async (e) => {
    e.preventDefault();
    hideAuthError();
    const isSetup = !state.session?.adminConfigured;
    try {
      const endpoint = isSetup ? '/api/auth/admin-setup' : '/api/auth/admin-login';
      const body = isSetup
        ? {
            passcode: el('admin-setup-passcode').value,
            adminEmail: el('admin-setup-email').value.trim()
          }
        : { passcode: el('admin-login-passcode').value };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await readApiJson(res);
      if (!res.ok) throw new Error(data.error || 'Admin authentication failed');
      state.session = data;
      applySessionToUI(data);
      closeModals();
      if (isSetup) openAdminConsole();
    } catch (err) {
      showAuthError(err.message);
    }
  });

  el('form-admin-config').addEventListener('submit', handleSaveAdminConfig);

  document.querySelectorAll('.track-card').forEach((btn) => {
    btn.addEventListener('click', () => selectTrack(btn.dataset.track));
  });

  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => loadPreset(btn.dataset.preset));
  });

  el('btn-clear-form').addEventListener('click', () => {
    el('intake-form').reset();
    hideError();
  });

  el('intake-form').addEventListener('submit', handleAnalyzeSubmit);

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  el('btn-save-history').addEventListener('click', saveCurrentReport);
  el('btn-export-md').addEventListener('click', exportMarkdown);
  el('btn-print').addEventListener('click', () => window.print());
  el('btn-copy-pitch').addEventListener('click', copyPitch);

  document.querySelectorAll('.advisor-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      el('advisor-input').value = chip.textContent;
      el('advisor-form').requestSubmit();
    });
  });
  el('advisor-form').addEventListener('submit', handleAdvisorSubmit);

  el('btn-history').addEventListener('click', () => {
    renderHistoryList();
    openModal('modal-history');
  });
  document.querySelectorAll('.modal-close, .modal-backdrop').forEach((node) => {
    node.addEventListener('click', closeModals);
  });
}

function openModal(id) {
  el(id).classList.remove('hidden');
}

function closeModals() {
  document.querySelectorAll('.modal').forEach((m) => m.classList.add('hidden'));
}

function selectTrack(track) {
  state.track = track;
  document.querySelectorAll('.track-card').forEach((c) => {
    c.classList.toggle('active', c.dataset.track === track);
  });

  const timelineInput = el('field-timeline');
  const goalInput = el('field-goal');
  if (track === 'hackathon') {
    timelineInput.placeholder = 'e.g., 24 hours, 36 hours (SIH), 48 hours';
    goalInput.placeholder = 'e.g., Win Smart India Hackathon (SIH) / Best AI Hack';
  } else if (track === 'project') {
    timelineInput.placeholder = 'e.g., 6 weeks, 1 semester (B.Tech Capstone)';
    goalInput.placeholder = 'e.g., Working prototype + benchmark report';
  } else {
    timelineInput.placeholder = 'e.g., 3 months to MVP, 6 months to launch';
    goalInput.placeholder = 'e.g., 100 paying users / ₹1L MRR / SISFS grant';
  }
}

function loadPreset(name) {
  const p = PRESETS[name];
  if (!p) return;
  selectTrack(p.track);
  el('field-topic').value = p.topic;
  el('field-domain').value = p.domain;
  el('field-keywords').value = p.searchKeywords;
  el('field-pitch').value = p.pitch;
  el('field-problem').value = p.problem;
  el('field-audience').value = p.audience;
  if (p.marketFocus) el('field-market-focus').value = p.marketFocus;
  el('field-geography').value = p.geography;
  el('field-solution').value = p.proposedSolution;
  el('field-features').value = p.coreFeatures;
  el('field-diff').value = p.differentiator;
  el('field-team').value = p.teamSize;
  el('field-timeline').value = p.timeline;
  el('field-budget').value = p.budget;
  el('field-constraints').value = p.techConstraints;
  el('field-goal').value = p.successGoal;
}

function collectIntake() {
  const form = el('intake-form');
  const fd = new FormData(form);
  const intake = { track: state.track };
  for (const [k, v] of fd.entries()) {
    intake[k] = String(v).trim();
  }
  return intake;
}

function showError(msg) {
  const box = el('error-banner');
  box.textContent = msg;
  box.classList.remove('hidden');
}

function hideError() {
  el('error-banner').classList.add('hidden');
}

async function handleAnalyzeSubmit(e) {
  e.preventDefault();
  hideError();

  if (state.session?.requireUserLogin && !state.session?.user) {
    openSignInModal('user');
    showAuthError('Please sign in to run a feasibility analysis.');
    return;
  }

  const intake = collectIntake();
  if (!intake.topic) {
    showError('Please enter a Topic / Idea Title.');
    return;
  }

  el('btn-analyze').disabled = true;
  el('loading-panel').classList.remove('hidden');
  el('step-evidence').classList.add('active');
  el('step-ai').classList.remove('active');

  const timer = setTimeout(() => {
    el('step-ai').classList.add('active');
  }, 1400);

  try {
    const res = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ intake })
    });
    const data = await readApiJson(res);
    if (res.status === 401) {
      openSignInModal('user');
      showAuthError(data.error || 'Sign in required.');
      return;
    }
    if (!res.ok) throw new Error(data.error || 'Analysis failed');

    state.currentResult = data;
    state.advisorHistory = [];
    el('advisor-messages').innerHTML = '';
    renderDashboard(data);
    el('dashboard-section').classList.remove('hidden');
    el('dashboard-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) {
    showError(`Analysis failed: ${err.message}`);
  } finally {
    clearTimeout(timer);
    el('loading-panel').classList.add('hidden');
    el('btn-analyze').disabled = false;
  }
}

/* Dashboard Rendering */
function renderDashboard({ intake, evidence, analysis }) {
  const report = analysis.report;

  const trackLabels = { venture: 'New Venture', project: 'Technical Project', hackathon: 'Hackathon' };
  el('out-track-badge').textContent = trackLabels[intake.track] || intake.track;
  el('out-mode-badge').textContent = analysis.mode === 'ai-grounded' ? 'AI-Grounded + Live Data' : 'Empirical Preview';
  el('out-mode-badge').className = `pill ${analysis.mode === 'ai-grounded' ? 'pill-emerald' : 'pill-amber'}`;
  el('out-model-badge').textContent = state.session?.user?.role === 'admin' ? analysis.modelUsed : 'IdeaForge Engine';

  const score = report.overallScore;
  const circumference = 2 * Math.PI * 58;
  const offset = circumference * (1 - score / 100);
  const circle = el('gauge-progress');
  circle.style.strokeDashoffset = String(offset);
  circle.style.stroke = scoreColor(score);
  el('out-overall-score').textContent = score;
  el('out-verdict').textContent = report.verdict;
  el('out-verdict').style.color = scoreColor(score);

  el('out-title').textContent = intake.topic;
  el('out-summary').textContent = report.executiveSummary;

  const sig = evidence.signals || {};
  el('out-empirical-strip').innerHTML = `
    <div class="signal-chip">GitHub Repos: <strong>${(sig.githubRepoCount || 0).toLocaleString()}</strong></div>
    <div class="signal-chip">Scholarly Papers: <strong>${(sig.academicPaperCount || 0).toLocaleString()}</strong></div>
    <div class="signal-chip">HN Discussions: <strong>${(sig.hnDiscussionCount || 0).toLocaleString()}</strong></div>
    <div class="signal-chip">Research Trend: <strong>${escapeHtml(sig.researchMomentumLabel || 'N/A')}</strong></div>
  `;

  const dims = [
    { key: 'technicalFeasibility', label: 'Technical' },
    { key: 'marketDemand', label: 'Demand' },
    { key: 'differentiation', label: 'Moat / Diff' },
    { key: 'executionFit', label: 'Execution Fit' },
    { key: 'impactPotential', label: 'Impact' }
  ];

  el('dimension-cards').innerHTML = dims
    .map((d) => {
      const item = report.dimensionScores[d.key] || { score: 0, rationale: '' };
      const color = scoreColor(item.score);
      return `
        <div class="dim-card">
          <div class="dim-head">
            <span>${d.label}</span>
            <span class="dim-score" style="color:${color}">${item.score}/100</span>
          </div>
          <div class="dim-bar"><div class="dim-bar-fill" style="width:${item.score}%;background:${color}"></div></div>
          <p class="dim-rationale">${escapeHtml(item.rationale)}</p>
        </div>
      `;
    })
    .join('');

  renderRadarChart(
    dims.map((d) => ({
      label: d.label,
      score: report.dimensionScores[d.key]?.score || 0
    }))
  );

  const sol = report.recommendedSolution || {};
  el('out-value-prop').textContent = sol.coreValueProposition || '';
  el('out-architecture').textContent = sol.architectureOverview || '';
  el('out-must-build').innerHTML = (sol.mvpScope?.mustBuildNow || []).map((x) => `<li>${escapeHtml(x)}</li>`).join('');
  el('out-cut-defer').innerHTML = (sol.mvpScope?.cutOrDefer || []).map((x) => `<li>${escapeHtml(x)}</li>`).join('');
  el('out-tech-stack').innerHTML = (sol.techStack || [])
    .map(
      (row) => `
      <tr>
        <td><strong>${escapeHtml(row.layer)}</strong></td>
        <td>${escapeHtml(row.recommendation)}</td>
        <td>${escapeHtml(row.whyItFits)}</td>
        <td class="mono">${escapeHtml(row.estimatedCost)}</td>
      </tr>
    `
    )
    .join('');

  el('out-verified-facts').innerHTML = (report.dataBackedInsights?.verifiedFacts || [])
    .map((x) => `<li>${escapeHtml(x)}</li>`)
    .join('');
  el('out-assumptions').innerHTML = (report.dataBackedInsights?.assumptionsToValidate || [])
    .map((x) => `<li>${escapeHtml(x)}</li>`)
    .join('');

  el('out-competitors').innerHTML = (report.competitiveLandscape || [])
    .map(
      (c) => `
      <tr>
        <td><strong>${escapeHtml(c.name)}</strong></td>
        <td><span class="pill pill-neutral">${escapeHtml(c.category)}</span></td>
        <td>${escapeHtml(c.strength)}</td>
        <td>${escapeHtml(c.gapYouCanExploit)}</td>
      </tr>
    `
    )
    .join('');

  renderTrendChart(evidence.openAlex?.trend || [], evidence.queryUsed);

  const papers = evidence.openAlex?.topPapers || [];
  el('out-papers').innerHTML = papers.length
    ? papers
        .map(
          (p) => `
        <div class="ev-item">
          <div class="ev-title-row">
            <a class="ev-title" href="${escapeHtml(p.url)}" target="_blank" rel="noopener">${escapeHtml(p.title)}</a>
            <span class="ev-meta">${p.citations.toLocaleString()} cites • ${p.year || 'n/a'}</span>
          </div>
          <p class="ev-desc">${escapeHtml(p.venue)}${p.isOpenAccess ? ' • Open Access' : ''}</p>
        </div>
      `
        )
        .join('')
    : '<p class="muted">No matching OpenAlex papers found for this exact query.</p>';

  const repos = evidence.github?.topRepos || [];
  el('out-repos').innerHTML = repos.length
    ? repos
        .map(
          (r) => `
        <div class="ev-item">
          <div class="ev-title-row">
            <a class="ev-title" href="${escapeHtml(r.url)}" target="_blank" rel="noopener">${escapeHtml(r.name)}</a>
            <span class="ev-meta">★ ${r.stars.toLocaleString()} • ${escapeHtml(r.language)}</span>
          </div>
          <p class="ev-desc">${escapeHtml(r.description)}</p>
        </div>
      `
        )
        .join('')
    : '<p class="muted">No matching GitHub repositories found.</p>';

  const stories = evidence.hackerNews?.stories || [];
  el('out-hn').innerHTML = stories.length
    ? stories
        .map(
          (s) => `
        <div class="ev-item">
          <div class="ev-title-row">
            <a class="ev-title" href="${escapeHtml(s.hnUrl)}" target="_blank" rel="noopener">${escapeHtml(s.title)}</a>
            <span class="ev-meta">${s.points} pts • ${s.comments} cmts</span>
          </div>
          <p class="ev-desc">Posted ${escapeHtml(s.date)}</p>
        </div>
      `
        )
        .join('')
    : '<p class="muted">No matching Hacker News discussions found.</p>';

  el('out-roadmap').innerHTML = (report.executionRoadmap || [])
    .map(
      (step) => `
      <div class="timeline-item">
        <div class="timeline-phase">${escapeHtml(step.phase)}</div>
        <div class="timeline-goal">${escapeHtml(step.goal)}</div>
        <ul class="bullet-list">${(step.deliverables || []).map((d) => `<li>${escapeHtml(d)}</li>`).join('')}</ul>
      </div>
    `
    )
    .join('');

  el('out-risks').innerHTML = (report.riskRegister || [])
    .map((r) => {
      const sevClass = r.severity === 'High' ? 'pill-rose' : r.severity === 'Medium' ? 'pill-amber' : 'pill-emerald';
      return `
        <tr>
          <td><strong>${escapeHtml(r.risk)}</strong></td>
          <td><span class="pill ${sevClass}">${escapeHtml(r.severity)}</span></td>
          <td>${escapeHtml(r.category)}</td>
          <td>${escapeHtml(r.mitigation)}</td>
        </tr>
      `;
    })
    .join('');

  const pv = report.pitchAndValidation || {};
  el('out-pitch').textContent = pv.elevatorPitch || '';
  el('out-next48').innerHTML = (pv.next48HourActionPlan || []).map((x) => `<li>${escapeHtml(x)}</li>`).join('');
  el('out-qa').innerHTML = (pv.toughQuestions || [])
    .map(
      (q) => `
      <div class="qa-card">
        <div class="qa-q">Q: ${escapeHtml(q.question)}</div>
        <p class="qa-a"><strong>Answer:</strong> ${escapeHtml(q.strongAnswer)}</p>
      </div>
    `
    )
    .join('');
}

function renderRadarChart(items) {
  const size = 240;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 78;
  const n = items.length;

  const angleFor = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const pointFor = (i, frac) => {
    const a = angleFor(i);
    return [cx + Math.cos(a) * radius * frac, cy + Math.sin(a) * radius * frac];
  };

  const rings = [0.25, 0.5, 0.75, 1]
    .map((frac) => {
      const pts = items.map((_, i) => pointFor(i, frac).join(',')).join(' ');
      return `<polygon points="${pts}" fill="none" stroke="var(--border)" stroke-width="1" />`;
    })
    .join('');

  const axes = items
    .map((_, i) => {
      const [x, y] = pointFor(i, 1);
      return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="var(--border)" stroke-width="1" />`;
    })
    .join('');

  const dataPts = items.map((d, i) => pointFor(i, Math.max(0.05, d.score / 100)).join(',')).join(' ');
  const labels = items
    .map((d, i) => {
      const [x, y] = pointFor(i, 1.24);
      return `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle" fill="var(--text-muted)" font-size="10" font-weight="600">${escapeHtml(d.label)}</text>`;
    })
    .join('');

  el('radar-container').innerHTML = `
    <svg viewBox="0 0 ${size} ${size}">
      ${rings}
      ${axes}
      <polygon points="${dataPts}" fill="rgba(99, 102, 241, 0.28)" stroke="var(--primary)" stroke-width="2" />
      ${labels}
    </svg>
  `;
}

function renderTrendChart(trend, query) {
  el('out-trend-caption').textContent = `Publication volume on OpenAlex for query: "${query}"`;
  if (!trend || !trend.length) {
    el('trend-chart-container').innerHTML = '<p class="muted">No trend data available.</p>';
    return;
  }

  const w = 520;
  const h = 190;
  const padL = 44;
  const padB = 28;
  const padT = 18;
  const plotW = w - padL - 16;
  const plotH = h - padB - padT;
  const maxVal = Math.max(1, ...trend.map((t) => t.count));
  const barW = Math.floor(plotW / trend.length) - 10;

  const bars = trend
    .map((t, idx) => {
      const barH = Math.max(3, Math.round((t.count / maxVal) * plotH));
      const x = padL + idx * (plotW / trend.length) + 5;
      const y = padT + (plotH - barH);
      return `
        <rect x="${x}" y="${y}" width="${barW}" height="${barH}" rx="4" fill="var(--cyan)" opacity="0.85" />
        <text x="${x + barW / 2}" y="${y - 5}" text-anchor="middle" fill="var(--text)" font-size="10" font-family="JetBrains Mono, monospace">${t.count.toLocaleString()}</text>
        <text x="${x + barW / 2}" y="${h - 8}" text-anchor="middle" fill="var(--text-muted)" font-size="11">${t.year}</text>
      `;
    })
    .join('');

  el('trend-chart-container').innerHTML = `
    <svg viewBox="0 0 ${w} ${h}">
      <line x1="${padL}" y1="${padT + plotH}" x2="${w - 10}" y2="${padT + plotH}" stroke="var(--border-strong)" />
      ${bars}
    </svg>
  `;
}

function switchTab(tabName) {
  document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabName));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tabName}`));
}

/* Advisor Chat */
async function handleAdvisorSubmit(e) {
  e.preventDefault();
  if (!state.currentResult) return;

  const question = el('advisor-input').value.trim();
  if (!question) return;

  appendChatMsg('user', question);
  el('advisor-input').value = '';
  el('btn-advisor-send').disabled = true;

  try {
    const res = await fetch('/api/followup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        intake: state.currentResult.intake,
        evidence: state.currentResult.evidence,
        report: state.currentResult.analysis.report,
        history: state.advisorHistory,
        question
      })
    });
    const data = await readApiJson(res);
    if (!res.ok) throw new Error(data.error || 'Advisor request failed');

    state.advisorHistory.push({ role: 'user', text: question }, { role: 'assistant', text: data.answer });
    appendChatMsg('ai', data.answer);
  } catch (err) {
    appendChatMsg('ai', `Error: ${err.message}`);
  } finally {
    el('btn-advisor-send').disabled = false;
  }
}

function appendChatMsg(role, text) {
  const box = el('advisor-messages');
  const div = document.createElement('div');
  div.className = `chat-msg ${role === 'user' ? 'chat-user' : 'chat-ai'}`;
  div.textContent = text;
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

/* History & Export */
function loadHistory() {
  try {
    state.savedReports = JSON.parse(localStorage.getItem(STORAGE_KEYS.history) || '[]');
  } catch {
    state.savedReports = [];
  }
  el('history-count').textContent = String(state.savedReports.length);
}

function saveCurrentReport() {
  if (!state.currentResult) return;
  const entry = {
    id: Date.now(),
    savedAt: new Date().toISOString(),
    data: state.currentResult
  };
  state.savedReports = [entry, ...state.savedReports].slice(0, 15);
  localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(state.savedReports));
  el('history-count').textContent = String(state.savedReports.length);
  el('btn-save-history').textContent = 'Saved!';
  setTimeout(() => {
    el('btn-save-history').textContent = 'Save Idea';
  }, 1500);
}

function renderHistoryList() {
  const container = el('history-list');
  if (!state.savedReports.length) {
    container.innerHTML = '<p class="muted">No saved reports yet. Analyze an idea and click "Save Idea".</p>';
    return;
  }
  container.innerHTML = state.savedReports
    .map(
      (item) => `
      <div class="history-item">
        <div>
          <strong>${escapeHtml(item.data.intake.topic)}</strong>
          <div class="muted small-label">${escapeHtml(item.data.intake.track)} • Score: ${item.data.analysis.report.overallScore}/100 (${escapeHtml(item.data.analysis.report.verdict)})</div>
        </div>
        <div class="export-actions">
          <button class="btn btn-secondary btn-sm" data-load-id="${item.id}" type="button">Load</button>
          <button class="btn btn-ghost btn-sm" data-del-id="${item.id}" type="button">Delete</button>
        </div>
      </div>
    `
    )
    .join('');

  container.querySelectorAll('[data-load-id]').forEach((b) => {
    b.addEventListener('click', () => {
      const found = state.savedReports.find((x) => x.id === Number(b.dataset.loadId));
      if (found) {
        state.currentResult = found.data;
        renderDashboard(found.data);
        el('dashboard-section').classList.remove('hidden');
        closeModals();
      }
    });
  });

  container.querySelectorAll('[data-del-id]').forEach((b) => {
    b.addEventListener('click', () => {
      state.savedReports = state.savedReports.filter((x) => x.id !== Number(b.dataset.delId));
      localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(state.savedReports));
      el('history-count').textContent = String(state.savedReports.length);
      renderHistoryList();
    });
  });
}

function copyPitch() {
  const txt = el('out-pitch').textContent;
  if (!txt) return;
  navigator.clipboard.writeText(txt).then(() => {
    el('btn-copy-pitch').textContent = 'Copied!';
    setTimeout(() => {
      el('btn-copy-pitch').textContent = 'Copy Pitch';
    }, 1500);
  });
}

function exportMarkdown() {
  if (!state.currentResult) return;
  const { intake, evidence, analysis } = state.currentResult;
  const r = analysis.report;
  const slug = (intake.topic || 'idea').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);

  const md = [
    `# ${intake.topic} — Feasibility & Solution Blueprint`,
    `- **Track**: ${intake.track}`,
    `- **Overall Score**: ${r.overallScore}/100 (**${r.verdict}**)`,
    `- **Generated**: ${new Date().toISOString()}`,
    '',
    `## Executive Summary`,
    r.executiveSummary,
    '',
    `## Dimension Scores`,
    ...Object.entries(r.dimensionScores).map(([k, v]) => `- **${k}**: ${v.score}/100 — ${v.rationale}`),
    '',
    `## Recommended Solution & Architecture`,
    `**Value Proposition:** ${r.recommendedSolution.coreValueProposition}`,
    '',
    r.recommendedSolution.architectureOverview,
    '',
    `### Tech Stack`,
    ...r.recommendedSolution.techStack.map((t) => `- **${t.layer}** — ${t.recommendation} (${t.estimatedCost}): ${t.whyItFits}`),
    '',
    `### MVP Must Build`,
    ...r.recommendedSolution.mvpScope.mustBuildNow.map((x) => `- [x] ${x}`),
    '',
    `### Cut or Defer`,
    ...r.recommendedSolution.mvpScope.cutOrDefer.map((x) => `- [ ] ${x}`),
    '',
    `## Verified Empirical Facts (${evidence.queryUsed})`,
    ...r.dataBackedInsights.verifiedFacts.map((x) => `- ${x}`),
    '',
    `## Assumptions to Validate`,
    ...r.dataBackedInsights.assumptionsToValidate.map((x) => `- ${x}`),
    '',
    `## Execution Roadmap`,
    ...r.executionRoadmap.flatMap((p) => [`### ${p.phase}: ${p.goal}`, ...p.deliverables.map((d) => `- ${d}`), '']),
    `## Risk Register`,
    ...r.riskRegister.map((rk) => `- **[${rk.severity} | ${rk.category}]** ${rk.risk} → *Mitigation:* ${rk.mitigation}`),
    '',
    `## Elevator Pitch`,
    `> ${r.pitchAndValidation.elevatorPitch}`,
    '',
    `## Toughest Questions & Answers`,
    ...r.pitchAndValidation.toughQuestions.flatMap((q) => [`- **Q:** ${q.question}`, `  **A:** ${q.strongAnswer}`])
  ].join('\n');

  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `IdeaForge_${slug}.md`;
  a.click();
  URL.revokeObjectURL(url);
}

init();
