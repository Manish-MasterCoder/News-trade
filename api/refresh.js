import { handleSchedule } from '@vercel/schedules';
import { readSnapshot, refreshFeeds } from './lib/news-core.js';

export const POST = handleSchedule(async (metadata) => {
  const previousSnapshot = await readSnapshot();
  const snapshot = await refreshFeeds({ previousSnapshot });
  console.log(JSON.stringify({
    event: 'market-ledger-refresh',
    schedule: metadata.name,
    scheduledAt: metadata.scheduledAt,
    updatedAt: snapshot.updatedAt,
    articleCount: snapshot.articles.length,
    onlineSources: snapshot.sourceChecks.filter((source) => source.state === 'online').length,
  }));
});
