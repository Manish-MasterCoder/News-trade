import { getNewsSnapshot, rateLimit, setApiSecurityHeaders } from './lib/news-core.js';

export default async function handler(req, res) {
  setApiSecurityHeaders(res);
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (!rateLimit(req, 'news', 45)) return res.status(429).json({ error: 'Too many requests. Please retry shortly.' });
  try {
    const force = new URL(req.url || '/', 'https://market-ledger.local').searchParams.get('refresh') === '1';
    const snapshot = await getNewsSnapshot({ force });
    return res.status(200).json(snapshot);
  } catch (error) {
    console.error('News route failed:', error?.message || 'unknown error');
    return res.status(502).json({ error: 'The news feeds could not be refreshed. Please retry shortly.' });
  }
}
