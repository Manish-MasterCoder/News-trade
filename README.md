# Market Ledger India · v2.4.0

A responsive, editorial-style Indian market-news index. The project keeps its lightweight HTML, CSS and browser JavaScript frontend, with Vercel Node.js functions for feed parsing, normalisation, deduplication, health checks and scheduled refreshes.

## Features

- Responsive newspaper-style design for desktop, tablet and mobile, with light/dark themes, large type and keyboard-accessible controls.
- Category tabs are populated from available stories only. Sections without stories are hidden instead of displayed as empty tabs; the mobile Sections control is also hidden until at least one category has stories.
- Each story has one primary category. Similar coverage from other publishers is grouped as additional links under the story instead of being duplicated into several desks.
- Headline search, newest/top sorting, local saved-reading list, featured story, latest rail and publisher image previews when an approved feed supplies a safe image.
- RSS and Atom parsing, including common media tags, Atom image enclosures and images embedded in feed summaries. Missing or blocked images use a designed placeholder.
- Feed availability checks and a representative article-link check for every enabled feed connector that has a current article URL. The tester distinguishes reachable, restricted, not-found, redirect-blocked and unverified outcomes, and retains the publisher HTTP status in diagnostics.
- HTTPS publisher allowlists, controlled same-publisher redirects, XML DTD/entity rejection, a 2 MB response cap, timeouts, bounded item count, manual-refresh throttling and per-instance rate limiting. Previously loaded headlines remain visible for up to 48 hours when a feed is unavailable or permission-blocked.
- Restrictive Content Security Policy, HSTS, anti-framing, MIME-sniffing protection, Referrer-Policy and Permissions-Policy. No third-party scripts, tracking pixels, accounts, password handling or payment flows.
- Vercel Schedules worker configured hourly in `Asia/Kolkata`.

## News and publisher sources

### Enabled feed connectors

The default registry includes official exchange/regulator/central-bank feeds. A feed being listed is not a guarantee of continued availability; the live state is shown in the Source Monitor.

- NSE announcements: `https://nsearchives.nseindia.com/content/RSS/Online_announcements.xml`
- NSE financial results: `https://nsearchives.nseindia.com/content/RSS/Financial_Results.xml`
- NSE board meetings: `https://nsearchives.nseindia.com/content/RSS/Board_Meetings.xml`
- NSE corporate actions: `https://nsearchives.nseindia.com/content/RSS/Corporate_action.xml`
- NSE shareholding patterns: `https://nsearchives.nseindia.com/content/RSS/Shareholding_Pattern.xml`
- NSE annual reports: `https://nsearchives.nseindia.com/content/RSS/Annual_Reports.xml`
- NSE daily buybacks: `https://nsearchives.nseindia.com/content/RSS/Daily_Buyback.xml`
- NSE circulars: `https://nsearchives.nseindia.com/content/RSS/Circulars.xml`
- BSE corporate announcements: `https://www.bseindia.com/data/xml/announcements.xml`
- SEBI press releases, circulars and orders: `https://www.sebi.gov.in/sebirss.xml`
- RBI press releases: `https://www.rbi.org.in/pressreleases_rss.xml`

NSE's official RSS directory describes its exchange update feeds. SEBI and RBI also publish official RSS documentation. BSE's announcement XML address is discoverable in independent feed directories; confirm the deployed monitor reports it online before treating it as operational.

### Major financial newspapers and publishers

The Publisher Directory includes direct links for The Economic Times, Mint, Business Standard, Financial Express, Moneycontrol, The Hindu BusinessLine, CNBC-TV18, NDTV Profit and Business Today.

Automatic connectors for The Economic Times, Mint and Business Standard are **disabled by default**. Enable them only after receiving the publisher's written approval for public aggregation/syndication. Mint and The Economic Times explicitly limit free RSS access to personal/non-commercial use; Financial Express states that reuse requires syndication/licence fees and express permission. Moneycontrol's terms restrict automated extraction and redistribution. Financial Express remains link-only until a licensed feed URL and permission are available. BusinessLine, CNBC-TV18, NDTV Profit and Business Today remain direct-link sources because a permitted RSS endpoint has not been verified here.

Do not treat a publicly readable RSS URL as a public republication licence. Do not scrape article pages or republish full article text, photos or paywalled material. The app uses feed metadata only where a connector is enabled and permitted, and opens the publisher's original article page.

To enable an approved connector, obtain written permission and set `LICENSED_PUBLISHERS` in Vercel to the approved IDs, such as `economic-times,mint`. The feed URL and per-publisher host allowlists are in `api/lib/sources.js`. Only enable rights that the publisher has explicitly granted.

## Local setup

Requirements: Node.js 20 or newer and the Vercel CLI.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Use the local URL printed by Vercel CLI. Opening `index.html` directly from disk renders the shell, but cannot run `/api` functions or retrieve feeds. To run checks:

```bash
npm test
npm run check
```

## Deploy to Vercel Hobby

1. Put this folder at the root of a Git repository and import it into Vercel.
2. Use Node.js 20 or newer.
3. Add environment variables in Vercel Project Settings. Never commit `.env.local` or credentials.
4. Deploy and confirm the schedule appears in the Vercel deployment's Schedules view.
5. Verify `/api/news`, `/api/health` and the Source Monitor in the deployed browser.
6. Enable Vercel Firewall/rate-limit rules for public `/api/*` routes. Use Deployment Protection for private use.

`vercel.json` schedules `/api/refresh` hourly at minute zero in `Asia/Kolkata`. Vercel Hobby Schedules use a 15-minute jitter window, so the schedule is hourly, not exact-to-the-minute. The open website polls the API every ten minutes and refreshes after returning from inactivity.

### Environment variables

- `UPSTASH_REDIS_REST_URL`: Upstash Redis REST endpoint, recommended for a shared snapshot across Vercel serverless instances.
- `UPSTASH_REDIS_REST_TOKEN`: matching Upstash REST token. Configure both to make the hourly worker's snapshot visible to independent `/api/news` instances. Without both values, the site remains usable and fetches feeds on demand, but the scheduled worker's warm-instance memory is not shared with independent serverless instances.
- `LICENSED_PUBLISHERS`: comma-separated approved publisher IDs (`economic-times,mint,business-standard`). Leave empty unless you have written public aggregation/syndication approval.

## API routes

- `GET /api/news`: returns the latest normalised snapshot. `?refresh=1` forces a feed refresh and is rate-limited.
- `GET /api/health`: returns feed checks and sampled article-link checks. `?refresh=1` first requests a fresh snapshot.
- `POST /api/refresh`: private Vercel Schedules entrypoint. Do not call it from browser code.

The health test checks a recent article URL from every enabled feed connector when a current story exists, then checks additional links up to its bounded sample limit. It does not crawl every article in a publisher archive or imply that each NSE feed is a separate publisher. Some sites block `HEAD` requests, use bot checks or throttle automated clients. A `restricted` or `unverified` result is not proof that an article is broken; open the original publisher link in a normal browser to confirm. Feed HTTP 401/403/407/429 responses are classified as restricted, 404/410 as not-found, and other errors remain generic feed errors.

## Operational and security limits

- This is a headline discovery/reading service, not a live quote terminal, order system, trading platform or investment-advice service.
- Feed availability, publication timing, feed structure and image availability remain controlled by publishers and exchanges. No code can guarantee that third-party sites will always respond.
- The dependency-free parser supports standard RSS/Atom patterns. If a publisher changes its XML, the monitor will show a feed issue until the connector is updated.
- The built-in API rate limit is per serverless instance. It is defence-in-depth, not a distributed WAF. Enable Vercel Firewall/rate limiting for public deployment.
- No site can be guaranteed completely "hack-proof". Keep dependencies current, keep credentials in Vercel environment variables, review logs, use deployment protection when appropriate and enable a managed WAF.
- The browser reading list is stored locally on the device and is not synced between devices.

## QA

```bash
npm test
npm run check
```

See `QA_REPORT.md` for the automated tests and static checks run during this revision. The current package passes 30 automated tests and syntax checks. Live publisher connectivity, deployed browser rendering and scheduled execution must still be verified after deployment because the build environment could not resolve external publisher domains or run a browser against the local preview.

## Branding

Market Ledger is an independent publication index. Its visual system is inspired by traditional financial newspapers, not a reproduction of The Wall Street Journal's logo or proprietary trade dress. It is not affiliated with NSE, BSE, SEBI, RBI or any listed publisher.

## Official references checked for this release

- NSE official RSS directory: https://www.nseindia.in/static/rss-feed
- SEBI official RSS page: https://www.sebi.gov.in/rss.html
- RBI official RSS page: https://www.rbi.org.in/Scripts/rss.aspx
- The Economic Times RSS terms and directory: https://economictimes.indiatimes.com/rss.cms
- Mint RSS terms and directory: https://www.livemint.com/static/rss
- Business Standard RSS directory: https://www.business-standard.com/rss-feeds/listing
- Financial Express RSS and syndication terms: https://www.financialexpress.com/syndication/
- Moneycontrol terms of use: https://www.moneycontrol.com/cdata/termsofuse.php
- Vercel Schedules configuration: https://domains.vercel.com/docs/schedules/configuration
- Vercel Schedules handler behaviour: https://domains.vercel.com/docs/schedules/handle-runs
