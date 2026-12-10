const USER_AGENT = 'VentureFeasibilityStudio/1.0 (https://localhost)';

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'for', 'with', 'that', 'this', 'from',
  'into', 'using', 'based', 'platform', 'system', 'app', 'application', 'tool',
  'solution', 'project', 'venture', 'startup', 'hackathon', 'new', 'smart',
  'build', 'create', 'make', 'help', 'users', 'people', 'via', 'how', 'can'
]);

/**
 * Derive a concise 2-4 keyword search query from topic/domain/solution text
 * so public search APIs (GitHub, OpenAlex, HN) return relevant results.
 */
export function buildSearchQuery(intake) {
  const explicit = (intake.searchKeywords || '').trim();
  if (explicit) return explicit;

  const raw = `${intake.topic || ''} ${intake.domain || ''}`.trim();
  const tokens = raw
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));

  const unique = [...new Set(tokens)].slice(0, 5);
  return unique.length > 0 ? unique.join(' ') : (intake.topic || 'software').slice(0, 60);
}

async function fetchJson(url, options = {}, timeoutMs = 8000) {
  const response = await fetch(url, {
    ...options,
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/json',
      ...(options.headers || {})
    },
    signal: AbortSignal.timeout(timeoutMs)
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`HTTP ${response.status} from ${new URL(url).hostname}: ${body.slice(0, 140)}`);
  }
  return response.json();
}

async function fetchGitHubEvidence(query) {
  const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&sort=stars&order=desc&per_page=8`;
  const data = await fetchJson(url);
  const items = (data.items || []).map((repo) => ({
    name: repo.full_name,
    url: repo.html_url,
    description: repo.description || 'No description provided.',
    stars: repo.stargazers_count || 0,
    language: repo.language || 'Unknown',
    updatedAt: repo.updated_at ? repo.updated_at.slice(0, 10) : '',
    topics: Array.isArray(repo.topics) ? repo.topics.slice(0, 4) : []
  }));

  return {
    source: 'GitHub REST API',
    query,
    totalCount: data.total_count || 0,
    topRepos: items,
    topLanguage: mostCommon(items.map((r) => r.language).filter((l) => l && l !== 'Unknown'))
  };
}

async function fetchOpenAlexEvidence(query) {
  const worksUrl = `https://api.openalex.org/works?search=${encodeURIComponent(query)}&per-page=6&sort=cited_by_count:desc&select=id,title,publication_year,cited_by_count,doi,open_access,primary_location`;
  const currentYear = new Date().getFullYear();
  const startYear = currentYear - 5;
  const trendUrl = `https://api.openalex.org/works?search=${encodeURIComponent(query)}&filter=publication_year:${startYear}-${currentYear}&group_by=publication_year`;

  const [worksData, trendData] = await Promise.all([
    fetchJson(worksUrl),
    fetchJson(trendUrl).catch(() => ({ group_by: [] }))
  ]);

  const papers = (worksData.results || []).map((w) => ({
    title: w.title || 'Untitled paper',
    year: w.publication_year || null,
    citations: w.cited_by_count || 0,
    url: w.doi || w.id,
    venue: w.primary_location?.source?.display_name || 'Scholarly work',
    isOpenAccess: Boolean(w.open_access?.is_oa)
  }));

  const yearMap = new Map();
  for (let y = startYear; y <= currentYear; y++) yearMap.set(y, 0);
  for (const bucket of trendData.group_by || []) {
    const y = Number(bucket.key);
    if (yearMap.has(y)) yearMap.set(y, bucket.count || 0);
  }
  const trend = Array.from(yearMap.entries()).map(([year, count]) => ({ year, count }));

  return {
    source: 'OpenAlex Scholarly Graph',
    query,
    totalCount: worksData.meta?.count || 0,
    topPapers: papers,
    trend
  };
}

async function fetchHackerNewsEvidence(query) {
  const runSearch = async (q) => {
    const url = `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(q)}&tags=story&hitsPerPage=8`;
    return fetchJson(url);
  };

  let effectiveQuery = query;
  let data = await runSearch(effectiveQuery);

  // Algolia ANDs all terms; if a long multi-word query yields 0 hits, broaden to the first 2-3 keywords.
  if ((data.nbHits || 0) === 0) {
    const words = query.split(/\s+/).filter(Boolean);
    if (words.length > 2) {
      effectiveQuery = words.slice(0, Math.min(3, words.length - 1)).join(' ');
      const retry = await runSearch(effectiveQuery);
      if ((retry.nbHits || 0) > 0) {
        data = retry;
      } else if (words.length > 2) {
        effectiveQuery = words.slice(0, 2).join(' ');
        data = await runSearch(effectiveQuery);
      }
    }
  }

  const stories = (data.hits || []).map((hit) => ({
    title: hit.title || 'Untitled story',
    url: hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`,
    hnUrl: `https://news.ycombinator.com/item?id=${hit.objectID}`,
    points: hit.points || 0,
    comments: hit.num_comments || 0,
    date: hit.created_at ? hit.created_at.slice(0, 10) : ''
  }));

  return {
    source: 'Hacker News (Algolia API)',
    query: effectiveQuery,
    totalCount: data.nbHits || 0,
    stories
  };
}

async function fetchWikipediaSummary(query) {
  const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&srlimit=3&origin=*`;
  const data = await fetchJson(searchUrl);
  const hits = (data.query?.search || []).map((item) => ({
    title: item.title,
    snippet: item.snippet.replace(/<[^>]+>/g, ''),
    url: `https://en.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/\s+/g, '_'))}`
  }));

  return {
    source: 'Wikipedia API',
    query,
    articles: hits
  };
}

function mostCommon(list) {
  if (!list.length) return null;
  const counts = new Map();
  for (const item of list) counts.set(item, (counts.get(item) || 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

function computeSignals(github, openAlex, hn) {
  const ghCount = github?.totalCount || 0;
  const maxStars = Math.max(0, ...(github?.topRepos || []).map((r) => r.stars));
  const paperCount = openAlex?.totalCount || 0;
  const hnCount = hn?.totalCount || 0;

  const trend = openAlex?.trend || [];
  let researchMomentumLabel = 'Unknown';
  let researchGrowthPct = null;
  if (trend.length >= 4) {
    // Compare prior 2 full years vs recent 2 full years (exclude current partial year if last bucket is small)
    const prev = (trend[trend.length - 4]?.count || 0) + (trend[trend.length - 3]?.count || 0);
    const recent = (trend[trend.length - 2]?.count || 0) + (trend[trend.length - 1]?.count || 0);
    if (prev > 0) {
      researchGrowthPct = Math.round(((recent - prev) / prev) * 100);
      researchMomentumLabel =
        researchGrowthPct > 25 ? 'Surging' : researchGrowthPct >= 0 ? 'Steady' : 'Cooling';
    } else if (recent > 0) {
      researchMomentumLabel = 'Emerging';
    } else {
      researchMomentumLabel = 'Niche / Unexplored';
    }
  }

  const ossDensity =
    ghCount > 5000 || maxStars > 10000
      ? 'High (Crowded / Mature Tooling)'
      : ghCount > 250 || maxStars > 500
        ? 'Moderate (Active Prior Art)'
        : 'Low (Greenfield / Sparse OSS)';

  const communitySignal =
    hnCount > 500
      ? 'Strong Discussion Volume'
      : hnCount > 50
        ? 'Moderate Niche Interest'
        : 'Early / Under-discussed';

  return {
    githubRepoCount: ghCount,
    topRepoStars: maxStars,
    ossDensity,
    topLanguage: github?.topLanguage || null,
    academicPaperCount: paperCount,
    researchMomentumLabel,
    researchGrowthPct,
    hnDiscussionCount: hnCount,
    communitySignal
  };
}

/**
 * Gather live empirical evidence from free, keyless public APIs.
 */
export async function gatherEvidence(intake) {
  const query = buildSearchQuery(intake);
  const errors = [];

  const [github, openAlex, hn, wikipedia] = await Promise.all([
    fetchGitHubEvidence(query).catch((err) => {
      errors.push({ source: 'GitHub', message: err.message });
      return null;
    }),
    fetchOpenAlexEvidence(query).catch((err) => {
      errors.push({ source: 'OpenAlex', message: err.message });
      return null;
    }),
    fetchHackerNewsEvidence(query).catch((err) => {
      errors.push({ source: 'Hacker News', message: err.message });
      return null;
    }),
    fetchWikipediaSummary(query).catch((err) => {
      errors.push({ source: 'Wikipedia', message: err.message });
      return null;
    })
  ]);

  return {
    queryUsed: query,
    fetchedAt: new Date().toISOString(),
    signals: computeSignals(github, openAlex, hn),
    github,
    openAlex,
    hackerNews: hn,
    wikipedia,
    errors
  };
}
