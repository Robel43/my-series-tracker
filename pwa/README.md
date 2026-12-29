# SeriesTracker PWA — Phase 1 foundation

This is the standalone, **offline-first** React + TypeScript + Dexie PWA foundation. It lives beside the unchanged native application in the original repository. The Phase 1 interface is deliberately a neutral migration utility, not the proposed UI/UX design. No external metadata, analytics, accounts, streaming playback, native widget or push service is included yet.

## Run locally

Use Node 24 and npm. Work from the `pwa/` directory, not the legacy root.

```sh
cd pwa
npm ci
npm test
npm run dev
# For the actual installable shell and service worker:
npm run build
npm run preview
# Disposable synthetic browser acceptance tests (no deployment):
npx playwright install --with-deps chromium firefox webkit
npm run test:browser
```

The production static output is `pwa/dist/`. A future isolated Cloudflare Pages Beta should use root directory `pwa`, build command `npm run build`, and output directory `dist`. Do not link this branch to the existing deployment or production while designs remain unapproved. HTTPS or localhost is required for service workers and Web Crypto. The provisional PWA identity is relative to its deployment scope; use a distinct Beta origin. The original icon is retained provisionally; final branding awaits design approval.

## Migration and data safety

1. Keep your legacy APK installed and retain a separate original JSON backup.
2. Open the foundation in a new disposable browser profile for rehearsal. Select a JSON legacy backup (export versions 1–6). Inspect counts and warnings before confirming.
3. The importer validates the original file again, then inserts the new entries/platforms/collections and exact original UTF-8 text in one Dexie transaction. The separate `SeriesTrackerPWA` database never opens the existing `SeriesTrackerDB` store.
4. The original archive, including unrecognized legacy fields, is retained. Dates, status, scores, labels, tags, notes, platform names and legacy episode progress are preserved. Collection IDs are remapped consistently; missing names are visibly labelled unresolved rather than invented.
5. Reimporting the exact same file is a no-op; importing a different file into a nonempty library is rejected. Foundation intentionally does NOT merge or replace a library.
6. A legacy series' fixed season/episode counters must not be converted into fabricated per-episode viewing histories. The schema reserves seasons, episodes and viewingEvents for Phase 3; these start empty. The exact legacy counters remain on each migrated entry.
7. Export the original backup or a full foundation snapshot. Foundation snapshot restore/merge, snapshot recovery history, and data editing are Phase 3 work. The retained original JSON can be used for safe migration into a fresh origin/profile. Do not clear browser data or delete the original APK.

The original-file preservation guarantee covers valid UTF-8 JSON content. A backup cannot supply fields it does not contain. Some old exports omit collection catalogues, cover art, favourite flags and reminder settings. Import warnings identify absent collection names and weekly reminder fields. The utility cannot independently retrieve native-app-only records or schedules.

## Offline and releases

Vite produces content-hashed JS/CSS assets. The generated service worker precaches the verified application shell, manifest, icons and matching assets. Failed installation preserves the previous worker; updates wait for user action or all clients to close. Activating the new worker only removes older application caches scoped to this PWA — never IndexedDB records. Network failure falls back to the matching cached shell after successful installation. Only static application assets enter Cache Storage. The data stays in local IndexedDB. No automatic cloud sync or notification promises.

## Phase 2 — design decision

Owner selected **C — Midnight Aurora**, with refinements to the next-episode action, Add, selection mode, All filter, alternate poster grid, movie Details, Watch History and missing-metadata fallbacks. See [design direction](DESIGN_DIRECTION.md). Refined Home, Library, Details, Calendar, Insights and Add mockup boards are supplied separately for review. No concept styling is applied in this branch. Sample art and titles in the mockups are fictional, not personal library contents.

## Test scope

- Local unit suite: synthetic v4/v5 import, exact source retention, collection linkage, validation, transaction isolation, repeat-import safety and native store separation.
- Browser matrix **PASS**: [GitHub Actions run 52515393915](https://github.com/Robel43/my-series-tracker/actions/runs/52515393915), Chromium, Firefox and WebKit. Isolated temporary local origin, explicit preview/cancel/import, database content check, conflicting import rejection, offline reload, waiting-worker update and persistence. All eight unit tests and builds passed in every job.
- A private rehearsal against the owner-supplied backup was performed outside version control; all source entry/platform fields and original bytes matched. Only synthetic fixtures are committed or used in remote testing.
- No real Android/iOS installation or production deployment is part of this phase.
