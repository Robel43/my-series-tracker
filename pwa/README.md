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

## Automatic online metadata

Add a title with its movie/series type, title, watch status, and (for series) last-watched season and episode. Save immediately, even offline. All other fields are optional; manual counts, personal notes, ratings, collections and custom artwork remain available under Optional details. On Details, change status or tap the last-watched position to adjust it directly. Episode zero means the start of a season. Corrections never fabricate dated watch history.

When the app is open and online, it automatically enriches new and existing titles. Series use TVmaze, without a token; movies use TMDB when the existing server gate is configured, or Wikidata for keyless film facts and licensed Wikimedia Commons posters when available. The movie fallback may have only a short factual description and no poster; it does not download unlicensed posters from arbitrary websites. Unique exact normalized title matches (and release year when known or appended in parentheses) are applied without a confirmation step. If multiple matches exist, nothing is attached until the title is clarified (or the optional Change/Find match control is used). Metadata includes cover art, premiere/release date, short description, runtime, genres, and for series known seasons/episodes and upcoming dates. No cast/character lists are requested. Unknown dates stay unknown.

The open app queues one title at a time, with delays and retry backoff. Watching titles usually refresh daily, others weekly; failed requests retry later. Closed PWAs do not continuously synchronize. Only title text or provider identifiers are sent to the same-origin lookup functions; local viewing history, ratings and notes stay on-device. Artwork is resized and cached in IndexedDB; offline tracking does not require metadata. Existing artwork, manual dates, watch status, cursor, episode IDs, histories, ratings and notes are preserved. A refresh can add announced seasons and episodes, but cannot delete them. Existing manually supplied details have priority.

**TMDB configuration (personal Beta):** enable only after installing the D1 quota binding below, accepting the applicable provider terms, and verifying the TMDB logo and attribution in More. Store the API Read Access Token as encrypted `TMDB_API_READ_TOKEN`, never in source, client configuration or chat. The gate requires `TMDB_METADATA_ENABLED=1`, the secret, and a working quota database. The health check indicates configuration readiness, not credential validity. TVmaze and Wikimedia remain keyless.

### Install the metadata quota binding (one-time Cloudflare setup)

Cloudflare Access is optional for this personal Beta; no login or paid Zero Trust plan is needed for the quota mechanism. Set up a dedicated D1 database (the Workers Free plan includes D1 within its limits). Do **not** change your Pages URL, PWA identity, existing database, or build root.

1. In the Cloudflare dashboard, open Storage & databases → D1 SQL Database and create `seriestracker-metadata-quota`.
2. In its Console, run the two statements in [server/metadata-quota.sql](server/metadata-quota.sql). They are idempotent. No library content is uploaded.
3. Workers & Pages → seriestracker-beta → Settings → Bindings → Add → D1 database. Select the Beta project's **Production** environment, choose the new database and set the variable name to exactly `METADATA_QUOTA`. Save and redeploy the latest Beta commit. Do not bind a different app's database.
4. Leave TMDB disabled and open https://seriestracker-beta.pages.dev/api/metadata/search?check=1 . Expect `{"available":false,"protectionReady":true}`. Test an existing TVmaze lookup. If protectionReady is false, check the binding name, table schema and deployment.
5. Only after confirming live protection and provider attribution/terms, set `TMDB_METADATA_ENABLED` to text value `1` and redeploy. Verify health, a real movie search, movie details, poster and the More attribution in the deployed app. Disable the flag immediately if credential or provider checks fail.

### API abuse controls

All six metadata routes reject unexpected/duplicate parameters, foreign browser origins and non-GET methods before contacting providers. Upstreams are fixed; response sizes, timeouts and redirects are bounded. TMDB cannot be called without a quota binding; if a configured quota database fails, all metadata routes return 503 rather than bypassing the guard. Until the binding is installed, the existing public TVmaze/Wikidata fallback still works without a shared quota.

The D1 limiter atomically reserves weighted lookup units across all requests and Cloudflare locations. Per-client limits are 20/10 seconds, 100/minute and 1,200/UTC day; shared limits are 30/10 seconds, 180/minute and 3,000/UTC day. Wikimedia movie/artwork requests cost two units because they can make two upstream calls. The limits use fixed windows; adjacent windows may permit larger bursts. Over-limit requests return 429 with Retry-After without debiting any bucket. Cached requests also count. Expired counters are pruned opportunistically, and client identifiers are daily pseudonyms based on the trusted Cloudflare IP header (HMAC when the TMDB secret is present). No raw IP, title, account, history or viewing data is stored in D1. Cache keys contain only a hash of canonical public lookup parameters; successful public metadata is cached at the Cloudflare edge for 10 minutes to 24 hours, depending on the route. No token or failed response is cached. Browser API responses are no-store; offline artwork remains in the existing local store.

This is abuse mitigation, not authentication: anyone can still use the public endpoint within its shared budget, and malicious traffic can exhaust that budget or the Cloudflare account's free request quota. The app should remain personal/small-scale; for wider public release add authenticated access and provider review. Quota binding setup and live verification are required before activation.

Sources: https://www.tvmaze.com/api (CC BY-SA 4.0); https://www.wikidata.org/ (facts); Wikimedia Commons (individual poster license and credit shown on Details); https://developer.themoviedb.org/docs/authentication-application ; https://developer.themoviedb.org/docs/faq .

## Migration and data safety

Keep the original APK and a separate copy of the legacy JSON. From More → Backup & recovery, preview a legacy JSON version 1–6, then confirm. Migration uses a single transaction and archives the exact original text including unknown fields. The separate `SeriesTrackerPWA` DB never opens the existing native store. Identical reimport remains a no-op; a different file cannot overwrite a nonempty library. All missing collection names, weekly reminders and artwork remain unknown, not invented. The 51-title, seven-platform actual supplied backup was previously rehearsed privately. Only synthetic test data is committed.

Legacy series summary counts remain intact and separate from real watch events. The automatic enrichment maps valid legacy season/episode cursors onto retrieved episode slots without inventing watch dates. Manually confirmed structure remains supported. The next episode follows the last-watched cursor; unknown release dates remain unknown. Full snapshot restore supports an empty library only; destructive replacement and merge, cross-device synchronization, rewatch tracking, native reminders and richer metadata remain later tasks. Export original backup and PWA snapshot independently. Never clear site data as an update procedure.

## Branding

The approved hot-pink filmstrip mark is used in the app header, favicon and install manifest. Standard PNG icons retain their transparent background; the maskable and Apple touch icon use the existing dark icon background (retained for compatibility) with protective padding for launcher masks. The old icon URLs remain valid as compatibility aliases. The manifest ID, start URL, scope and IndexedDB are unchanged. App-store or launcher icon refresh timing is controlled by the browser/OS. Do not uninstall the PWA or clear storage just to refresh the icon.

## Offline and releases

The generated service worker precaches content-hashed assets and installs atomically; healthy updates wait for explicit action or all clients closing. On Cloudflare Pages the cached navigation shell is fetched from the canonical root (not the redirected /index.html). A new, fully verified worker automatically activates only when it detects a redirected legacy shell that can prevent the update UI from loading. This repairs the app cache without touching IndexedDB. Activation only removes old SeriesTracker app caches, never IndexedDB. No cross-device sync, native widgets, closed-app notifications, or streaming playback. The service worker does not cache API responses.

## Acceptance

The foundation's original Chromium/Firefox/WebKit matrix completed at [run 52515393915](https://github.com/Robel43/my-series-tracker/actions/runs/52515393915). This Beta adds tracker, metadata and phone-sized browser flow checks, including poster selection, theme persistence and library view selection. Browser screenshots use synthetic titles and no personal data. Local unit tests and build must pass; remote browser matrix is the gate when browser binaries are unavailable locally. The isolated acceptance branch runs the same checks before advancing the Beta preview branch. Do not deploy to production until tests and remaining product requirements are complete.

### Metadata acceptance

Unit tests verify matching, backoff, automatic merge, cursor correction and preservation of prior data. Browser tests mock provider responses and verify artwork/download, concise details, next episode, optional manual fields and theme behavior. Real provider reachability and poster coverage must also be verified on the deployed Beta. No new database, manifest identity or URL is required.

## Smart tracking and library (Phase 1 & 2)

- Home retains the Olive Archive poster deck and upcoming-release strip, with a day countdown, plus contextual Returning series and Ready to start sections.
- Series Details derives next episode, caught up, season completed, waiting for release, series ended, and returning-season states from available dates, saved position, episode records, and provider announcements. Personal watch status is never changed by the metadata service. Unknown release dates remain unknown. Announced seasons without episode counts do not fabricate episode slots.
- Library supports title, added date, actual recent watch date, release year and rating sorting; franchise groups; and smart collections for unfinished, upcoming, 8+ rated, unwatched movies, returning, and rewatching. These are virtual filters, not destructive edits to collections.
- Duplicate title/type detection is transactional and warns before saving; distinct release years, movie vs series, and explicitly confirmed separate versions are permitted. Existing imported duplicates are never merged/deleted. Add titles with a year in parentheses to distinguish remakes.
- Franchise names can be entered optionally or populated by TMDB movie collection metadata; manual groups take priority. Selection mode can add titles to an existing collection, change watch status, or queue metadata refresh; it never clears other membership.
- Start rewatch creates a separate numbered viewing pass. Earlier dated events, completion state, last watched position, legacy summary, personal rating, notes, and existing episode IDs remain preserved. Undo affects only the latest event in the active viewing pass. Correcting the position without starting a rewatch never duplicates history. Snapshots retain all passes and remain compatible with old backups.
- The secure TMDB movie endpoint returns poster, backdrop, release, runtime, description, genres and franchise. The provider connection state and required attribution appear in More. Existing Wikidata movies can upgrade automatically on their next refresh if TMDB is enabled and the title/year match uniquely. The secret/enable flag are not bundled or enabled automatically. Before enabling, configure the encrypted token and D1 quota binding, verify live protection, approved logo presentation and provider terms per the earlier section. No token is needed for TVmaze or Wikidata.

### TMDB logo attribution

The unmodified approved blue square TMDB logo is bundled locally as `public/tmdb-attribution.svg`. Source: [TMDB original logo](https://www.themoviedb.org/assets/2/v4/logos/v2/blue_square_2-d537fb228cf3ded904ef09b136fe3fec72548ebc1fea3fbbd1ad9e36364db38b.svg), retrieved from [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Tmdb.new.logo.svg) (Travis Bell; [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), SHA-1 `d6f7f0323283bf92471217d16e517181ff203cbf`). No modifications to the logo. All TMDB trademarks remain the property of their owners. The logo is included in the offline app shell, with the provider notice and source/license on More.
