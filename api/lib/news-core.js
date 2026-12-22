import { getActiveSources, getSourceSummary } from './sources.js';

const CACHE_KEY = 'market-ledger:snapshot:v1';
const MAX_FEED_BYTES = 2_000_000;
const MAX_ITEMS_PER_FEED = 60;
const MAX_AGE_HOURS = 72;
const STOP_WORDS = new Set(['the','a','an','and','or','to','of','in','on','for','as','at','by','with','from','is','are','was','were','be','its','after','before','into','over','under','india','indian','markets','market','stock','stocks','share','shares','today','live','latest','update','updates']);
const CATEGORY_RULES = [
  { name: 'Regulation & Filings', terms: ['sebi','circular','regulation','regulatory','surveillance','order','ruling','investigation','compliance','disclosure','exchange filing','insider trading','pledge'] },
  { name: 'IPO & Listings', terms: ['ipo','initial public offering','fpo','offer for sale','listing','list debut','issue price','anchor investor','book building','subscription'] },
  { name: 'Mutual Funds & ETFs', terms: ['mutual fund','mutual funds','sip','etf','amc','nav','index fund','fund house','fund manager'] },
  { name: 'Banking & Finance', terms: ['rbi','reserve bank','bank','banking','nbfc','lending','loan','credit','deposit','interest rate','repo rate','monetary policy','insurance','upi','fintech','payment bank'] },
  { name: 'Commodities & Currency', terms: ['gold','silver','crude','oil prices','natural gas','copper','commodity','commodities','rupee','forex','currency','dollar','usd/inr'] },
  { name: 'Economy & Policy', terms: ['gdp','inflation','cpi','wpi','budget','fiscal','government','ministry','trade deficit','exports','imports','manufacturing','pmi','tax','gst','economic growth'] },
  { name: 'Global Markets', terms: ['wall street','dow jones','nasdaq','s&p 500','federal reserve','fed rate','global markets','european markets','asian markets','china stocks','us futures'] },
  { name: 'Stocks & Companies', terms: ['results','quarterly profit','revenue','earnings','board meeting','dividend','buyback','merger','acquisition','stake sale','block deal','bulk deal','promoter','shares','company','corporate'] },
  { name: 'Markets & Indices', terms: ['sensex','nifty','bse','nse','benchmark','indices','index','market close','market opening','bullish','bearish','rally','selloff','sell-off','equity','trading session','intraday','market breadth'] },
];

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function cleanText(input, maxLength = 420) {
  if (!input) return '';
  let value = String(input)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(Number(n), 0x10ffff)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(Math.min(parseInt(n, 16), 0x10ffff)))
    .replace(/\s+/g, ' ')
    .trim();
  if (value.length > maxLength) value = `${value.slice(0, maxLength - 1).trimEnd()}…`;
  return value;
}

function hostMatches(host, allowedHosts = []) {
  const normalized = String(host || '').toLowerCase();
  return allowedHosts.some((allowed) => normalized === allowed || normalized.endsWith(`.${allowed}`));
}

export function safeExternalUrl(rawUrl, allowedHosts = []) {
  try {
    if (String(rawUrl).length > 2048) return null;
    const url = new URL(String(rawUrl));
    if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return null;
    if (!hostMatches(url.hostname, allowedHosts)) return null;
    url.hash = '';
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_.*|fbclid|gclid|mc_cid|mc_eid|ref|source)$/i.test(key)) url.searchParams.delete(key);
    }
    return url.toString();
  } catch {
    return null;
  }
}

function xmlDecode(value) {
  return String(value || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(Number(n), 0x10ffff)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(Math.min(parseInt(n, 16), 0x10ffff)));
}

function readXmlTag(block, names) {
  for (const name of names) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`<${escaped}\\b[^>]*>([\\s\\S]*?)<\\/${escaped}\\s*>`, 'i');
    const match = block.match(regex);
    if (match) return xmlDecode(match[1]).trim();
  }
  return '';
}

function readXmlLink(block) {
  const textLink = readXmlTag(block, ['link']);
  if (textLink) return cleanText(textLink, 1000);
  const atomLink = block.match(/<link\b[^>]*\bhref=["']([^"']+)["'][^>]*\/?\s*>/i);
  return atomLink ? xmlDecode(atomLink[1]).trim() : '';
}

function readXmlMedia(block, tagName) {
  const expression = new RegExp(`<${tagName}\\b[^>]*\\burl=["']([^"']+)["'][^>]*\\/?\\s*>`, 'i');
  const match = block.match(expression);
  return match ? xmlDecode(match[1]).trim() : '';
}

export function parseFeedXml(xml) {
  const matches = [...String(xml).matchAll(/<(item|entry)\b[^>]*>[\s\S]*?<\/\1\s*>/gi)];
  return matches.slice(0, MAX_ITEMS_PER_FEED).map((match) => {
    const block = match[0];
    return {
      title: readXmlTag(block, ['title']),
      link: readXmlLink(block),
      guid: readXmlTag(block, ['guid', 'id']),
      isoDate: readXmlTag(block, ['pubDate', 'published', 'updated', 'dc:date', 'date']),
      contentSnippet: readXmlTag(block, ['description', 'summary']),
      content: readXmlTag(block, ['content:encoded', 'content']),
      enclosure: { url: readXmlMedia(block, 'enclosure') },
      mediaContent: { url: readXmlMedia(block, 'media:content') },
      mediaThumbnail: { url: readXmlMedia(block, 'media:thumbnail') },
    };
  });
}

function extractImage(item, source) {
  const candidates = [];
  if (item.enclosure?.url) candidates.push(item.enclosure.url);
  const addMedia = (value) => {
    if (!value) return;
    const list = Array.isArray(value) ? value : [value];
    for (const media of list) {
      if (typeof media === 'string') candidates.push(media);
      else if (media?.url) candidates.push(media.url);
      else if (media?.$?.url) candidates.push(media.$.url);
    }
  };
  addMedia(item.mediaContent);
  addMedia(item.mediaThumbnail);
  if (item.image?.url) candidates.push(item.image.url);
  for (const candidate of candidates) {
    const safe = safeExternalUrl(candidate, source.allowedImageHosts);
    if (safe) return safe;
  }
  return null;
}

export function classifyCategory(title, summary = '', fallback = 'Markets & Indices') {
  const text = `${title} ${summary}`.toLowerCase();
  const scores = CATEGORY_RULES.map((rule, index) => ({
    name: rule.name,
    index,
    score: rule.terms.reduce((total, term) => {
      const pattern = new RegExp(`\\b${escapeRegExp(term)}\\b`, 'i');
      return total + (pattern.test(text) ? (term.includes(' ') ? 2 : 1) : 0);
    }, 0),
  }));
  scores.sort((a, b) => b.score - a.score || a.index - b.index);
  return scores[0]?.score > 0 ? scores[0].name : fallback;
}

function normalizeTokens(value) {
  return cleanText(value, 500)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 2 && !STOP_WORDS.has(token));
}

function titleSimilarity(a, b) {
  const first = new Set(normalizeTokens(a));
  const second = new Set(normalizeTokens(b));
  if (first.size < 3 || second.size < 3) return 0;
  let overlap = 0;
  for (const token of first) if (second.has(token)) overlap += 1;
  if (overlap < 3) return 0;
  return overlap / Math.min(first.size, second.size);
}

function normalizedStoryKey(article) {
  try {
    const url = new URL(article.url);
    return `${url.hostname.toLowerCase()}${url.pathname.replace(/\/+$/, '').toLowerCase()}`;
  } catch {
    return normalizeTokens(article.title).join('-');
  }
}

export function deduplicateArticles(articles) {
  const sorted = [...articles].sort((a, b) => new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0));
  const unique = [];
  for (const article of sorted) {
    const date = new Date(article.publishedAt || Date.now()).getTime();
    const candidate = unique.find((existing) => {
      const oldDate = new Date(existing.publishedAt || Date.now()).getTime();
      const withinWindow = Math.abs(date - oldDate) <= 36 * 60 * 60 * 1000;
      return normalizedStoryKey(existing) === normalizedStoryKey(article) || (withinWindow && titleSimilarity(existing.title, article.title) >= 0.78);
    });
    if (!candidate) {
      unique.push({ ...article, alsoCovered: [] });
      continue;
    }
    const existingIds = new Set([candidate.sourceId, ...candidate.alsoCovered.map((item) => item.sourceId)]);
    if (!existingIds.has(article.sourceId)) {
      candidate.alsoCovered.push({
        sourceId: article.sourceId,
        source: article.source,
        url: article.url,
        title: article.title,
      });
    }
    if (!candidate.image && article.image) candidate.image = article.image;
    if ((!candidate.summary || candidate.summary.length < 40) && article.summary) candidate.summary = article.summary;
    candidate.importance = Math.max(candidate.importance || 0, article.importance || 0);
    candidate.category = classifyCategory(`${candidate.title} ${article.title}`, `${candidate.summary} ${article.summary}`, candidate.category);
  }
  return unique;
}

function importanceScore(title, description, source) {
  const text = `${title} ${description}`.toLowerCase();
  const highImpact = ['breaking','rbi','sebi','supreme court','fraud','default','bankruptcy','merger','acquisition','record high','record low','crash','circuit limit','ban','rate cut','rate hike','policy decision','quarterly results','profit jumps','profit falls'];
  const hits = highImpact.reduce((sum, word) => sum + (text.includes(word) ? 1 : 0), 0);
  return Math.min(100, Math.round(22 + hits * 13 + (source.trustWeight || 1) * 8));
}

function buildArticle(item, source) {
  const title = cleanText(item.title, 220);
  const url = safeExternalUrl(item.link || item.guid, source.allowedLinkHosts);
  if (!title || !url) return null;
  const rawDescription = item.contentSnippet || item.summary || item.description || item.content || '';
  const summary = source.allowSummary ? cleanText(rawDescription, 240) : '';
  const rawDate = item.isoDate || item.pubDate || item.date || null;
  const date = rawDate ? new Date(rawDate) : null;
  const publishedAt = date && Number.isFinite(date.getTime()) ? date.toISOString() : null;
  if (publishedAt && Date.now() - new Date(publishedAt).getTime() > MAX_AGE_HOURS * 60 * 60 * 1000) return null;
  const category = classifyCategory(title, summary, source.baseCategory);
  return {
    id: `${source.id}-${Buffer.from(url).toString('base64url').slice(0, 20)}`,
    title,
    url,
    source: source.name,
    sourceId: source.id,
    sourceKind: source.kind,
    publishedAt,
    summary,
    category,
    image: extractImage(item, source),
    importance: importanceScore(title, summary, source),
    fetchedAt: new Date().toISOString(),
  };
}

async function readResponseLimited(response, maxBytes = MAX_FEED_BYTES) {
  const reader = response.body?.getReader();
  if (!reader) return await response.text();
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error('Feed response exceeded the 2 MB safety limit');
    }
    chunks.push(value);
  }
  const joined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    joined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(joined);
}

async function fetchAllowlisted(source, initialUrl, options, maxRedirects = 3) {
  let currentUrl = safeExternalUrl(initialUrl, source.allowedLinkHosts);
  if (!currentUrl) throw new Error('Feed URL is not on the approved publisher domain');
  for (let redirects = 0; redirects <= maxRedirects; redirects += 1) {
    const response = await fetch(currentUrl, { ...options, redirect: 'manual' });
    if (![301, 302, 303, 307, 308].includes(response.status)) {
      return { response, finalUrl: currentUrl };
    }
    const location = response.headers.get('location');
    if (!location || redirects === maxRedirects) throw new Error('Feed exceeded the allowed redirect limit');
    const nextUrl = new URL(location, currentUrl).toString();
    const safeNextUrl = safeExternalUrl(nextUrl, source.allowedLinkHosts);
    if (!safeNextUrl) throw new Error('Feed redirect left the approved publisher domain');
    currentUrl = safeNextUrl;
  }
  throw new Error('Feed exceeded the allowed redirect limit');
}

export async function fetchSource(source) {
  const started = Date.now();
  try {
    const { response } = await fetchAllowlisted(source, source.url, {
      method: 'GET',
      headers: {
        'Accept': 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5',
        'User-Agent': 'MarketLedgerNewsReader/1.0 (+RSS reader; publisher-attributed links)',
      },
      signal: AbortSignal.timeout(9000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const xml = await readResponseLimited(response);
    if (!/<(?:rss|feed|rdf:RDF)\b/i.test(xml)) throw new Error('Response did not contain an RSS or Atom feed');
    const items = parseFeedXml(xml);
    const articles = items.map((item) => buildArticle(item, source)).filter(Boolean);
    return {
      articles,
      status: {
        id: source.id,
        name: source.name,
        state: 'online',
        httpStatus: response.status,
        itemCount: articles.length,
        durationMs: Date.now() - started,
        checkedAt: new Date().toISOString(),
        error: null,
      },
    };
  } catch (error) {
    return {
      articles: [],
      status: {
        id: source.id,
        name: source.name,
        state: 'error',
        httpStatus: null,
        itemCount: 0,
        durationMs: Date.now() - started,
        checkedAt: new Date().toISOString(),
        error: cleanText(error?.message || 'Unknown source error', 160),
      },
    };
  }
}

async function redisCommand(args) {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  const response = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(3500),
  });
  if (!response.ok) throw new Error(`Redis REST returned HTTP ${response.status}`);
  const body = await response.json();
  if (body.error) throw new Error('Redis command failed');
  return body.result;
}

export async function readSnapshot() {
  try {
    const value = await redisCommand(['GET', CACHE_KEY]);
    if (value) {
      const snapshot = typeof value === 'string' ? JSON.parse(value) : value;
      if (snapshot && Array.isArray(snapshot.articles)) {
        globalThis.__marketLedgerSnapshot = snapshot;
        return snapshot;
      }
    }
  } catch {
    // Fall back to the warm function instance cache when Redis is unavailable.
  }
  const memorySnapshot = globalThis.__marketLedgerSnapshot;
  return memorySnapshot && Array.isArray(memorySnapshot.articles) ? memorySnapshot : null;
}

async function writeSnapshot(snapshot) {
  globalThis.__marketLedgerSnapshot = snapshot;
  try {
    await redisCommand(['SET', CACHE_KEY, JSON.stringify(snapshot), 'EX', 86400]);
  } catch (error) {
    console.error('Snapshot cache write failed:', cleanText(error?.message, 120));
  }
}

export async function refreshFeeds({ previousSnapshot = null } = {}) {
  const sources = getActiveSources();
  const results = await Promise.all(sources.map((source) => fetchSource(source)));
  const activeIds = new Set(sources.map((source) => source.id));
  const freshArticles = results.flatMap((result) => result.articles);
  const previousArticles = (previousSnapshot?.articles || []).filter((article) => {
    const failed = results.find((result) => result.status.id === article.sourceId)?.status.state === 'error';
    return failed && activeIds.has(article.sourceId) && Date.now() - new Date(article.publishedAt || 0).getTime() < 48 * 60 * 60 * 1000;
  });
  const articles = deduplicateArticles([...freshArticles, ...previousArticles])
    .sort((a, b) => (b.importance - a.importance) || (new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0)))
    .slice(0, 240);
  const snapshot = {
    updatedAt: new Date().toISOString(),
    timezone: 'Asia/Kolkata',
    articles,
    sourceChecks: results.map((result) => result.status),
    sources: getSourceSummary(),
    activeSourceCount: sources.length,
    cacheMode: process.env.UPSTASH_REDIS_REST_URL ? 'upstash' : 'instance-memory',
  };
  await writeSnapshot(snapshot);
  return snapshot;
}

export async function getNewsSnapshot({ force = false } = {}) {
  const cached = await readSnapshot();
  const age = cached?.updatedAt ? Date.now() - new Date(cached.updatedAt).getTime() : Infinity;
  if (!force && cached && age < 10 * 60 * 1000) return cached;
  return await refreshFeeds({ previousSnapshot: cached });
}

async function checkArticleLink(article) {
  const source = getActiveSources().find((entry) => entry.id === article.sourceId);
  if (!source) return { title: article.title, state: 'unverified', message: 'Source is not currently enabled' };
  const safeUrl = safeExternalUrl(article.url, source.allowedLinkHosts);
  if (!safeUrl) return { title: article.title, state: 'invalid', message: 'Link failed the publisher-domain allowlist' };
  const started = Date.now();
  try {
    let { response } = await fetchAllowlisted(source, safeUrl, {
      method: 'HEAD',
      headers: { 'User-Agent': 'MarketLedgerLinkChecker/1.0' },
      signal: AbortSignal.timeout(6500),
    });
    if (response.status === 405 || response.status === 501) {
      ({ response } = await fetchAllowlisted(source, safeUrl, {
        method: 'GET',
        headers: { Range: 'bytes=0-0', 'User-Agent': 'MarketLedgerLinkChecker/1.0' },
        signal: AbortSignal.timeout(6500),
      }));
    }
    const state = response.status >= 200 && response.status < 400 ? 'reachable' : response.status === 403 || response.status === 429 ? 'restricted' : response.status === 404 || response.status === 410 ? 'not-found' : 'error';
    return { title: article.title, state, httpStatus: response.status, durationMs: Date.now() - started };
  } catch (error) {
    const message = cleanText(error?.message || 'Network check failed', 120);
    const state = /redirect left the approved|redirect limit/i.test(message) ? 'redirect-blocked' : 'unverified';
    return { title: article.title, state, message, durationMs: Date.now() - started };
  }
}

export async function runHealthCheck() {
  const snapshot = await getNewsSnapshot({ force: true });
  const sample = snapshot.articles.slice(0, 8);
  const linkChecks = await Promise.all(sample.map(checkArticleLink));
  const feedsOnline = snapshot.sourceChecks.filter((source) => source.state === 'online').length;
  const feedsFailed = snapshot.sourceChecks.length - feedsOnline;
  const linksReachable = linkChecks.filter((link) => link.state === 'reachable').length;
  const linksUnavailable = linkChecks.filter((link) => link.state === 'not-found' || link.state === 'invalid' || link.state === 'redirect-blocked').length;
  const linksRestricted = linkChecks.filter((link) => link.state === 'restricted').length;
  const linksUnverified = linkChecks.filter((link) => link.state === 'unverified' || link.state === 'error').length;
  return {
    checkedAt: new Date().toISOString(),
    summary: {
      feedsOnline,
      feedsFailed,
      feedsTotal: snapshot.sourceChecks.length,
      articleLinksTested: linkChecks.length,
      articleLinksReachable: linksReachable,
      articleLinksUnavailable: linksUnavailable,
      articleLinksRestricted: linksRestricted,
      articleLinksUnverified: linksUnverified,
    },
    feeds: snapshot.sourceChecks,
    articleLinks: linkChecks,
    sources: snapshot.sources,
    updatedAt: snapshot.updatedAt,
  };
}

export function rateLimit(req, key, maxRequests = 45, windowMs = 60_000) {
  const globalKey = '__marketLedgerRateLimits';
  const now = Date.now();
  globalThis[globalKey] ||= new Map();
  const limits = globalThis[globalKey];
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim().slice(0, 64);
  const bucketKey = `${key}:${ip}`;
  const current = limits.get(bucketKey);
  if (!current || now - current.start >= windowMs) {
    limits.set(bucketKey, { start: now, count: 1 });
    if (limits.size > 2000) {
      for (const [entryKey, entry] of limits) if (now - entry.start > windowMs * 2) limits.delete(entryKey);
    }
    return true;
  }
  current.count += 1;
  return current.count <= maxRequests;
}

export function setApiSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
}
