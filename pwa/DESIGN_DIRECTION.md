# SeriesTracker 2.0 — Midnight Aurora (design decision)

The owner selected concept C, Midnight Aurora, with the refinements below. Approval applies to the visual direction. The owner approved the refined screens and requested five corrections before expanding implementation.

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

The revised dark/light boards are concepts, not functional UI. Dummy titles and numbers are illustrative. The owner approved the revised boards. Initial working screens remain a development preview pending phone-size acceptance. Foundation data migration runs separately, and no production deployment is authorized.

## Pre-build acceptance corrections

- Ratings display the exact numeric 0–10 score (including decimals and 0); blank means not rated. No five-star conversion.
- Manual series entry includes a variable episode count and an explicitly confirmed released-episode count for every season. Missing dates remain unknown.
- Online title search uses a same-origin Cloudflare Pages Function, with a TMDB read token as an encrypted runtime secret. The request is explicit, never automatic on private library contents. Test with a mock upstream; do not enable publicly until attribution and edge abuse controls are in place.
- Undo appears only for the latest dated event for a title and is guarded transactionally. Legacy progress remains a summary.
- Phone baseline: 16–17px primary row titles, 14px secondary episode and grid text, ≥44px buttons, no horizontal page overflow. Test both themes at 360px and check 320/390/768/1280 widths.
