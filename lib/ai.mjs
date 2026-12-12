const DEFAULT_MODELS = {
  gemini: 'gemini-3.5-flash-lite',
  groq: 'llama-3.3-70b-versatile',
  openrouter: 'meta-llama/llama-3.3-70b-instruct:free'
};

function extractJsonObject(rawText) {
  const trimmed = (rawText || '').trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) {
      return JSON.parse(fenced[1].trim());
    }
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('AI response did not contain valid JSON.');
  }
}

function isIndiaContext(intake = {}) {
  const focus = `${intake.marketFocus || ''} ${intake.geography || ''}`.toLowerCase();
  if (focus.includes('global') && !focus.includes('india')) return false;
  return true; // Default to India-featured analysis unless explicitly Global-only
}

function buildSystemPrompt(intake) {
  const track = intake.track;
  const trackGuidance =
    track === 'hackathon'
      ? 'This is a HACKATHON submission (e.g., Smart India Hackathon / national college hackathon). Prioritize 24-72h shippable MVP scope, free-tier APIs/SDKs, live demo wow-factor, jury rubric alignment, and ruthless cutting of non-demo features.'
      : track === 'project'
        ? 'This is an ENGINEERING / CAPSTONE PROJECT. Prioritize technical feasibility, clean modular architecture, build-vs-buy choices, realistic milestones, and verifiable evaluation metrics.'
        : 'This is a NEW VENTURE / STARTUP. Prioritize market pain validation, unit economics, bottom-up sizing assumptions, unfair advantage/moat, regulatory/cost risks, and lean GTM launch steps.';

  const indiaGuidance = isIndiaContext(intake)
    ? `
INDIA MARKET & ECOSYSTEM CONTEXT (Featured in India):
- Evaluate willingness-to-pay, CAC, and pricing in INR (₹) accounting for Indian price sensitivity and sachet/freemium models.
- Recommend relevant Indian Digital Public Infrastructure (DPI / India Stack) where beneficial: UPI / NPCI, ONDC, DigiLocker, Account Aggregator (AA), ABDM, Bhashini (Indic voice/translation), e-NAM, or data.gov.in open APIs.
- Factor Indian distribution realities: mobile-first Android (low-RAM devices), intermittent 4G/offline support in Tier-2/3 cities, WhatsApp / IVR / vernacular UX where appropriate, and payment rails (UPI Autopay, Razorpay, Cashfree).
- Flag relevant Indian regulatory/compliance requirements accurately (DPDP Act 2023, RBI/NPCI/SEBI fintech norms, CDSCO/ABDM for healthcare, GST/entity needs).
- In techStack.estimatedCost, express costs in INR alongside USD (e.g. "₹0 free tier ($0)" or "~₹850/mo").
- When relevant for execution/funding, reference Indian programs such as Smart India Hackathon (SIH), Startup India Seed Fund (SISFS), DST NIDHI-PRAYAS, or MeitY TIDE 2.0.`
    : '';

  return `You are a Principal Venture Strategist, Staff Systems Architect, and Hackathon Judge.
${trackGuidance}
${indiaGuidance}

STRICT ACCURACY & GROUNDING RULES:
1. You are given REAL LIVE EMPIRICAL DATA fetched moments ago from GitHub, OpenAlex (academic papers), Hacker News, and Wikipedia.
2. Reference ONLY real repository names, star counts, paper titles, citation counts, and HN threads from the provided evidence—never invent URLs, papers, or repos.
3. Explicitly separate verified facts (from the empirical data or user constraints) from reasoned estimates/hypotheses.
4. Be candid and constructive: if the user's timeline, team, or budget is unrealistic for their full feature list, lower the executionFit score and tell them EXACTLY what to cut or replace with off-the-shelf free tools.
5. Output ONLY a valid JSON object matching the exact schema requested.`;
}

function buildUserPrompt(intake, evidence) {
  const compactEvidence = {
    queryUsed: evidence.queryUsed,
    signals: evidence.signals,
    topGithubRepos: (evidence.github?.topRepos || []).slice(0, 6),
    topAcademicPapers: (evidence.openAlex?.topPapers || []).slice(0, 5),
    researchTrendByYear: evidence.openAlex?.trend || [],
    topHackerNewsStories: (evidence.hackerNews?.stories || []).slice(0, 5),
    wikipediaArticles: (evidence.wikipedia?.articles || []).slice(0, 3)
  };

  return `Analyze the following idea and produce a comprehensive, concrete feasibility & solution report.

=== USER IDEA INTAKE ===
${JSON.stringify(intake, null, 2)}

=== LIVE EMPIRICAL EVIDENCE (REAL API DATA) ===
${JSON.stringify(compactEvidence, null, 2)}

=== REQUIRED JSON SCHEMA ===
Return a single JSON object with these exact top-level keys:
{
  "overallScore": <integer 0-100>,
  "verdict": <"Highly Feasible" | "Feasible with Focused Scope" | "Needs Strategic Pivot" | "High Risk">,
  "executiveSummary": <string, 3-4 crisp sentences summarizing viability, biggest strength, and biggest risk>,
  "dimensionScores": {
    "technicalFeasibility": { "score": <0-100>, "rationale": <string> },
    "marketDemand": { "score": <0-100>, "rationale": <string> },
    "differentiation": { "score": <0-100>, "rationale": <string> },
    "executionFit": { "score": <0-100>, "rationale": <string, explicitly factoring team size, timeline, and budget> },
    "impactPotential": { "score": <0-100>, "rationale": <string> }
  },
  "dataBackedInsights": {
    "verifiedFacts": [<string, 3-5 concrete facts referencing exact numbers/repos/papers from the empirical evidence>],
    "assumptionsToValidate": [<string, 3-4 specific hypotheses or market/user assumptions the user must test>]
  },
  "competitiveLandscape": [
    {
      "name": <string, real repo/competitor/approach>,
      "category": <"Open Source" | "Commercial" | "Academic" | "Workaround">,
      "strength": <string>,
      "gapYouCanExploit": <string>
    }
  ],
  "recommendedSolution": {
    "coreValueProposition": <string, 1-2 sentences>,
    "architectureOverview": <string, concrete data flow and component design>,
    "techStack": [
      {
        "layer": <"Frontend" | "Backend" | "AI / Data" | "Database" | "Auth / Hosting" | "External APIs">,
        "recommendation": <string, specific free/low-cost tool or API>,
        "whyItFits": <string>,
        "estimatedCost": <string, e.g. "₹0 free tier ($0)">
      }
    ],
    "mvpScope": {
      "mustBuildNow": [<string, 4-6 essential MVP features>],
      "cutOrDefer": [<string, 3-5 features to cut/defer to hit the timeline>]
    }
  },
  "executionRoadmap": [
    {
      "phase": <string, e.g. "Hours 0-8" or "Weeks 1-2" or "Phase 1: Validation">,
      "goal": <string>,
      "deliverables": [<string, 2-4 concrete tasks>]
    }
  ],
  "riskRegister": [
    {
      "risk": <string>,
      "severity": <"High" | "Medium" | "Low">,
      "category": <"Technical" | "Market" | "Cost/Scale" | "Compliance/Trust">,
      "mitigation": <string, specific actionable fix>
    }
  ],
  "pitchAndValidation": {
    "elevatorPitch": <string, compelling 2-sentence pitch>,
    "next48HourActionPlan": [<string, 3-4 immediate concrete actions>],
    "toughQuestions": [
      {
        "question": <string, hardest question a judge or investor will ask>,
        "strongAnswer": <string, data-backed answer>
      }
    ]
  }
}`;
}

async function callGemini({ apiKey, model, systemPrompt, userPrompt, jsonMode = true }) {
  const invoke = async (targetModel) => {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const body = {
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.35,
        ...(jsonMode ? { responseMimeType: 'application/json' } : {})
      }
    };

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(90000)
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      const error = new Error(`Gemini API error (${res.status}): ${errText.slice(0, 240)}`);
      error.status = res.status;
      throw error;
    }

    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
    if (!text) {
      throw new Error('Gemini API returned an empty response.');
    }
    return { text, usedModel: targetModel };
  };

  let chosenModel = model || DEFAULT_MODELS.gemini;
  try {
    return await invoke(chosenModel);
  } catch (err) {
    if (err.status === 404) {
      // Discover currently supported models for this key and retry with the best flash/general model.
      const listed = await verifyAndListModels({ provider: 'gemini', apiKey }).catch(() => null);
      const fallbackModel =
        listed?.models?.find((m) => m.includes('flash') && m !== chosenModel) ||
        listed?.models?.find((m) => m !== chosenModel);
      if (fallbackModel) {
        chosenModel = fallbackModel;
        return await invoke(chosenModel);
      }
    }
    throw err;
  }
}

async function callOpenAICompatible({ endpoint, apiKey, model, systemPrompt, userPrompt, jsonMode = true, extraHeaders = {} }) {
  const body = {
    model,
    temperature: 0.35,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ],
    ...(jsonMode ? { response_format: { type: 'json_object' } } : {})
  };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      ...extraHeaders
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(45000)
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`API error (${res.status}): ${errText.slice(0, 240)}`);
  }

  const data = await res.json();
  const text = data.choices?.[0]?.message?.content || '';
  if (!text) {
    throw new Error('Provider returned an empty response.');
  }
  return text;
}

export async function verifyAndListModels({ provider, apiKey }) {
  if (!apiKey || !apiKey.trim()) {
    throw new Error('API key is required.');
  }
  const cleanKey = apiKey.trim();

  if (provider === 'gemini') {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(cleanKey)}`,
      { signal: AbortSignal.timeout(10000) }
    );
    if (!res.ok) {
      const err = await res.text().catch(() => '');
      throw new Error(`Gemini key check failed (${res.status}): ${err.slice(0, 180)}`);
    }
    const data = await res.json();
    const models = (data.models || [])
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map((m) => m.name.replace(/^models\//, ''))
      .filter((name) => name.includes('gemini') && !/embedding|tts|image|vision|robotics|computer-use/i.test(name))
      .sort((a, b) => {
        const score = (n) => (n.includes('3.') ? 30 : n.includes('2.5') ? 20 : 0) + (n.includes('flash') ? 5 : 0);
        return score(b) - score(a) || b.localeCompare(a);
      })
      .slice(0, 12);
    return { valid: true, provider, models: models.length ? models : [DEFAULT_MODELS.gemini] };
  }

  if (provider === 'groq') {
    const res = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { Authorization: `Bearer ${cleanKey}` },
      signal: AbortSignal.timeout(10000)
    });
    if (!res.ok) {
      const err = await res.text().catch(() => '');
      throw new Error(`Groq key check failed (${res.status}): ${err.slice(0, 180)}`);
    }
    const data = await res.json();
    const models = (data.data || [])
      .map((m) => m.id)
      .filter((id) => !id.includes('whisper'))
      .slice(0, 12);
    return { valid: true, provider, models: models.length ? models : [DEFAULT_MODELS.groq] };
  }

  if (provider === 'openrouter') {
    const res = await fetch('https://openrouter.ai/api/v1/auth/key', {
      headers: { Authorization: `Bearer ${cleanKey}` },
      signal: AbortSignal.timeout(10000)
    });
    if (!res.ok) {
      const err = await res.text().catch(() => '');
      throw new Error(`OpenRouter key check failed (${res.status}): ${err.slice(0, 180)}`);
    }
    return {
      valid: true,
      provider,
      models: [
        'meta-llama/llama-3.3-70b-instruct:free',
        'google/gemini-2.0-flash-exp:free',
        'deepseek/deepseek-r1:free',
        'qwen/qwen-2.5-72b-instruct:free'
      ]
    };
  }

  throw new Error(`Unsupported provider: ${provider}`);
}

export async function analyzeWithAI({ provider, apiKey, model, intake, evidence }) {
  const cleanKey = (apiKey || '').trim();
  if (!cleanKey) {
    return {
      mode: 'empirical-preview',
      modelUsed: 'Deterministic Empirical Engine (No AI Key)',
      report: buildFallbackReport({ intake, evidence })
    };
  }

  const systemPrompt = buildSystemPrompt(intake);
  const userPrompt = buildUserPrompt(intake, evidence);

  let rawText = '';
  let modelUsed = model || DEFAULT_MODELS[provider] || DEFAULT_MODELS.gemini;

  if (provider === 'gemini') {
    const geminiResult = await callGemini({ apiKey: cleanKey, model: modelUsed, systemPrompt, userPrompt, jsonMode: true });
    rawText = geminiResult.text;
    modelUsed = geminiResult.usedModel;
  } else if (provider === 'groq') {
    rawText = await callOpenAICompatible({
      endpoint: 'https://api.groq.com/openai/v1/chat/completions',
      apiKey: cleanKey,
      model: modelUsed,
      systemPrompt,
      userPrompt,
      jsonMode: true
    });
  } else if (provider === 'openrouter') {
    rawText = await callOpenAICompatible({
      endpoint: 'https://openrouter.ai/api/v1/chat/completions',
      apiKey: cleanKey,
      model: modelUsed,
      systemPrompt,
      userPrompt,
      jsonMode: false,
      extraHeaders: {
        'HTTP-Referer': 'http://localhost:3847',
        'X-Title': 'Venture Feasibility Studio'
      }
    });
  } else {
    throw new Error(`Unsupported provider: ${provider}`);
  }

  const parsed = extractJsonObject(rawText);
  return {
    mode: 'ai-grounded',
    modelUsed: `${provider}:${modelUsed}`,
    report: normalizeReport(parsed)
  };
}

export async function followUpAdvisor({ provider, apiKey, model, intake, evidence, report, history, question }) {
  const cleanKey = (apiKey || '').trim();
  if (!cleanKey) {
    throw new Error('No server AI key is configured yet. An Admin can save a free Gemini, Groq, or OpenRouter key in the Admin Console.');
  }

  const indiaLine = isIndiaContext(intake)
    ? ' Ground recommendations in Indian market realities (INR ₹ pricing, UPI/DPI stack like Bhashini/ONDC/DigiLocker where relevant, Tier-2/3 Android constraints, and DPDP Act 2023).'
    : '';

  const systemPrompt = `You are a practical technical & venture advisor helping refine "${intake.topic}".
Keep answers concrete, specific to the user's constraints (${intake.teamSize || 'small team'}, ${intake.timeline || 'tight timeline'}, ${intake.budget || '₹0 budget'}), and grounded in the real evidence already collected.${indiaLine} Use crisp markdown bullet points.`;

  const contextBlock = `Idea Intake: ${JSON.stringify(intake)}
Empirical Signals: ${JSON.stringify(evidence.signals)}
Current Feasibility Verdict: ${report.verdict} (${report.overallScore}/100)
Previous Conversation: ${JSON.stringify((history || []).slice(-6))}
User Follow-up Question: ${question}`;

  const modelUsed = model || DEFAULT_MODELS[provider] || DEFAULT_MODELS.gemini;

  if (provider === 'gemini') {
    const geminiResult = await callGemini({ apiKey: cleanKey, model: modelUsed, systemPrompt, userPrompt: contextBlock, jsonMode: false });
    return { answer: geminiResult.text, modelUsed: `${provider}:${geminiResult.usedModel}` };
  }
  if (provider === 'groq') {
    const answer = await callOpenAICompatible({
      endpoint: 'https://api.groq.com/openai/v1/chat/completions',
      apiKey: cleanKey,
      model: modelUsed,
      systemPrompt,
      userPrompt: contextBlock,
      jsonMode: false
    });
    return { answer, modelUsed: `${provider}:${modelUsed}` };
  }
  if (provider === 'openrouter') {
    const answer = await callOpenAICompatible({
      endpoint: 'https://openrouter.ai/api/v1/chat/completions',
      apiKey: cleanKey,
      model: modelUsed,
      systemPrompt,
      userPrompt: contextBlock,
      jsonMode: false,
      extraHeaders: { 'HTTP-Referer': 'http://localhost:3847', 'X-Title': 'Venture Feasibility Studio' }
    });
    return { answer, modelUsed: `${provider}:${modelUsed}` };
  }
  throw new Error(`Unsupported provider: ${provider}`);
}

function clampScore(val, fallback = 65) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function normalizeReport(raw) {
  const d = raw.dimensionScores || {};
  return {
    overallScore: clampScore(raw.overallScore, 70),
    verdict: raw.verdict || 'Feasible with Focused Scope',
    executiveSummary: raw.executiveSummary || 'Analysis completed.',
    dimensionScores: {
      technicalFeasibility: {
        score: clampScore(d.technicalFeasibility?.score, 72),
        rationale: d.technicalFeasibility?.rationale || ''
      },
      marketDemand: {
        score: clampScore(d.marketDemand?.score, 68),
        rationale: d.marketDemand?.rationale || ''
      },
      differentiation: {
        score: clampScore(d.differentiation?.score, 65),
        rationale: d.differentiation?.rationale || ''
      },
      executionFit: {
        score: clampScore(d.executionFit?.score, 70),
        rationale: d.executionFit?.rationale || ''
      },
      impactPotential: {
        score: clampScore(d.impactPotential?.score, 75),
        rationale: d.impactPotential?.rationale || ''
      }
    },
    dataBackedInsights: {
      verifiedFacts: Array.isArray(raw.dataBackedInsights?.verifiedFacts) ? raw.dataBackedInsights.verifiedFacts : [],
      assumptionsToValidate: Array.isArray(raw.dataBackedInsights?.assumptionsToValidate)
        ? raw.dataBackedInsights.assumptionsToValidate
        : []
    },
    competitiveLandscape: Array.isArray(raw.competitiveLandscape) ? raw.competitiveLandscape : [],
    recommendedSolution: {
      coreValueProposition: raw.recommendedSolution?.coreValueProposition || '',
      architectureOverview: raw.recommendedSolution?.architectureOverview || '',
      techStack: Array.isArray(raw.recommendedSolution?.techStack) ? raw.recommendedSolution.techStack : [],
      mvpScope: {
        mustBuildNow: Array.isArray(raw.recommendedSolution?.mvpScope?.mustBuildNow)
          ? raw.recommendedSolution.mvpScope.mustBuildNow
          : [],
        cutOrDefer: Array.isArray(raw.recommendedSolution?.mvpScope?.cutOrDefer)
          ? raw.recommendedSolution.mvpScope.cutOrDefer
          : []
      }
    },
    executionRoadmap: Array.isArray(raw.executionRoadmap) ? raw.executionRoadmap : [],
    riskRegister: Array.isArray(raw.riskRegister) ? raw.riskRegister : [],
    pitchAndValidation: {
      elevatorPitch: raw.pitchAndValidation?.elevatorPitch || '',
      next48HourActionPlan: Array.isArray(raw.pitchAndValidation?.next48HourActionPlan)
        ? raw.pitchAndValidation.next48HourActionPlan
        : [],
      toughQuestions: Array.isArray(raw.pitchAndValidation?.toughQuestions)
        ? raw.pitchAndValidation.toughQuestions
        : []
    }
  };
}

function buildFallbackReport({ intake, evidence }) {
  const sig = evidence.signals || {};
  const techScore = sig.githubRepoCount > 10 ? 78 : 64;
  const demandScore = sig.hnDiscussionCount > 100 ? 76 : sig.hnDiscussionCount > 15 ? 64 : 52;
  const diffScore = sig.githubRepoCount > 5000 ? 54 : 74;
  const execScore = intake.track === 'hackathon' ? 72 : 68;
  const impactScore = sig.academicPaperCount > 100 ? 76 : 66;
  const overall = Math.round((techScore + demandScore + diffScore + execScore + impactScore) / 5);

  const topRepo = evidence.github?.topRepos?.[0];
  const topPaper = evidence.openAlex?.topPapers?.[0];
  const topHn = evidence.hackerNews?.stories?.[0];

  const verifiedFacts = [
    `GitHub returns ${sig.githubRepoCount.toLocaleString()} repositories for "${evidence.queryUsed}" (${sig.ossDensity}).`,
    `OpenAlex indexes ${sig.academicPaperCount.toLocaleString()} scholarly works in this space with ${sig.researchMomentumLabel} momentum${sig.researchGrowthPct !== null ? ` (${sig.researchGrowthPct > 0 ? '+' : ''}${sig.researchGrowthPct}% recent 2-year change)` : ''}.`,
    `Hacker News contains ${sig.hnDiscussionCount.toLocaleString()} related stories (${sig.communitySignal}).`
  ];
  if (topRepo) {
    verifiedFacts.push(`Top open-source benchmark: ${topRepo.name} (${topRepo.stars.toLocaleString()} stars, ${topRepo.language}).`);
  }
  if (topPaper) {
    verifiedFacts.push(`Key cited research: "${topPaper.title}" (${topPaper.year || 'n/a'}, ${topPaper.citations.toLocaleString()} citations).`);
  }

  return normalizeReport({
    overallScore: overall,
    verdict: overall >= 72 ? 'Feasible with Focused Scope' : 'Needs Strategic Pivot',
    executiveSummary: `Empirical Preview (no server AI key configured yet): Live data shows ${sig.ossDensity.toLowerCase()} on GitHub (${sig.githubRepoCount.toLocaleString()} repos) and ${sig.researchMomentumLabel.toLowerCase()} research activity (${sig.academicPaperCount.toLocaleString()} papers). An Admin can configure a persistent free Gemini or Groq API key in the Admin Console to unlock custom AI architecture, tailored MVP scope cuts, and competitive strategy for "${intake.topic}".`,
    dimensionScores: {
      technicalFeasibility: {
        score: techScore,
        rationale: `Based on ${sig.githubRepoCount.toLocaleString()} existing open-source repositories${sig.topLanguage ? ` (dominant stack: ${sig.topLanguage})` : ''}.`
      },
      marketDemand: {
        score: demandScore,
        rationale: `Derived from ${sig.hnDiscussionCount.toLocaleString()} Hacker News community discussions${topHn ? ` (top thread: ${topHn.points} pts)` : ''}.`
      },
      differentiation: {
        score: diffScore,
        rationale: `Reflects open-source saturation (${sig.topRepoStars.toLocaleString()} max stars among top matches).`
      },
      executionFit: {
        score: execScore,
        rationale: `Preliminary baseline for ${intake.track} track (${intake.timeline || 'unspecified timeline'}, ${intake.budget || 'unspecified budget'}). Full constraint-level analysis requires a server AI key configured by the Admin.`
      },
      impactPotential: {
        score: impactScore,
        rationale: `Grounded in ${sig.academicPaperCount.toLocaleString()} scholarly publications and problem scope.`
      }
    },
    dataBackedInsights: {
      verifiedFacts,
      assumptionsToValidate: [
        `Interview 5 target users (${intake.audience || 'target segment'}) to confirm they experience "${intake.problem || 'this pain point'}" weekly.`,
        'Verify whether existing open-source tools already solve 80% of the core workflow.',
        'Ask your Admin to configure a persistent free Gemini or Groq API key in the Admin Console for deeper domain-specific risk & unit-economics checks.'
      ]
    },
    competitiveLandscape: (evidence.github?.topRepos || []).slice(0, 3).map((r) => ({
      name: r.name,
      category: 'Open Source',
      strength: `${r.stars.toLocaleString()} stars • ${r.language}`,
      gapYouCanExploit: 'Verify UX, onboarding speed, and domain specialization gaps vs. your proposed solution.'
    })),
    recommendedSolution: {
      coreValueProposition: intake.pitch || intake.proposedSolution || 'Define a narrow, high-urgency wedge for your first 10 users.',
      architectureOverview: 'An Admin can configure a persistent Gemini, Groq, or OpenRouter API key in the Admin Console to generate a custom system architecture and API integration plan.',
      techStack: [
        {
          layer: 'AI / Data',
          recommendation: 'Google Gemini 2.5 Flash (Free Tier) or Groq Llama 3.3',
          whyItFits: 'Zero-cost prototyping with generous rate limits for MVPs and hackathons.',
          estimatedCost: '₹0 free tier ($0)'
        }
      ],
      mvpScope: {
        mustBuildNow: (intake.coreFeatures || '')
          .split(/[\n,;]+/)
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 4),
        cutOrDefer: ['Custom auth/billing before validating core loop', 'Multi-tenant admin dashboards', 'Premature microservices']
      }
    },
    executionRoadmap: [
      {
        phase: 'Immediate Next Step',
        goal: 'Unlock full AI solutioning & validate problem',
        deliverables: [
          'Sign in as Admin and save a free Google AI Studio (Gemini) or Groq API key once in the Admin Console',
          'Re-run analysis for full custom architecture, timeline roadmap, and judge/investor Q&A',
          'Inspect the live GitHub & OpenAlex evidence cards below'
        ]
      }
    ],
    riskRegister: [
      {
        risk: 'Crowded open-source or existing workarounds',
        severity: sig.githubRepoCount > 1000 ? 'High' : 'Medium',
        category: 'Market',
        mitigation: 'Inspect top GitHub repos in the Evidence tab and differentiate on workflow speed or specific user vertical.'
      }
    ],
    pitchAndValidation: {
      elevatorPitch: intake.pitch || `${intake.topic}: solving ${intake.problem || 'a key workflow bottleneck'} for ${intake.audience || 'target users'}.`,
      next48HourActionPlan: [
        'Have the Admin configure a persistent free Gemini API key (aistudio.google.com/apikey) in Admin Console',
        'Review top 3 GitHub competitors and 3 OpenAlex papers fetched for your topic',
        'Run a 5-user problem discovery check before writing production code'
      ],
      toughQuestions: [
        {
          question: 'Why won’t users just use the top open-source repo or existing workaround?',
          strongAnswer: 'Once the Admin enables the server AI engine in Admin Console, IdeaForge synthesizes a tailored, evidence-backed answer against these exact competitors.'
        }
      ]
    }
  });
}
