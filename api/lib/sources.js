const licensed = new Set(
  (process.env.LICENSED_PUBLISHERS || '')
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean),
);

/**
 * Publisher feeds in `permissionRequired` are intentionally disabled unless
 * the site operator has obtained written permission for public aggregation.
 * Set LICENSED_PUBLISHERS only after the relevant publisher has approved it.
 */
export const SOURCE_CATALOG = [
  {
    id: 'nse-announcements',
    name: 'National Stock Exchange of India',
    shortName: 'NSE',
    kind: 'Exchange',
    url: 'https://nsearchives.nseindia.com/content/RSS/Online_announcements.xml',
    website: 'https://www.nseindia.com/static/rss-feed',
    allowedLinkHosts: ['nseindia.com', 'nsearchives.nseindia.com'],
    allowedImageHosts: ['nseindia.com', 'nsearchives.nseindia.com'],
    baseCategory: 'Stocks & Companies',
    permissionRequired: false,
    trustWeight: 1.2,
    allowSummary: true,
  },
  {
    id: 'sebi',
    name: 'Securities and Exchange Board of India',
    shortName: 'SEBI',
    kind: 'Regulator',
    url: 'https://www.sebi.gov.in/sebirss.xml',
    website: 'https://www.sebi.gov.in/rss.html',
    allowedLinkHosts: ['sebi.gov.in', 'www.sebi.gov.in'],
    allowedImageHosts: ['sebi.gov.in', 'www.sebi.gov.in'],
    baseCategory: 'Regulation & Filings',
    permissionRequired: false,
    trustWeight: 1.25,
    allowSummary: true,
  },
  {
    id: 'rbi-press',
    name: 'Reserve Bank of India',
    shortName: 'RBI',
    kind: 'Central bank',
    url: 'https://www.rbi.org.in/pressreleases_rss.xml',
    website: 'https://www.rbi.org.in/Scripts/rss.aspx',
    allowedLinkHosts: ['rbi.org.in', 'www.rbi.org.in', 'rbidocs.rbi.org.in'],
    allowedImageHosts: ['rbi.org.in', 'www.rbi.org.in', 'rbidocs.rbi.org.in'],
    baseCategory: 'Banking & Finance',
    permissionRequired: false,
    trustWeight: 1.2,
    allowSummary: true,
  },
  {
    id: 'economic-times',
    name: 'The Economic Times · Markets',
    shortName: 'Economic Times',
    kind: 'Financial newspaper',
    url: 'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms',
    website: 'https://economictimes.indiatimes.com/markets',
    allowedLinkHosts: ['economictimes.indiatimes.com'],
    allowedImageHosts: ['etimg.com', 'economictimes.indiatimes.com'],
    baseCategory: 'Markets & Indices',
    permissionRequired: true,
    permissionKey: 'economic-times',
    trustWeight: 1.0,
    allowSummary: true,
  },
  {
    id: 'mint',
    name: 'Mint · Markets',
    shortName: 'Mint',
    kind: 'Financial newspaper',
    url: 'https://www.livemint.com/rss/markets',
    website: 'https://www.livemint.com/market',
    allowedLinkHosts: ['livemint.com'],
    allowedImageHosts: ['livemint.com'],
    baseCategory: 'Markets & Indices',
    permissionRequired: true,
    permissionKey: 'mint',
    trustWeight: 1.0,
    allowSummary: true,
  },
  {
    id: 'business-standard',
    name: 'Business Standard · Markets',
    shortName: 'Business Standard',
    kind: 'Financial newspaper',
    url: 'https://www.business-standard.com/rss/markets-106.rss',
    website: 'https://www.business-standard.com/markets',
    allowedLinkHosts: ['business-standard.com'],
    allowedImageHosts: ['business-standard.com', 'bsmedia.business-standard.com'],
    baseCategory: 'Markets & Indices',
    permissionRequired: true,
    permissionKey: 'business-standard',
    trustWeight: 1.0,
    allowSummary: true,
  }
];

export function getSources() {
  return SOURCE_CATALOG.map((source) => {
    const permissionGranted = !source.permissionRequired || licensed.has(source.permissionKey);
    return { ...source, enabled: permissionGranted, permissionGranted };
  });
}

export function getActiveSources() {
  return getSources().filter((source) => source.enabled);
}

export function getSourceSummary() {
  return getSources().map((source) => ({
    id: source.id,
    name: source.name,
    shortName: source.shortName,
    kind: source.kind,
    website: source.website,
    enabled: source.enabled,
    permissionRequired: source.permissionRequired,
    permissionGranted: source.permissionGranted,
  }));
}
