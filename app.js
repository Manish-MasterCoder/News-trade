import { CATEGORY_NAMES, CATEGORY_LABELS, getVisibleCategories } from './shared/categories.js';

const state = {
  articles: [],
  category: 'All',
  query: '',
  sort: 'top',
  savedOnly: false,
  saved: new Set(readSaved()),
  page: 1,
  pageSize: 12,
  healthTimer: null,
  refreshTimer: null,
  lastHealthAt: 0,
  healthStarted: false,
  sources: [],
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const categoryNames = ['All', ...CATEGORY_NAMES];
const SAFE_ARTICLE_HOSTS = [
  'nseindia.com', 'nseindia.in', 'sebi.gov.in', 'rbi.org.in', 'bseindia.com',
  'economictimes.indiatimes.com', 'livemint.com', 'business-standard.com',
  'financialexpress.com', 'thehindubusinessline.com', 'moneycontrol.com',
  'cnbctv18.com', 'ndtvprofit.com', 'businesstoday.in',
];
const SAFE_IMAGE_HOSTS = [
  'nseindia.com', 'nseindia.in', 'sebi.gov.in', 'rbi.org.in', 'bseindia.com',
  'etimg.com', 'economictimes.indiatimes.com', 'livemint.com',
  'business-standard.com', 'bsmedia.business-standard.com',
];

function readSaved() {
  try {
    const value = JSON.parse(localStorage.getItem('market-ledger:saved:v1') || '[]');
    return Array.isArray(value) ? value.filter((id) => typeof id === 'string').slice(0, 500) : [];
  } catch { return []; }
}

function persistSaved() {
  try { localStorage.setItem('market-ledger:saved:v1', JSON.stringify([...state.saved].slice(0, 500))); }
  catch { toast('Reading list could not be saved in this browser.'); }
  $('#saved-count').textContent = String(state.saved.size);
}

function toast(message) {
  const element = $('#toast');
  element.textContent = message;
  element.classList.add('visible');
  window.clearTimeout(toast.timer);
  toast.timer = window.setTimeout(() => element.classList.remove('visible'), 2600);
}

function formatDate(value, options = {}) {
  if (!value) return 'Time not supplied';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Time not supplied';
  const usesDateStyle = Object.hasOwn(options, 'dateStyle') || Object.hasOwn(options, 'timeStyle');
  const displayOptions = usesDateStyle ? options : { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', ...options };
  return new Intl.DateTimeFormat('en-IN', { ...displayOptions, timeZone: 'Asia/Kolkata' }).format(date);
}

function relativeTime(value) {
  if (!value) return 'Time not supplied';
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return 'Time not supplied';
  const minutes = Math.max(0, Math.round((Date.now() - timestamp) / 60000));
  if (minutes < 2) return 'Just published';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

function hostAllowed(host, allowlist) {
  const normalized = String(host || '').toLowerCase();
  return allowlist.some((allowed) => normalized === allowed || normalized.endsWith(`.${allowed}`));
}

function safeImageUrl(value) {
  try {
    if (typeof value !== 'string' || value.length > 2048) return null;
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return null;
    if (!hostAllowed(url.hostname, SAFE_IMAGE_HOSTS)) return null;
    return url.toString();
  } catch { return null; }
}

function safeArticleUrl(value) {
  try {
    if (typeof value !== 'string' || value.length > 2048) return null;
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return null;
    if (!hostAllowed(url.hostname, SAFE_ARTICLE_HOSTS)) return null;
    url.hash = '';
    return url.toString();
  } catch { return null; }
}

function createImage(article, lead = false) {
  const wrapper = document.createElement('div');
  wrapper.className = lead ? 'lead-image' : 'news-image';
  const imageUrl = safeImageUrl(article.image);
  if (imageUrl) {
    const image = document.createElement('img');
    image.src = imageUrl;
    image.alt = `Publisher-supplied image for: ${article.title}`;
    image.loading = lead ? 'eager' : 'lazy';
    image.decoding = 'async';
    image.referrerPolicy = 'no-referrer';
    image.width = 1200;
    image.height = 675;
    image.sizes = lead ? '(max-width: 820px) 100vw, 62vw' : '(max-width: 820px) 100vw, 34vw';
    if (lead) image.fetchPriority = 'high';
    image.addEventListener('error', () => {
      wrapper.replaceChildren(createFallbackImage(article.category));
    }, { once: true });
    wrapper.append(image);
  } else {
    wrapper.append(createFallbackImage(article.category));
  }
  return wrapper;
}

function createFallbackImage(category = 'Markets') {
  const placeholder = document.createElement('div');
  placeholder.className = 'image-placeholder';
  const label = document.createElement('span');
  label.textContent = String(category || 'Market Brief').toUpperCase();
  placeholder.append(label);
  return placeholder;
}

function makeExternalLink(url, title, className = '') {
  const safeUrl = safeArticleUrl(url);
  if (!safeUrl) {
    const unavailable = document.createElement('span');
    unavailable.textContent = title || 'Original publisher link unavailable';
    if (className) unavailable.className = className;
    return unavailable;
  }
  const anchor = document.createElement('a');
  anchor.href = safeUrl;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer nofollow';
  anchor.referrerPolicy = 'no-referrer';
  anchor.textContent = title;
  if (className) anchor.className = className;
  return anchor;
}

function createMeta(article, compact = false) {
  const meta = document.createElement('div');
  meta.className = compact ? 'latest-meta' : 'story-meta';
  const source = document.createElement('span');
  source.className = 'story-source';
  source.textContent = article.source;
  const divider = document.createElement('span');
  divider.className = 'meta-dot';
  const time = document.createElement('time');
  time.dateTime = article.publishedAt || '';
  time.textContent = relativeTime(article.publishedAt);
  meta.append(source, divider, time);
  return meta;
}

function sortArticles(articles) {
  const copy = [...articles];
  if (state.sort === 'newest') {
    copy.sort((a, b) => new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0));
  } else {
    copy.sort((a, b) => (b.importance || 0) - (a.importance || 0) || new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0));
  }
  return copy;
}

function filteredArticles() {
  let articles = [...state.articles];
  if (state.category !== 'All') articles = articles.filter((article) => article.category === state.category);
  if (state.savedOnly) articles = articles.filter((article) => state.saved.has(article.id));
  const query = state.query.trim().toLocaleLowerCase('en-IN');
  if (query) articles = articles.filter((article) => `${article.title} ${article.summary || ''} ${article.source} ${article.category}`.toLocaleLowerCase('en-IN').includes(query));
  return sortArticles(articles);
}

function renderLead() {
  const holder = $('#lead-story');
  const featured = sortArticles(state.articles)[0];
  holder.replaceChildren();
  if (!featured) {
    const fallback = document.createElement('div');
    fallback.className = 'lead-placeholder';
    const eyebrow = document.createElement('span');
    eyebrow.className = 'placeholder-kicker';
    eyebrow.textContent = 'MARKET LEDGER';
    const title = document.createElement('h2');
    title.textContent = 'Your market briefing is getting ready.';
    const note = document.createElement('p');
    note.textContent = 'No verified headlines have arrived yet. Check the source monitor for feed status and publisher permissions.';
    fallback.append(eyebrow, title, note);
    holder.append(fallback);
    return;
  }
  const card = document.createElement('div');
  card.className = 'lead-story-card';
  const copy = document.createElement('div');
  copy.className = 'lead-story-copy';
  const kicker = document.createElement('div');
  kicker.className = 'story-kicker';
  kicker.textContent = 'TOP MARKET STORY';
  const kickerRule = document.createElement('span');
  kickerRule.className = 'kicker-divider';
  kicker.append(kickerRule);
  const title = document.createElement('h2');
  title.className = 'lead-story-title';
  title.append(makeExternalLink(featured.url, featured.title));
  const summary = document.createElement('p');
  summary.className = 'lead-story-summary';
  summary.textContent = featured.summary || 'Open the original publisher report for the full article and its supporting detail.';
  const meta = createMeta(featured);
  copy.append(kicker, title, summary, meta);
  card.append(copy, createImage(featured, true));
  holder.append(card);
}

function renderLatestRail() {
  const holder = $('#latest-rail');
  holder.replaceChildren();
  const articles = sortArticles(state.articles).slice(1, 5);
  if (!articles.length) {
    const note = document.createElement('p');
    note.className = 'muted-copy';
    note.textContent = 'New headlines will appear here after the feeds respond.';
    holder.append(note);
    return;
  }
  for (const article of articles) {
    const item = document.createElement('article');
    item.className = 'latest-item';
    const category = document.createElement('div');
    category.className = 'latest-category';
    category.textContent = article.category;
    const link = makeExternalLink(article.url, article.title);
    const meta = document.createElement('div');
    meta.className = 'latest-meta';
    meta.textContent = `${article.source} · ${relativeTime(article.publishedAt)}`;
    item.append(category, link, meta);
    holder.append(item);
  }
}

function renderCoverage(article) {
  const wrapper = document.createElement('div');
  wrapper.className = 'coverage-list';
  for (const coverage of (article.alsoCovered || [])) {
    wrapper.append(makeExternalLink(coverage.url, `${coverage.source} · ${coverage.title}`));
  }
  return wrapper;
}

function renderNewsCard(article) {
  const card = document.createElement('article');
  card.className = 'news-card';
  card.dataset.articleId = article.id;
  card.append(createImage(article));
  const category = document.createElement('span');
  category.className = 'news-category';
  category.textContent = article.category;
  const title = document.createElement('h3');
  title.className = 'news-title';
  title.append(makeExternalLink(article.url, article.title));
  card.append(category, title);
  if (article.summary) {
    const summary = document.createElement('p');
    summary.className = 'news-summary';
    summary.textContent = article.summary;
    card.append(summary);
  }
  const footer = document.createElement('div');
  footer.className = 'news-card-footer';
  footer.append(createMeta(article, true));
  const actions = document.createElement('div');
  actions.className = 'card-actions';
  const save = document.createElement('button');
  save.type = 'button';
  save.className = 'save-button';
  save.dataset.saveId = article.id;
  save.setAttribute('aria-pressed', String(state.saved.has(article.id)));
  save.textContent = state.saved.has(article.id) ? '★ Saved' : '☆ Save';
  save.addEventListener('click', () => toggleSaved(article.id));
  actions.append(save);
  if (article.alsoCovered?.length) {
    const coverage = document.createElement('button');
    coverage.type = 'button';
    coverage.className = 'coverage-button';
    coverage.textContent = `+${article.alsoCovered.length} coverage`;
    coverage.setAttribute('aria-expanded', 'false');
    const list = renderCoverage(article);
    list.hidden = true;
    coverage.addEventListener('click', () => {
      list.hidden = !list.hidden;
      coverage.setAttribute('aria-expanded', String(!list.hidden));
    });
    actions.append(coverage);
    card.append(footer, actions, list);
    return card;
  }
  footer.append(actions);
  card.append(footer);
  return card;
}

function renderNews() {
  const results = filteredArticles();
  const holder = $('#news-grid');
  const empty = $('#empty-state');
  const visible = results.slice(0, state.page * state.pageSize);
  holder.replaceChildren(...visible.map(renderNewsCard));
  holder.setAttribute('aria-busy', 'false');
  empty.hidden = results.length !== 0;
  $('#load-more').hidden = visible.length >= results.length || results.length === 0;
  $('#clear-filters').hidden = state.articles.length === 0;
  $('#results-heading').textContent = state.savedOnly ? 'Your saved stories' : state.category === 'All' ? 'Latest market intelligence' : state.category;
  $('#saved-count').textContent = String(state.saved.size);
  if (!results.length && state.articles.length) $('#feed-status').textContent = 'No stories match your filters.';
  else if (state.articles.length) $('#feed-status').textContent = `${results.length} unique stories · ${new Set(state.articles.map((article) => article.sourceId)).size} responding sources`;
}

function syncCategoryNavigation() {
  const available = new Set(getVisibleCategories(state.articles));
  $$('.nav-link').forEach((button) => {
    const category = button.dataset.category;
    button.hidden = category !== 'All' && !available.has(category);
    button.classList.toggle('active', category === state.category);
    const label = category === 'All' ? 'Top Stories' : CATEGORY_LABELS[category] || category;
    button.textContent = label;
  });
  const mobileNavToggle = $('#mobile-nav-toggle');
  mobileNavToggle.hidden = available.size === 0;
  if (!available.size) {
    $('#category-links').classList.remove('open');
    mobileNavToggle.setAttribute('aria-expanded', 'false');
  }
  if (state.category !== 'All' && !available.has(state.category)) state.category = 'All';
  $$('.nav-link').forEach((button) => button.classList.toggle('active', button.dataset.category === state.category));
}

function renderAll() {
  syncCategoryNavigation();
  renderLead();
  renderLatestRail();
  renderNews();
}

function toggleSaved(id) {
  if (state.saved.has(id)) {
    state.saved.delete(id);
    toast('Removed from your reading list.');
  } else {
    state.saved.add(id);
    toast('Saved to your reading list.');
  }
  persistSaved();
  renderAll();
}

function renderSourceMiniList(sourceChecks = [], sources = []) {
  const holder = $('#source-mini-list');
  holder.replaceChildren();
  const checksById = new Map(sourceChecks.map((check) => [check.id, check]));
  for (const source of sources) {
    const check = checksById.get(source.id);
    const row = document.createElement('div');
    row.className = 'source-mini-row';
    const name = document.createElement('span');
    name.textContent = source.shortName || source.name;
    const status = document.createElement('span');
    let label = 'Link only';
    let statusClass = 'pending';
    if (source.connectorStatus === 'permission-required') {
      label = 'Permission';
    } else if (source.enabled) {
      label = check?.state === 'online' ? 'Online' : check ? 'Feed issue' : 'Checking';
      statusClass = check?.state === 'online' ? 'online' : check ? 'error' : 'pending';
    } else if (source.connectorStatus === 'not-configured') {
      label = 'Not configured';
    }
    status.className = `status-pill ${statusClass}`;
    status.textContent = label;
    status.title = source.note || source.kind || '';
    row.append(name, status);
    holder.append(row);
  }
  if (!sources.length) {
    const row = document.createElement('div');
    row.className = 'source-mini-row';
    row.textContent = 'Publisher directory is unavailable.';
    holder.append(row);
  }
}

function renderPublisherDirectory(sources = [], sourceChecks = []) {
  const holder = $('.publisher-links');
  if (!holder) return;
  holder.replaceChildren();
  const checksById = new Map(sourceChecks.map((check) => [check.id, check]));
  const groups = new Map();
  for (const source of sources) {
    if (!source.website) continue;
    const key = source.id?.startsWith('nse-') ? 'nse-group' : source.id;
    if (!groups.has(key)) groups.set(key, { source, feeds: [] });
    groups.get(key).feeds.push(source);
  }
  for (const group of groups.values()) {
    const source = group.source;
    const publisherUrl = safeArticleUrl(source.website);
    if (!publisherUrl) continue;
    const link = document.createElement('a');
    link.href = publisherUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer nofollow';
    link.referrerPolicy = 'no-referrer';
    const label = document.createElement('span');
    label.className = 'publisher-name';
    label.textContent = source.id?.startsWith('nse-') ? 'NSE' : (source.shortName || source.name);
    const status = document.createElement('span');
    status.className = 'publisher-status';
    const required = group.feeds.some((item) => item.connectorStatus === 'permission-required');
    const enabled = group.feeds.filter((item) => item.enabled);
    const checks = enabled.map((item) => checksById.get(item.id)).filter(Boolean);
    const online = checks.filter((item) => item.state === 'online').length;
    if (required) {
      status.textContent = 'Syndication approval needed';
      status.classList.add('pending');
    } else if (enabled.length) {
      status.textContent = checks.length === enabled.length
        ? `${online}/${enabled.length} feeds online`
        : `${checks.length}/${enabled.length} feeds checked`;
      status.classList.add(checks.length === enabled.length && online === enabled.length ? 'online' : 'pending');
    } else if (group.feeds.some((item) => item.note && /licen[cs]e|permission|approval/i.test(item.note))) {
      status.textContent = 'Rights review needed';
      status.classList.add('pending');
    } else {
      status.textContent = 'Direct link only';
    }
    link.append(label, status);
    holder.append(link);
  }
}

function renderStatus(data) {
  const checks = Array.isArray(data.sourceChecks) ? data.sourceChecks : [];
  const online = checks.filter((source) => source.state === 'online').length;
  const failed = checks.length - online;
  $('#feed-count').textContent = `${online}/${checks.length} sources online`;
  $('#last-updated').textContent = `Updated ${formatDate(data.updatedAt, { hour: '2-digit', minute: '2-digit' })}`;
  $('#front-page-date').textContent = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' }).format(new Date());
  $('#source-summary').textContent = `${online} online · ${failed} with issues · ${(Array.isArray(data.articles) ? data.articles.length : 0)} unique stories`;
  $('#health-led').classList.toggle('online', checks.length > 0 && failed === 0);
  state.sources = Array.isArray(data.sources) ? data.sources : [];
  renderSourceMiniList(checks, state.sources);
  renderPublisherDirectory(state.sources, checks);
}

async function loadNews({ force = false } = {}) {
  const button = $('#refresh-button');
  if (button) button.disabled = true;
  $('#feed-status').textContent = force ? 'Refreshing source feeds…' : 'Connecting to news sources…';
  try {
    const response = await fetch(`/api/news${force ? '?refresh=1' : ''}`, { headers: { Accept: 'application/json' }, cache: 'no-store' });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || `News service returned ${response.status}`);
    state.articles = Array.isArray(payload.articles) ? payload.articles.filter((article) => {
      return article && typeof article.title === 'string' && article.title.trim()
        && safeArticleUrl(article.url) && CATEGORY_NAMES.includes(article.category)
        && typeof article.sourceId === 'string' && typeof article.source === 'string';
    }) : [];
    if (state.category !== 'All' && !getVisibleCategories(state.articles).includes(state.category)) state.category = 'All';
    state.page = 1;
    renderStatus(payload);
    renderAll();
    if (!state.articles.length) {
      const onlineSources = (payload.sourceChecks || []).filter((source) => source.state === 'online').length;
      $('#feed-status').textContent = onlineSources > 0
        ? 'Feeds responded, but no recent stories were returned.'
        : 'The configured news feeds are not responding. Review the source monitor and try again.';
      $('#empty-state h3').textContent = onlineSources > 0 ? 'No recent headlines yet' : 'No headlines are available';
      $('#empty-state p').textContent = onlineSources > 0
        ? 'The connected sources responded, but none has supplied a recent story in the current news window.'
        : 'The configured feeds have not supplied a verified story. Check the source monitor or try again later.';
      $('#clear-filters').hidden = true;
    }
  } catch (error) {
    $('#feed-status').textContent = state.articles.length
      ? 'A refresh failed. Showing the last successfully loaded headlines.'
      : 'The news service is temporarily unavailable.';
    toast('The news service could not refresh.');
    if (state.articles.length) {
      renderAll();
    } else {
      $('#news-grid').setAttribute('aria-busy', 'false');
      $('#news-grid').replaceChildren();
      $('#empty-state').hidden = false;
      $('#empty-state h3').textContent = 'The news desk is temporarily offline';
      $('#empty-state p').textContent = 'Try refreshing, or check the source monitor for connection details.';
      $('#clear-filters').hidden = true;
    }
  } finally {
    if (button) button.disabled = false;
    if (!state.healthStarted) {
      state.healthStarted = true;
      window.setTimeout(() => runHealthTest({ open: false, refresh: false }), 1200);
    }
  }
}

function renderHealthReport(report) {
  const holder = $('#health-report');
  holder.replaceChildren();
  const feedGroup = document.createElement('section');
  feedGroup.className = 'health-group';
  const feedTitle = document.createElement('h3');
  const summary = report.summary || {};
  feedTitle.textContent = `Feed endpoints (${summary.feedsOnline || 0}/${summary.feedsTotal || 0} online)`;
  feedGroup.append(feedTitle);
  for (const feed of (report.feeds || [])) {
    const line = document.createElement('div');
    line.className = 'health-line';
    const content = document.createElement('div');
    const strong = document.createElement('strong');
    strong.textContent = feed.name;
    const small = document.createElement('small');
    small.textContent = feed.state === 'online'
      ? `${feed.itemCount} usable stories · ${feed.durationMs} ms · HTTP ${feed.httpStatus}`
      : `${feed.error || 'Feed did not respond'}${feed.httpStatus ? ` · HTTP ${feed.httpStatus}` : ''}`;
    content.append(strong, small);
    const pill = document.createElement('span');
    pill.className = `status-pill ${feed.state === 'online' ? 'online' : 'error'}`;
    pill.textContent = feed.state || 'unknown';
    line.append(content, pill);
    feedGroup.append(line);
  }
  const linkGroup = document.createElement('section');
  linkGroup.className = 'health-group';
  const linkTitle = document.createElement('h3');
  linkTitle.textContent = `Sample article links (${summary.articleLinksTested || 0} tested)`;
  linkGroup.append(linkTitle);
  for (const link of (report.articleLinks || [])) {
    const line = document.createElement('div');
    line.className = 'health-line';
    const content = document.createElement('div');
    const strong = document.createElement('strong');
    strong.textContent = `${link.source ? `${link.source} · ` : ''}${link.title || 'Article link'}`;
    const small = document.createElement('small');
    small.textContent = link.message || (link.httpStatus ? `HTTP ${link.httpStatus} · ${link.durationMs} ms` : 'Publisher did not confirm this link');
    content.append(strong, small);
    const pill = document.createElement('span');
    pill.className = `status-pill ${link.state === 'reachable' ? 'online' : link.state === 'not-found' || link.state === 'invalid' ? 'error' : 'pending'}`;
    pill.textContent = link.state;
    line.append(content, pill);
    linkGroup.append(line);
  }
  if (!(report.articleLinks || []).length) {
    const line = document.createElement('p');
    line.className = 'muted-copy';
    line.textContent = 'No active article URLs were available to test.';
    linkGroup.append(line);
  }
  holder.append(feedGroup, linkGroup);
  $('#health-checked-at').textContent = `Checked ${formatDate(report.checkedAt, { dateStyle: 'medium', timeStyle: 'short' })}. Article tests are a sample, not a guarantee that every publisher page will remain online.`;
}

async function runHealthTest({ open = true, refresh = false } = {}) {
  const button = $('#run-health');
  if (button) {
    button.disabled = true;
    button.textContent = 'Testing connections…';
  }
  if (open) $('#source-drawer').hidden = false;
  $('#health-report').textContent = 'Checking feed endpoints and recent article links…';
  try {
    const response = await fetch(`/api/health${refresh ? '?refresh=1' : ''}`, { headers: { Accept: 'application/json' }, cache: 'no-store' });
    const report = await response.json();
    if (!response.ok) throw new Error(report.error || `Health service returned ${response.status}`);
    renderHealthReport(report);
    state.lastHealthAt = Date.now();
    const summary = report.summary || {};
    const allOkay = summary.feedsFailed === 0
      && summary.articleLinksUnavailable === 0
      && summary.articleLinksRestricted === 0
      && summary.articleLinksUnverified === 0;
    $('#health-led').classList.toggle('online', (summary.feedsFailed || 0) === 0);
    toast(allOkay ? 'All tested feeds and sampled article links responded.' : 'Health test finished. Review restricted or unverified links in the report.');
  } catch (error) {
    $('#health-report').textContent = error.message || 'The health test could not complete.';
    toast('Source health check failed.');
  } finally {
    if (button) {
      button.disabled = false;
      button.replaceChildren(document.createTextNode('Run full health test '));
      const arrow = document.createElement('span');
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '↗';
      button.append(arrow);
    }
  }
}

function setCategory(category) {
  const available = new Set(getVisibleCategories(state.articles));
  state.category = categoryNames.includes(category) && (category === 'All' || available.has(category)) ? category : 'All';
  state.savedOnly = false;
  $('#saved-filter').setAttribute('aria-pressed', 'false');
  $$('.nav-link').forEach((button) => button.classList.toggle('active', button.dataset.category === state.category));
  state.page = 1;
  renderNews();
  $('#category-links').classList.remove('open');
  $('#mobile-nav-toggle').setAttribute('aria-expanded', 'false');
  $('#results-heading').textContent = state.category === 'All' ? 'Latest market intelligence' : state.category;
}

function configureEvents() {
  $$('.nav-link').forEach((button) => button.addEventListener('click', () => setCategory(button.dataset.category)));
  $('#search-input').addEventListener('input', (event) => { state.query = event.target.value; state.page = 1; renderNews(); });
  $('#sort-select').addEventListener('change', (event) => { state.sort = event.target.value; state.page = 1; renderAll(); });
  $('#saved-filter').addEventListener('click', () => {
    state.savedOnly = !state.savedOnly;
    state.category = 'All';
    $('#saved-filter').setAttribute('aria-pressed', String(state.savedOnly));
    $$('.nav-link').forEach((button) => button.classList.toggle('active', button.dataset.category === 'All'));
    state.page = 1;
    renderNews();
  });
  $('#open-saved').addEventListener('click', () => {
    state.savedOnly = true;
    state.category = 'All';
    $('#saved-filter').setAttribute('aria-pressed', 'true');
    renderNews();
    document.querySelector('.control-deck').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('#refresh-button').addEventListener('click', () => loadNews({ force: true }));
  $('#run-health').addEventListener('click', () => runHealthTest({ open: true, refresh: true }));
  $('#close-health').addEventListener('click', () => { $('#source-drawer').hidden = true; });
  $('#load-more').addEventListener('click', () => { state.page += 1; renderNews(); });
  $('#clear-filters').addEventListener('click', () => {
    state.category = 'All'; state.query = ''; state.savedOnly = false; state.page = 1;
    $('#search-input').value = ''; $('#saved-filter').setAttribute('aria-pressed', 'false');
    $$('.nav-link').forEach((button) => button.classList.toggle('active', button.dataset.category === 'All'));
    renderNews();
  });
  $('#mobile-nav-toggle').addEventListener('click', () => {
    const open = $('#category-links').classList.toggle('open');
    $('#mobile-nav-toggle').setAttribute('aria-expanded', String(open));
  });
  $('#theme-toggle').addEventListener('click', () => {
    const root = document.documentElement;
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    try { localStorage.setItem('market-ledger:theme', next); } catch { /* theme remains active for this page */ }
    $('.theme-label').textContent = next === 'dark' ? 'Light mode' : 'Dark mode';
    $('meta[name="theme-color"]').content = next === 'dark' ? '#171715' : '#f3f0e8';
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === '/' && !['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)) {
      event.preventDefault(); $('#search-input').focus();
    }
    if (event.key === 'Escape') { $('#source-drawer').hidden = true; $('#search-input').blur(); }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - state.lastHealthAt > 30 * 60 * 1000) runHealthTest({ open: false });
  });
}

function initialize() {
  const now = new Date();
  $('#today-date').textContent = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }).format(now);
  $('#copyright-year').textContent = String(now.getFullYear());
  let theme = 'light';
  try { theme = localStorage.getItem('market-ledger:theme') || 'light'; } catch { /* use default */ }
  document.documentElement.dataset.theme = theme === 'dark' ? 'dark' : 'light';
  $('.theme-label').textContent = theme === 'dark' ? 'Light mode' : 'Dark mode';
  $('#saved-count').textContent = String(state.saved.size);
  configureEvents();
  loadNews();
  // The hourly Vercel schedule refreshes the feeds server-side; this keeps an
  // already-open tab current without hammering the publisher feeds directly.
  state.refreshTimer = window.setInterval(() => loadNews(), 10 * 60 * 1000);
  state.healthTimer = window.setInterval(() => runHealthTest({ open: false, refresh: false }), 30 * 60 * 1000);
}

initialize();
