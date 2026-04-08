
# SeriesTracker — Implementation Plan

## Overview
A fully offline movie & TV series tracker built as a React web app, wrapped with Capacitor for native Android deployment. All data stored locally using IndexedDB (via Dexie.js). Material Design 3 styling with automatic dark mode.

## Data & Storage
- **Dexie.js** (IndexedDB wrapper) for offline-first local storage
- Tables: `entries` (movies & series), `platforms` (custom platform list)
- Entry fields: title, type (movie/series), status, platform, rating (0-10), notes, dateAdded, and series-specific fields (totalSeasons, currentSeason, currentEpisode, nextReleaseDate)

## Screens

### 1. Dashboard (Home)
- Stats cards: Total Movies, Total Series, Average Rating, Currently Watching count
- Quick "Add" floating action button
- Clean Material Design 3 layout with card-based stats

### 2. Watch List
- Scrollable list of all entries as cards showing title, type badge, status, platform, rating, and series progress
- Search bar (filter by title)
- Filter chips: All / Movies / Series, and by status
- Sort options: Newest, Oldest, Highest Rated
- Tap card to view/edit, long-press or swipe for quick status change

### 3. Add / Edit Entry
- Toggle between Movie and Series
- Common fields: Title, Status dropdown, Platform dropdown (with "Add new" option), Rating slider, Notes
- Series-only fields: Total Seasons, Current Season, Current Episode, Next Release Date (date picker)
- Save/Delete actions

### 4. Settings (minimal)
- Dark mode toggle (auto/light/dark)
- Export/Import data (nice-to-have)

## Notifications
- **@capacitor/local-notifications** for release date reminders
- Schedule notification when user sets a next release date on a series
- Fires on the release date even when app is closed

## Capacitor Setup
- Initialize Capacitor with Android platform
- Plugins: `@capacitor/local-notifications`
- User will export to GitHub, build locally with Android Studio

## UI/UX
- Material Design 3 aesthetic using Tailwind CSS
- Automatic dark mode via `prefers-color-scheme`
- Bottom navigation bar (Dashboard, Watch List, Add)
- Responsive mobile-first layout optimized for ~360-400px width
- Smooth transitions between screens using React Router

## Implementation Order
1. Set up Dexie.js database and data models
2. Build Dashboard with stats
3. Build Watch List with search, filters, sorting
4. Build Add/Edit entry form
5. Implement local notifications via Capacitor plugin
6. Configure Capacitor for Android
7. Add nice-to-have features (quick status change, stats charts)
