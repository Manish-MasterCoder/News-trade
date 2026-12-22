# Market Ledger India — Repair QA Report

Revision date: 22 December 2026

## Automated checks completed

- **20/20 automated tests passed** with `npm test`.
- All application and API JavaScript modules passed `node --check` with `npm run check`.
- `styles.css` parsed successfully with 204 top-level rules and zero CSS parse errors.
- HTML audit: 34 unique IDs, zero duplicate IDs, zero unresolved `for` / ARIA ID references, and zero external script or stylesheet dependencies.
- All `target="_blank"` links include `noopener noreferrer`; zero inline event-handler attributes were found.
- No dynamic `innerHTML`, `outerHTML`, `document.write`, `eval`, or `new Function` rendering sink was found in the browser application.
- Responsive CSS breakpoints were confirmed for tablet (820px), mobile (600px), and narrow mobile (380px), with reduced-motion support.
- Vercel config parses as JSON and declares an hourly `Asia/Kolkata` schedule.
- All 20 publisher-directory entries have HTTPS website URLs accepted by the frontend allowlist.

## Functional coverage in the test suite

The suite covers RSS and Atom parsing, images in media tags and embedded feed markup, XML DTD/entity rejection, allowed publisher URLs, off-domain redirect blocking, single-primary-category assignment, cross-publisher deduplication, source-directory status handling, one article-link sample per active feed connector, API rate limits, and manual-refresh throttling, and rejection of implausibly future-dated stories.

## Feed registry state

- 20 source entries in the directory.
- 11 enabled feed connectors by default: eight NSE feeds, one BSE corporate-announcements feed, one SEBI feed and one RBI feed.
- Four source organisations represented by the enabled connectors: NSE, BSE, SEBI and RBI.
- Economic Times, Mint, Business Standard and Financial Express are marked as permission/rights gated. Financial Express has no enabled feed URL in this build.
- BusinessLine, Moneycontrol, CNBC-TV18, NDTV Profit and Business Today are direct-link destinations; no public feed endpoint has been verified and enabled for them here.

## Not verified in this environment

- The live RSS/Atom endpoints and article pages were not contacted by the local test runner. External DNS/network access is unavailable in this build environment. The in-site Source Monitor performs the live connection checks after deployment.
- A full browser-driven visual test at desktop/mobile sizes and a Vercel deployment/build were not completed here. The static DOM, CSS, breakpoint, link and JavaScript syntax checks passed; final rendered UI and the schedule must still be checked in a deployed preview.
- `npm audit` was not run because the environment could not retrieve npm registry metadata. Review dependency advisories and generate/commit a lockfile during the first connected install.

## Security notes

The implementation uses publisher host allowlists, HTTPS-only URLs, same-publisher redirect validation, XML DTD/entity rejection, response-size limits, fetch timeouts, bounded feed item counts, DOM text-node rendering, a restrictive CSP, HSTS, anti-framing and API rate limits. API rate limits are per serverless instance, so they are not a replacement for Vercel Firewall/rate-limit rules. No website can be guaranteed completely hack-proof.
