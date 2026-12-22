# Market Ledger India v2.4.0 — QA and security report

Revision date: 22 December 2026

## Automated verification

- **31/31 automated tests passed** with `npm test` (0 failures, 0 skipped).
- `npm run check` passed JavaScript syntax checks for the browser application, every Vercel API module, shared category data and all test modules.
- CSS was parsed with `tinycss2`: **204 top-level rules, 0 parser errors**.
- HTML was parsed with BeautifulSoup: **34 IDs, 34 unique**, zero duplicate IDs and zero unresolved local/ARIA/label references.
- All static external links include `noopener` and `noreferrer`; there are no inline event-handler attributes.
- Static shell has no remote JavaScript or stylesheet dependencies and contains no embedded images without alt text.
- Application source scan found no `innerHTML`, `outerHTML`, `document.write`, `eval` or `new Function` usage. Dynamic article and publisher text is inserted with DOM text nodes.
- Responsive breakpoints are present at 1600px, 1120px, 820px, 600px and 380px; reduced-motion support is retained.
- Initial category markup exposes Top Stories only. The mobile Sections toggle is hidden until at least one populated category is available. The UI now provides a distinct empty-feed message and hides the irrelevant clear-filters action when there are no articles.
- CSP image-source policy was cross-checked against every active feed connector CDN allowlist; every approved image host is covered, with no wildcard script sources or `unsafe-inline`.
- Vercel config parses as JSON and declares an hourly `Asia/Kolkata` schedule targeting the private `api/refresh` schedule function.

## Defects found and repaired in this audit

1. Feed HTTP errors discarded their HTTP status and collapsed 403/404 responses into generic errors. The monitor now preserves the status and classifies 401/403/407/429 as `restricted`, 404/410 as `not-found`, and other failures as `error`.
2. A feed that became restricted or returned 404 could cause previously loaded headlines to be dropped. The refresh pipeline now retains eligible previous articles from any non-online feed for up to 48 hours.
3. The health checker could leave an unconsumed body on a sampled article GET fallback. It now cancels the response body after capturing the status.
4. A successful feed refresh with zero stories incorrectly showed the filter-empty message. It now shows a distinct no-headlines state, and the mobile section toggle is hidden when there are no populated categories.

## Functional coverage

The automated tests cover:

- RSS and Atom parsing, article link normalisation and media/image extraction.
- XML DTD/entity rejection, HTTPS-only URL validation and lookalike-domain rejection.
- Off-publisher redirect blocking, response status classification and HTTP code reporting.
- Single-primary-category classification and cross-publisher story deduplication.
- Preservation of previously cached headlines during restricted publisher responses.
- Category population rules, empty-section navigation state and no-headline fallback.
- Publisher registry uniqueness, HTTPS URLs and matching article-host allowlists.
- API method restrictions, request throttling and manual-refresh limits.
- Static HTML IDs, ARIA/local references, external-link security, responsive/accessibility markers and Vercel schedule configuration.

## Publisher registry

- **20 directory entries** covering exchanges, regulators, central banking and major Indian business/financial publishers.
- **11 enabled feed connectors by default:** eight NSE feeds, one BSE corporate-announcements feed, one SEBI feed and one RBI feed.
- Economic Times, Mint and Business Standard feeds are configured but disabled until written public aggregation/syndication permission is obtained.
- Financial Express remains direct-link only until a licensed feed URL and express content permission are obtained.
- Moneycontrol remains direct-link only because its terms restrict automated extraction and redistribution without prior written permission.
- BusinessLine, CNBC-TV18, NDTV Profit and Business Today remain direct-link sources because a permitted, verifiable public feed has not been enabled in this build.

An openly reachable RSS URL is not treated as a public redistribution licence. The application links to original articles and does not scrape full article pages or republish full article text.

## Not verified in this environment

- Live RSS endpoint and article-page connectivity were **not verified**. Outbound DNS/network resolution was unavailable to the local test runner. Run the Source Monitor after deploying to Vercel to check actual feed responses.
- A full browser-driven desktop/mobile visual run was not completed: local browser navigation was blocked by the execution environment. Static HTML, DOM references, CSS parsing, responsive breakpoints and application/API tests passed, but this does not replace a real browser/device review.
- Vercel deployment and the live scheduled invocation were not executed. The schedule configuration was parsed and compared with current Vercel Schedules documentation. Confirm the schedule appears in the project dashboard after deployment.
- `npm audit` and a deterministic lockfile could not be generated because the package registry was unavailable in offline mode. The runtime dependency is pinned to `@vercel/schedules` `0.0.4`. Run `npm install` in a network-enabled environment, inspect advisories and commit the generated `package-lock.json` before production deployment.

## Security notes

The app uses fixed feed URLs, HTTPS host allowlists, same-publisher redirect validation, XML DTD/entity rejection, bounded response size and feed item count, request timeouts, DOM text rendering, publisher image allowlists, restrictive CSP, HSTS, anti-framing and API throttling. The application has no accounts, passwords, payment processing or user-supplied URL fetching.

The API's in-memory rate limiter is per serverless instance, not a distributed WAF. Enable Vercel Firewall/rate limiting on public API paths and keep Upstash credentials in Vercel environment variables. No application can honestly be guaranteed completely hack-proof.
