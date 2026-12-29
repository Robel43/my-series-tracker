# SeriesTracker PWA — Midnight Aurora development preview

Standalone, offline-first React + TypeScript + Dexie app next to the unchanged legacy Android application. The isolated foundation branch remains available. This preview implements the first approved Midnight Aurora UI slice and the five acceptance corrections. It is **not a production release**.

## Run locally

Use Node 24 and npm, from the `pwa/` directory.

```sh
cd pwa
npm ci
npm test
npm run build
npm run preview
# Browser acceptance, using synthetic data only
npx playwright install --with-deps chromium firefox webkit
npm run test:browser
```

The static output is `pwa/dist/`. For a future **separate** Pages Beta, root `pwa`, build `npm run build`, output `dist`. Do not deploy this branch to the existing production origin. HTTPS or localhost is required for service workers and Web Crypto.

## Initial working screens and five fixes

- Home and Library, including all status filters, Add, search, list/grid, selection mode and real local tracking for manually configured series.
- Movie Details, series Details, exact 0–10 rating editing, and dated watch history. Undo only the latest event per title; database revalidates this in a transaction.
- Add Movie / Series: variable per-season episode counts and confirmed released counts. Unknown release dates are never generated. No future episode is marked watched; the displayed next-episode identity is validated on save.
- Both themes use Midnight Aurora colors, high-contrast text, 16–17px primary titles and 14px secondary episode/grid text, 44px minimum button targets, and reduced-motion support. Real cover art from valid embedded source images is retained; missing art uses a deliberate placeholder, not fictional posters.
- Calendar and Insights currently provide minimal truthful summaries; the full approved calendar, chart and metadata experience is not yet implemented. More contains the tested backup/migration utility. See [design direction](DESIGN_DIRECTION.md).

## Online-search integration

`functions/api/metadata/search.js` is a same-origin Cloudflare Pages Function. It accepts a bounded explicit movie/series query, calls the appropriate fixed TMDB search path using a Bearer token, returns only bounded title results, and does not expose the secret or raw upstream errors. It never reads IndexedDB, ratings, notes or private library contents. Search is optional and manual entry works offline.

**Before enabling online search:** obtain a TMDB API Read Access Token from the owner's TMDB account; store it as encrypted `TMDB_API_READ_TOKEN` in the separate Cloudflare Pages preview environment. Do not use a VITE_ variable, source file, commit, or chat message for the token. Add Cloudflare Access or verified equivalent protection and edge request rate limits for `/api/metadata/*` before configuring the token. Add the official approved TMDB logo and required credit in About/Credits before live use. Review applicable terms. Current source provides the notice and a mocked function test only; live credentials, live provider tests, poster fetching, season metadata retrieval and abuse controls are not yet configured. Search results currently populate title/metadata ID only and still require confirmed counts for manual series.

References: https://developers.cloudflare.com/pages/functions/bindings/#secrets ; https://developer.themoviedb.org/docs/authentication-application ; https://developer.themoviedb.org/docs/faq .

## Migration and data safety

Keep the original APK and a separate copy of the legacy JSON. From More → Backup & recovery, preview a legacy JSON version 1–6, then confirm. Migration uses a single transaction and archives the exact original text including unknown fields. The separate `SeriesTrackerPWA` DB never opens the existing native store. Identical reimport remains a no-op; a different file cannot overwrite a nonempty library. All missing collection names, weekly reminders and artwork remain unknown, not invented. The 51-title, seven-platform actual supplied backup was previously rehearsed privately. Only synthetic test data is committed.

Legacy series summary counts remain intact and separate from real watch events; configuring individual episodes and reconciling imported counters is still to be implemented. A legacy series has no fabricated Next Episode action. Full-snapshot restore/merge, editing collections, richer metadata and production-grade backup recovery are later tasks. Export original backup and PWA snapshot independently. Never clear site data as an update procedure.

## Branding

The approved hot-pink filmstrip mark is used in the app header, favicon and install manifest. Standard PNG icons retain their transparent background; the maskable and Apple touch icon use the existing Midnight Aurora dark background with protective padding for launcher masks. The old icon URLs remain valid as compatibility aliases. The manifest ID, start URL, scope and IndexedDB are unchanged. App-store or launcher icon refresh timing is controlled by the browser/OS. Do not uninstall the PWA or clear storage just to refresh the icon.

## Offline and releases

The generated service worker precaches content-hashed assets and installs atomically; healthy updates wait for explicit action or all clients closing. On Cloudflare Pages the cached navigation shell is fetched from the canonical root (not the redirected /index.html). A new, fully verified worker automatically activates only when it detects a redirected legacy shell that can prevent the update UI from loading. This repairs the app cache without touching IndexedDB. Activation only removes old SeriesTracker app caches, never IndexedDB. No automatic sync, native widgets, background notifications, or streaming playback. The service worker does not cache API responses.

## Acceptance

The foundation's original Chromium/Firefox/WebKit matrix completed at [run 52515393915](https://github.com/Robel43/my-series-tracker/actions/runs/52515393915). This preview adds tracker and mocked TMDB tests plus phone-sized browser flow checks. Browser screenshots use synthetic titles and no personal data. Local unit tests and build must pass; remote browser matrix is the gate when browser binaries are unavailable locally. Do not deploy until tests and remaining product requirements are complete.
