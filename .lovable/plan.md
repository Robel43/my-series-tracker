## Personalization Pack

Three independent features grouped under Settings → Personalization.

### 1. Theme picker — accent colors + OLED black

Extend `useTheme` to track three independent values in localStorage:
- `mode`: `light | dark | system` (existing)
- `accent`: one of 6 presets — Purple (current), Blue, Teal, Rose, Amber, Crimson
- `oled`: boolean, only effective when dark mode is active

How it works:
- Each accent preset defines HSL values for `--primary`, `--primary-foreground`, `--ring`, and `--secondary/--accent` tint in both light + dark.
- The hook writes these as inline CSS variables on `:root` so they override `index.css` defaults at runtime.
- OLED mode adds a `.oled` class on `<html>` (active only alongside `.dark`) that overrides `--background` to pure black (`0 0% 0%`) and `--card` to near-black, for AMOLED battery savings.

Settings UI: a row of 6 colored swatches (tap to select, checkmark on active), plus a "Pure black (OLED)" toggle that appears only when dark mode is on or system-dark.

### 2. Configurable dashboard sections

Identified sections in `Dashboard.tsx`: **Surprise Me**, **Status Overview**, **Continue Watching**, **Behind On / Catch Up**, **Pinned Favorites**, **Upcoming Releases**, **Top Rated**, **By Platform**, **Recently Completed**.

Implementation:
- New hook `useDashboardLayout()` stores an ordered array of `{ id, visible }` in localStorage under `st-dashboard-layout`, falling back to a default order.
- Refactor `Dashboard.tsx` so each section is a self-contained component (`<SurpriseSection/>`, `<StatusSection/>`, etc.) in `src/components/dashboard/`. Dashboard then maps `layout.filter(s => s.visible)` and renders the matching component.
- New page **Settings → Customize Dashboard**: a drag-to-reorder list (using `@dnd-kit/sortable`, already lightweight) with an eye-toggle per row to hide/show. Reset to default button at the bottom.

### 3. Android "Up Next" home screen widget

Approach: a native Android App Widget that reads the user's "Up Next" data from SharedPreferences, written by the web app via a tiny Capacitor plugin.

Pieces:
- **Capacitor plugin (local, in `android/`)**: `UpNextWidget` with one method `updateData({ items: [{ title, subtitle, color }] })` that writes JSON to `SharedPreferences` and calls `AppWidgetManager.notifyAppWidgetViewDataChanged()`.
- **Web side**: `src/services/widgetService.ts` computes Up Next (same logic as Dashboard's Continue Watching + Behind On, top 5), and calls the plugin whenever entries change (in `entriesService` save/delete hooks and on app launch). On web/PWA this is a no-op.
- **Android widget** (`android/app/src/main/`):
  - `UpNextWidgetProvider.kt` — handles `onUpdate`, builds a `RemoteViews` with a list adapter.
  - `UpNextRemoteViewsService.kt` + factory — reads JSON from SharedPreferences, binds rows (title, subtitle, color accent bar).
  - Layout XML for the widget container and row item, themed to match app's purple primary by default.
  - `appwidget-provider` XML declaring 4×2 resizable widget with 30-min update period.
  - Manifest entry registering the provider + service.
- Tapping a widget row opens the app via a deep link (`app.lovable…://entry/{id}`), handled by the existing router with a new `useEffect` on `App.tsx` that listens for `App.appUrlOpen`.

Web/PWA users: widget code is Android-only; settings page shows it as "Android only — pull project to GitHub and run `npx cap sync` after install."

### Technical Details

Files added:
- `src/lib/themePresets.ts` — accent color HSL maps
- `src/components/dashboard/*.tsx` — one file per extracted section
- `src/hooks/useDashboardLayout.ts`
- `src/pages/CustomizeDashboardPage.tsx`
- `src/services/widgetService.ts`
- `android/app/src/main/java/.../UpNextWidgetProvider.kt`
- `android/app/src/main/java/.../UpNextRemoteViewsService.kt`
- `android/app/src/main/res/layout/widget_up_next.xml`
- `android/app/src/main/res/layout/widget_up_next_item.xml`
- `android/app/src/main/res/xml/widget_up_next_info.xml`
- Manifest patch + a small Capacitor plugin wrapper

Files edited:
- `src/hooks/useTheme.ts` — extend with accent + OLED
- `src/index.css` — add `.oled` overrides + base for runtime vars
- `src/pages/SettingsPage.tsx` — Personalization section (swatches, OLED toggle, "Customize dashboard" link)
- `src/pages/Dashboard.tsx` — render via layout array
- `src/App.tsx` — new route `/settings/dashboard`, deep-link handler
- `src/services/entriesService.ts` — call `widgetService.refresh()` after writes

Dependencies: `@dnd-kit/core`, `@dnd-kit/sortable` (small, no native deps).

### Out of scope

- Custom user-defined accent colors (hex picker) — only presets in v1.
- iOS widget — Android only per request.
- Adding new dashboard sections (only reorder/hide existing ones).
