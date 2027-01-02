# SeriesTracker PWA — Olive Archive Beta

Standalone, offline-first React + TypeScript + Dexie app next to the unchanged legacy Android application. The isolated foundation branch remains available. This Beta uses the approved Olive Archive Home, Library and Details designs in both light and dark themes. The rest of the app uses the same palette, typography and component system. It is **not a production release**.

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

## Implemented screens and tracker features

- Home and Library, including all status filters, Add, search, list/grid, selection mode and real local tracking for manually configured series.
- Movie Details, series Details, exact 0–10 rating editing, and dated watch history. Undo only the latest event per title; database revalidates this in a transaction.
- Add Movie / Series: variable per-season episode counts and confirmed released counts. Unknown release dates are never generated. No future episode is marked watched; the displayed next-episode identity is validated on save.
- Both themes use Olive Archive colors, editorial serif headings, readable sans-serif supporting text, compact controls, and reduced-motion support. Home uses a selectable, swipeable poster stack; Library defaults to the portrait grid; Details uses overlapping artwork and linear progress. Real cover art from valid embedded source images is retained; missing art uses a deliberate placeholder, not fictional posters.
- Artwork-led Home and Library, compact cards and detail layouts, calendar month navigation with confirmed dates and ICS export, daily viewing chart, genre shares and monthly statistics based on actual dated records. Runtime is estimated only when explicitly supplied; unknown values remain blank.
- Edit titles, add seasons or increase episode counts without deleting IDs/history, set episode release dates and confirmed released state, add local artwork, optional runtime/tags and manage collection membership. Confirm imported earlier watched episodes explicitly; they appear in progress but never as invented dated watch events.
- More supports creation/renaming of collections (including unresolved imported names), full snapshot export and empty-library-only restore with referential validation. The approved pink logo remains unchanged; Olive Archive replaces the Midnight Aurora theme. See [design direction](DESIGN_DIRECTION.md).

## Online-search integration

`functions/api/metadata/search.js` is a same-origin Cloudflare Pages Function. It accepts a bounded explicit movie/series query, calls the appropriate fixed TMDB search path using a Bearer token, returns only bounded title results, and does not expose the secret or raw upstream errors. It never reads IndexedDB, ratings, notes or private library contents. Search is optional and manual entry works offline.

**Before enabling online search:** obtain a TMDB API Read Access Token from the owner's TMDB account; store it as encrypted `TMDB_API_READ_TOKEN` in the separate Cloudflare Pages preview environment. Leave `TMDB_METADATA_ENABLED` unset until the attribution and access/rate-limit gates are satisfied; then explicitly set it to `1`. Do not use a VITE_ variable, source file, commit, or chat message for the token. Add Cloudflare Access or verified equivalent protection and edge request rate limits for `/api/metadata/*` before configuring the token. Add the official approved TMDB logo and required credit in About/Credits before live use. Review applicable terms. Search results can return a validated poster path. On explicit result selection a bounded same-origin artwork endpoint retrieves the w500 poster from TMDB's official image host, validates MIME and size, and stores the selected image locally for offline use. No automatic title search or network upload of private library contents occurs. Both online endpoints require the enable flag and encrypted token. Live credentials, official logo/credits, provider acceptance, season metadata retrieval and edge abuse controls are still required; do not enable online search until those gates are met. Manual entry and artwork uploads work offline.

References: https://developers.cloudflare.com/pages/functions/bindings/#secrets ; https://developer.themoviedb.org/docs/authentication-application ; https://developer.themoviedb.org/docs/faq .

## Migration and data safety

Keep the original APK and a separate copy of the legacy JSON. From More → Backup & recovery, preview a legacy JSON version 1–6, then confirm. Migration uses a single transaction and archives the exact original text including unknown fields. The separate `SeriesTrackerPWA` DB never opens the existing native store. Identical reimport remains a no-op; a different file cannot overwrite a nonempty library. All missing collection names, weekly reminders and artwork remain unknown, not invented. The 51-title, seven-platform actual supplied backup was previously rehearsed privately. Only synthetic test data is committed.

Legacy series summary counts remain intact and separate from real watch events. Owners may explicitly confirm season structure, released counts and previously watched counts; earlier progress is recorded without dates. The next episode skips confirmed prior watched episodes. A legacy series has no fabricated Next Episode action until configured. Full snapshot restore supports an empty library only; destructive replacement and merge, cross-device synchronization, rewatch tracking, native reminders and richer metadata remain later tasks. Export original backup and PWA snapshot independently. Never clear site data as an update procedure.

## Branding

The approved hot-pink filmstrip mark is used in the app header, favicon and install manifest. Standard PNG icons retain their transparent background; the maskable and Apple touch icon use the existing dark icon background (retained for compatibility) with protective padding for launcher masks. The old icon URLs remain valid as compatibility aliases. The manifest ID, start URL, scope and IndexedDB are unchanged. App-store or launcher icon refresh timing is controlled by the browser/OS. Do not uninstall the PWA or clear storage just to refresh the icon.

## Offline and releases

The generated service worker precaches content-hashed assets and installs atomically; healthy updates wait for explicit action or all clients closing. On Cloudflare Pages the cached navigation shell is fetched from the canonical root (not the redirected /index.html). A new, fully verified worker automatically activates only when it detects a redirected legacy shell that can prevent the update UI from loading. This repairs the app cache without touching IndexedDB. Activation only removes old SeriesTracker app caches, never IndexedDB. No automatic sync, native widgets, background notifications, or streaming playback. The service worker does not cache API responses.

## Acceptance

The foundation's original Chromium/Firefox/WebKit matrix completed at [run 52515393915](https://github.com/Robel43/my-series-tracker/actions/runs/52515393915). This Beta adds tracker, metadata and phone-sized browser flow checks, including poster selection, theme persistence and library view selection. Browser screenshots use synthetic titles and no personal data. Local unit tests and build must pass; remote browser matrix is the gate when browser binaries are unavailable locally. The isolated acceptance branch runs the same checks before advancing the Beta preview branch. Do not deploy to production until tests and remaining product requirements are complete.

### Series metadata autofill (TVmaze; no API key)

Choose **Series → Search online** (or **Edit → Find artwork & series details** on an existing title). Search for the series, select the correct title/year, review the fetched details, choose **Use details**, and save. Existing titles keep personal rating, notes, platform, status, existing episode identities, viewing events, manual dates and custom poster. For imports without episode records, confirm earlier watched counts before saving; those are undated, never invented as viewing events. A refresh may add seasons/episodes and update provider-derived dates, but won't remove existing records or overwrite watched/manual dates. Unknown counts and dates remain unknown. The season totals can include announced episode orders; only individually listed dated episodes have automatically filled dates. Specials without regular numbering are excluded; unusual/non-contiguous season numbering and very large series may need manual completion.

Series search uses a bounded same-origin Cloudflare Pages Function for the public **TVmaze** API (direct CORS fallback for local development), with explicit queries and no keys, and bounded image retrieval from its CDN via the same-origin TVmaze artwork function (direct CDN fallback). Poster and available backdrop are compressed and stored in IndexedDB. Nothing from private library records other than your explicit search query is sent to the provider. Source links are in the lookup, series Info, and More. Adapted TVmaze metadata is available under **CC BY-SA 4.0**: https://www.tvmaze.com/api and https://creativecommons.org/licenses/by-sa/4.0/. Free API is rate limited; no background/bulk searches. Cloudflare should rate-limit public metadata and image proxy access before any wider release. If online lookup or artwork is unavailable, manual editing remains possible. The separate TMDB movie search still requires its gated server setup as described above.

The acceptance suite mocks TVmaze responses and artwork (no external dependency or personal data); confirm actual provider reachability and image retrieval on the deployed Beta using a real series match. 
