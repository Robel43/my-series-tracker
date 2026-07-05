Four focused additions, all offline. Each is self-contained.

## 1. Custom accent color picker

Extend the accent system so users aren't stuck with the 6 presets.

- Add a "Custom" swatch button after the preset row in **SettingsPage** appearance section.
- Clicking it opens a color-picker dialog with:
  - Native `<input type="color">` for the base hue
  - Live preview of a "Save" button and a text sample using the chosen color
- On save, derive light/dark `AccentVars` from the picked hex (convert to HSL, generate primary/secondary/accent tints with fixed lightness offsets), persist to `localStorage` under `st-accent-custom`, and set `accent = 'custom'`.
- Update `themePresets.ts`: add `AccentKey = ... | 'custom'`, add helper `buildCustomPreset(hex)` returning an `AccentPreset`.
- Update `useTheme.ts`: when `accent === 'custom'`, load the stored hex and build the preset dynamically before applying.

## 2. Widget refinements — tap actions + multiple sizes

Native Android widget changes (already present under `android-widget/`).

- **Deep-link taps:** in `UpNextWidgetProvider.kt`, change the launch intent to include `entryId` as URI data (`seriestracker://entry/<id>`) so tapping a row opens that entry in edit mode. Add a matching `<intent-filter>` snippet to `manifest-snippets.xml` for the deep link scheme.
- **Web side:** in `App.tsx`, on Capacitor `appUrlOpen` listener, parse `seriestracker://entry/:id` and `navigate(/edit/:id)`.
- **Multiple sizes:** duplicate `widget_up_next_info.xml` into two providers:
  - `widget_up_next_small_info.xml` — 2×2 min, shows 1 item (compact)
  - `widget_up_next_info.xml` — existing 4×2 list (updated resizeMode with larger max)
- Update the README with the new sizes and deep-link setup.

## 3. Bulk actions on Watch List

Multi-select mode on the list page.

- Add local state `selection: Set<number>` and `selectMode: boolean` in `WatchList.tsx`.
- Long-press on a card (via `onPointerDown` + 500ms timer) enters select mode and toggles that entry. Tapping cards then toggles selection instead of navigating.
- Sticky action bar at the top when `selectMode` is true:
  - "N selected" + Cancel button
  - Actions: Change status, Change platform, Move to Trash
- Actions open small dialogs (reusing existing `Select` + `AlertDialog`), then run through Dexie in a transaction:
  ```typescript
  await db.transaction('rw', db.entries, async () => {
    for (const id of ids) await db.entries.update(id, { status, updatedAt: new Date() });
  });
  ```
- Add helpers in `entriesService.ts`: `bulkUpdateStatus`, `bulkUpdatePlatform`, `bulkSoftDelete`.

## 4. Genre / tag analytics

Turn the existing free-form `tags` field into insights.

- New section on Dashboard: **"Your taste"** — top 5 tags by count with a headline like "You watch a lot of Sci-Fi" (uses top tag if ≥3 entries).
- Add to `useDashboardData.ts`: compute `tagCounts: [string, number][]` (sorted desc, top 5), plus a `topTag` string when the leader has ≥3 entries and outpaces #2 by ≥50%.
- Add `tagAnalytics` to `DASHBOARD_SECTIONS` in `useDashboardLayout.ts` so it participates in the reorder/hide system.
- Render in `Dashboard.tsx`: pill chips sized by relative frequency, tapping a chip navigates to `/list?tag=<name>` (WatchList already has `tagFilter` — accept a `?tag=` query param and hydrate it).

## Technical notes

- All four features remain 100% offline. No new dependencies.
- No schema changes — everything uses existing tables/fields.
- Bulk actions and custom accent both persist to `localStorage` (custom hex) / IndexedDB (bulk updates) atomically.
- Widget changes require the user to re-run `npx cap sync android` after copying updated files.

## Files touched

- `src/lib/themePresets.ts`, `src/hooks/useTheme.ts`, `src/pages/SettingsPage.tsx` — custom accent
- `android-widget/**`, `src/App.tsx` — widget deep links + sizes
- `src/pages/WatchList.tsx`, `src/hooks/useWatchListFilters.ts`, `src/services/entriesService.ts` — bulk actions
- `src/hooks/useDashboardData.ts`, `src/hooks/useDashboardLayout.ts`, `src/pages/Dashboard.tsx` — tag analytics

Approve and I'll build all four in one pass.