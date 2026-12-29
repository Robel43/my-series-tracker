# SeriesTracker 2.0 — Midnight Aurora (design decision)

The owner selected concept C, Midnight Aurora, with the refinements below. Approval applies to the visual direction. Final implementation of the refined screens remains paused for mockup review.

## Visual system

- Deep blue-black/navy surfaces with cyan-teal highlights in dark mode; frost/light backgrounds and deep teal accents in light mode.
- Preserve the distinctive subtle aurora header, restrained highlights, rounded surfaces and legible sans-serif text. Keep the appearance distinct from BirrTrack.
- Keep action areas large, consistent spacing, uncluttered screens, accessible contrast, and smooth natural-paced motion with reduced-motion support.
- Retain the five main destinations: Home, Library, Calendar, Insights, More. There is no streaming or player functionality.

## Home and Library

- The next watched action is computed from the next unwatched **released** episode; text and action must reference that exact same episode. If no released episode remains, show Caught up rather than advancing onto future episodes. Use an explicit mark-watched label and icon, never imply playback.
- Add title is clearly visible on both Home and Library.
- Library search and All filter are always available; other status filters include Watching, Plan, On hold, Caught up, Completed, Dropped, with the rest reachable on small screens. The compact list and poster grid are equivalent views of the same filtered data.
- Selection checkboxes appear only in selection mode, entered by tapping Select or long-pressing an entry; keyboard accessible selection must also be available. Normal rows use their space for title and progress.
- Missing title artwork uses a consistent, neutral title placeholder. Do not fetch or fake artwork offline.

## Details and watch history

- Series details show the next episode, progress if known, season/episode list and Watch History. Preserve per-episode identity and provide undo for the latest action.
- Imported counters remain distinct from actual individually confirmed dated viewing events. Never fabricate historic watch dates, episode counts or metadata.
- Movie details use a simpler layout: poster/title, status, personal rating, notes, platform, Mark watched, edit and movie watch history. No season selector, episode list or series progress ring.
- Missing episode art uses a neutral thumbnail; release dates that are unknown are explicitly shown as not announced / unknown. Online metadata is an optional future source, not a requirement for local entry.

## New screens

- Calendar: chronological agenda with compact date navigation, today/upcoming/unknown dates, reachable optional calendar export. Do not promise push notifications without infrastructure.
- Insights: compact totals and meaningful viewing statistics computed from actual history; clear units and time range; distinguish imported summaries from verified viewing events. Runtime-dependent watch time is labelled estimated if incomplete.
- Add title: search online (when integration exists) or manual entry; movie/series-specific fields, clean art fallback, optional details and Save action. Avoid long mandatory forms. Search online is disabled or explained when offline or unconfigured.

## Review gates

The revised dark/light boards are concepts, not functional UI. Dummy titles and numbers are illustrative. Owner review of the revised boards is required before UI implementation. Foundation data migration runs separately, and no production deployment is authorized.
