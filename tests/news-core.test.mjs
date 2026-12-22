import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanText,
  classifyCategory,
  deduplicateArticles,
  fetchSource,
  parseFeedXml,
  rateLimit,
  safeExternalUrl,
} from '../api/lib/news-core.js';

const now = Date.parse('2026-12-22T10:00:00.000Z');

const article = (overrides = {}) => ({
  id: 'story-1',
  title: 'SEBI issues new rules for stock market intermediaries',
  url: 'https://www.sebi.gov.in/legal/story-1.html',
  source: 'SEBI',
  sourceId: 'sebi',
  publishedAt: new Date(now).toISOString(),
  summary: 'Regulatory update for market intermediaries.',
  category: 'Regulation & Filings',
  importance: 65,
  ...overrides,
});

test('cleanText removes markup and embedded script content', () => {
  assert.equal(cleanText('<p>Market update</p><script>alert(1)</script><b>today</b>'), 'Market update today');
});

test('safeExternalUrl allows approved HTTPS hosts and strips tracking parameters', () => {
  const url = safeExternalUrl(
    'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?utm_source=feed&id=1#section',
    ['rbi.org.in'],
  );
  assert.equal(url, 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?id=1');
});

test('safeExternalUrl rejects HTTP, credentials and lookalike publisher domains', () => {
  assert.equal(safeExternalUrl('http://www.rbi.org.in/news', ['rbi.org.in']), null);
  assert.equal(safeExternalUrl('https://user:pass@www.rbi.org.in/news', ['rbi.org.in']), null);
  assert.equal(safeExternalUrl('https://rbi.org.in.attacker.example/news', ['rbi.org.in']), null);
});

test('category classifier assigns each story to the strongest single category', () => {
  assert.equal(classifyCategory('SEBI issues a new circular for market intermediaries'), 'Regulation & Filings');
  assert.equal(classifyCategory('RBI changes repo rate after policy review'), 'Banking & Finance');
  assert.equal(classifyCategory('Company announces quarterly profit and dividend'), 'Stocks & Companies');
});

test('deduplication merges cross-publisher coverage under one primary story', () => {
  const items = [
    article({ id: 'sebi-story', source: 'SEBI', sourceId: 'sebi' }),
    article({
      id: 'mint-story',
      title: 'SEBI announces new rules for stock market intermediaries',
      url: 'https://www.livemint.com/market/sebi-rules-story.html',
      source: 'Mint',
      sourceId: 'mint',
      publishedAt: new Date(now + 60 * 60 * 1000).toISOString(),
    }),
  ];
  const result = deduplicateArticles(items);
  assert.equal(result.length, 1);
  assert.equal(result[0].category, 'Regulation & Filings');
  assert.equal(result[0].alsoCovered.length, 1);
  assert.equal(result[0].alsoCovered[0].source, 'SEBI');
});

test('deduplication keeps distinct company stories separate', () => {
  const result = deduplicateArticles([
    article({ title: 'Infosys quarterly results beat estimates', sourceId: 'one' }),
    article({ title: 'Tata Motors quarterly results show revenue growth', sourceId: 'two', url: 'https://example.com/tata-story' }),
  ]);
  assert.equal(result.length, 2);
});

test('RSS parser extracts title, article URL, date, description and media image', () => {
  const xml = `<?xml version="1.0"?><rss version="2.0"><channel><item>
    <title>SEBI issues a new circular</title>
    <link>https://www.sebi.gov.in/legal/circular.html</link>
    <guid>circular-123</guid>
    <pubDate>Tue, 22 Dec 2026 10:00:00 +0530</pubDate>
    <description><![CDATA[<p>Details &amp; updates</p>]]></description>
    <media:thumbnail url="https://www.sebi.gov.in/images/circular.jpg" />
  </item></channel></rss>`;
  const [item] = parseFeedXml(xml);
  assert.equal(item.title, 'SEBI issues a new circular');
  assert.equal(item.link, 'https://www.sebi.gov.in/legal/circular.html');
  assert.equal(item.guid, 'circular-123');
  assert.match(item.contentSnippet, /Details & updates/);
  assert.equal(item.mediaThumbnail.url, 'https://www.sebi.gov.in/images/circular.jpg');
});

test('Atom parser extracts alternate link from href attribute', () => {
  const xml = `<feed xmlns="http://www.w3.org/2005/Atom"><entry>
    <id>tag:example.com,2026:1</id><title>Market policy update</title>
    <link rel="alternate" href="https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?id=1" />
    <updated>2026-12-22T10:00:00+05:30</updated>
    <summary>Central bank information.</summary>
  </entry></feed>`;
  const [item] = parseFeedXml(xml);
  assert.equal(item.link, 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?id=1');
  assert.equal(item.title, 'Market policy update');
});


test('feed fetcher blocks off-domain redirects before following them', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return new Response(null, { status: 302, headers: { location: 'https://attacker.example/feed.xml' } });
  };
  try {
    const source = {
      id: 'test-source', name: 'Test source', url: 'https://publisher.example/feed.xml',
      allowedLinkHosts: ['publisher.example'], allowedImageHosts: ['publisher.example'],
      baseCategory: 'Markets & Indices', allowSummary: true, trustWeight: 1,
    };
    const result = await fetchSource(source);
    assert.equal(calls, 1);
    assert.equal(result.status.state, 'error');
    assert.match(result.status.error, /redirect left the approved publisher domain/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('feed fetcher accepts a valid publisher feed and returns only allowlisted article links', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(
    '<rss><channel><item><title>Company announces quarterly results</title><link>https://publisher.example/company/results</link><description>Latest filing.</description></item></channel></rss>',
    { status: 200, headers: { 'content-type': 'application/rss+xml' } },
  );
  try {
    const source = {
      id: 'test-source', name: 'Test source', url: 'https://publisher.example/feed.xml',
      allowedLinkHosts: ['publisher.example'], allowedImageHosts: ['publisher.example'],
      baseCategory: 'Markets & Indices', allowSummary: true, trustWeight: 1,
    };
    const result = await fetchSource(source);
    assert.equal(result.status.state, 'online');
    assert.equal(result.articles.length, 1);
    assert.equal(result.articles[0].url, 'https://publisher.example/company/results');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('API rate limiter blocks requests after the configured per-instance threshold', () => {
  const request = { headers: { 'x-forwarded-for': '192.0.2.55' }, socket: {} };
  const uniqueKey = `test-${Date.now()}-${Math.random()}`;
  assert.equal(rateLimit(request, uniqueKey, 1, 60_000), true);
  assert.equal(rateLimit(request, uniqueKey, 1, 60_000), false);
});
