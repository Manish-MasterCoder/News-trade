# Market Ledger India

A responsive, newspaper-style Indian market-news index. The frontend is plain HTML, CSS and browser JavaScript. The feed normalizer, API routes, and hourly refresh worker run as Vercel Node.js functions.

## What is included

- Large editorial typography, warm paper palette, optional dark theme, desktop/tablet/mobile layouts.
- News sections for markets, companies, the economy, banking, IPOs, funds, commodities, global markets, and regulation.
- Headline search, newest/top sorting, a local reading list, featured story, latest rail, and image previews when the feed supplies an approved image. A designed placeholder is used when no image is supplied.
- One primary category per article. Similar cross-publisher headlines are grouped under one story with separate original-source links.
- Feed health diagnostics plus a sample check of up to eight recent article URLs. The checker distinguishes reachable, restricted, not-found, redirect-blocked and unverified states.
- HTTPS-only publisher allowlists, controlled same-publisher redirects, feed response size limits, request timeouts, input cleaning, no third-party scripts, a restrictive Content Security Policy and standard security headers.
- A Vercel Schedules hourly job configured for Asia/Kolkata.

## Publisher and content permissions

The default active feed connectors are official market/regulatory sources:

- NSE announcements: https://nsearchives.nseindia.com/content/RSS/Online_announcements.xml
- SEBI: https://www.sebi.gov.in/sebirss.xml
- RBI press releases: https://www.rbi.org.in/pressreleases_rss.xml

Newspaper connectors are included but **disabled by default**:

- Economic Times Markets (`economic-times`)
- Mint Markets (`mint`)
- Business Standard Markets (`business-standard`)

Only enable a newspaper connector after obtaining written permission for public aggregation/syndication from that publisher. Add its ID to `LICENSED_PUBLISHERS` after permission is granted. Do not use a publisher's personal RSS reader permission as permission to operate a public news aggregator. This app links to the original publisher and does not scrape full article pages. It only uses feed-provided headlines, short descriptions and image URLs from sources whose connector is enabled and permitted.

## Local setup

Requires Node.js 20 or newer and a Vercel account for the serverless routes.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open the local URL printed by Vercel CLI. To run the offline test suite and JavaScript syntax checks:

```bash
npm test
npm run check
```

## Vercel deployment

1. Put this folder in a Git repository and import it into Vercel.
2. Use Node.js 20 or newer.
3. Add the environment variables below in Project Settings → Environment Variables.
4. Deploy. Confirm that Vercel Schedules is enabled for the project/team and that the schedule trigger is registered successfully.
5. Verify `/api/news`, `/api/health`, and the Source Monitor panel after deployment.

`vercel.json` schedules `api/refresh` hourly at minute zero in `Asia/Kolkata`. Vercel Hobby Schedules may execute within a 15-minute jitter window, so this is hourly scheduling, not an exact-to-the-minute guarantee. The homepage also checks for new headlines when opened and polls the API every ten minutes while a tab is active.

### Environment variables

Copy `.env.example` and add real credentials in Vercel settings. Never commit `.env.local`.

- `UPSTASH_REDIS_REST_URL`: recommended for a shared snapshot across serverless functions.
- `UPSTASH_REDIS_REST_TOKEN`: matching Upstash REST token. With both configured, the hourly worker stores the news snapshot and the website reads the same snapshot. Without Redis, the site fetches feeds when the API is called and only has a best-effort warm-instance cache; the scheduled worker cannot share that cache across isolated functions.
- `LICENSED_PUBLISHERS`: optional comma-separated IDs from the permission-gated newspaper list. Set only after written publisher approval, e.g. `economic-times,mint`.

## API routes

- `GET /api/news`: current normalized snapshot. `?refresh=1` asks the function to refresh feeds now.
- `GET /api/health`: runs feed checks and tests a sample of recent article links.
- `POST /api/refresh`: private Vercel Schedule trigger. Do not call from the browser.

The source-health test deliberately checks up to eight current article URLs, not every article in a publisher archive. Publishers may block automated HEAD/Range requests, use bot protection, or temporarily throttle requests. A `restricted` or `unverified` result is not proof that the article is broken; open the original link in a normal browser to confirm.

## Operational limits

- This is a headline discovery service, not a real-time quote terminal, exchange data feed, or investment-advice service.
- Feed availability, publication timing and image availability are controlled by the source publishers.
- No system can guarantee that a third-party publisher's website will always respond. The app reports connection health and fails safely.
- The built-in per-instance API rate limit is a best-effort guard, not a distributed WAF. For a public production deployment, enable Vercel Firewall/WAF rules and keep Upstash credentials private.
- Browser reading-list data is stored locally on the user's device. It is not synced between devices.

## License and branding

The code is a custom editorial design and is not affiliated with The Wall Street Journal or any Indian publisher. It takes broad inspiration from traditional financial newspapers without copying their logos, trade dress, articles or photographs.
