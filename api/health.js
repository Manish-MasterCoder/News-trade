import { rateLimit, runHealthCheck, setApiSecurityHeaders } from './lib/news-core.js';

export default async function handler(req, res) {
  setApiSecurityHeaders(res);
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (!rateLimit(req, 'health', 5, 60_000)) return res.status(429).json({ error: 'Health checks are rate-limited. Please retry in a minute.' });
  try {
    const report = await runHealthCheck();
    return res.status(200).json(report);
  } catch (error) {
    console.error('Health route failed:', error?.message || 'unknown error');
    return res.status(502).json({ error: 'The source-health test could not complete.' });
  }
}
