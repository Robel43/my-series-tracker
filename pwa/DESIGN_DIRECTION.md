# SeriesTracker 2.0 — Olive Archive (approved design decision)

On January 2, 2027 the owner selected concept C, **Olive Archive**, replacing Midnight Aurora. Approved board: dark and light Home, Library and Series Details. The existing pink filmstrip brand and all local data remain unchanged. The following functional acceptance requirements remain in force.

## Visual system

- Dark: black olive #171C16, moss #242D22, soft lime #CEDC91 and ivory #F7F3E8. Light: ivory #F7F5EB, oatmeal #EEEBDD, deep olive #536A35 and dark text #293429.
- Editorial serif titles and sans-serif supporting text; restrained borders, compact controls, simple navigation. Home uses a selectable three-position poster stack with smooth natural motion and swipe/side-poster selection. Library defaults to a two-column portrait poster grid; list view remains available. Details uses an overlapping poster and fading backdrop with linear episode progress, a precise next-episode action, and Episodes / History / Info tabs. All additional pages inherit the same visual system.
- Keep action areas large, consistent spacing, uncluttered screens, accessible contrast, and smooth natural-paced motion with reduced-motion support.
- Retain the five main destinations: Home, Library, Calendar, Insights, More. There is no streaming or player functionality.

## Home and Library

- The next watched action is computed from the next unwatched **released** episode; text and action must reference that exact same episode. If no released episode remains, show Caught up rather than advancing onto future episodes. Use an explicit mark-watched label and icon, never imply playback.
- Add title is clearly visible on both Home and Library.
- Library search (via header icon) and All filter are always available; other status filters include Watching, Plan, On hold, Caught up, Completed, Dropped, with the rest reachable on small screens. The compact list and poster grid are equivalent views of the same filtered data.
- Selection checkboxes appear only in selection mode, entered by tapping Select or long-pressing an entry; keyboard accessible selection must also be available. Normal rows use their space for title and progress.
- Missing title artwork uses a consistent, neutral title placeholder. Do not fetch or fake artwork offline.

## Details and watch history

- Series details show the next episode, progress if known, season/episode list and Watch History. Preserve per-episode identity and provide undo for the latest action.
- Imported counters remain distinct from actual individually confirmed dated viewing events. Never fabricate historic watch dates, episode counts or metadata.
- Movie details use a simpler layout: poster/title, status, personal rating, notes, platform, Mark watched, edit and movie watch history. No season selector, episode list or series progress ring.
- Missing episode art uses a neutral thumbnail; release dates that are unknown are explicitly shown as not announced / unknown. Online metadata automatically fills available details when online; it is not a requirement for local entry.

## New screens

- Calendar: chronological agenda with compact date navigation, today/upcoming/unknown dates, reachable optional calendar export. Do not promise push notifications without infrastructure.
- Insights: compact totals and meaningful viewing statistics computed from actual history; clear units and time range; distinguish imported summaries from verified viewing events. Runtime-dependent watch time is labelled estimated if incomplete.
- Add title: type, title, status and season/episode position for series. Automatically fetch online metadata after saving, with a clean fallback offline. Manual counts, artwork and personal details are optional. Direct status and last-watched position editing is available on Details.

## Review gates

The approved dark/light board contains illustrative titles, numbers and artwork. The implementation displays actual local records, artwork and metadata; absent episode thumbnails or backdrops use neutral fallbacks. This Beta remains pending phone-size acceptance and not a production release. Foundation data migration runs separately, and no production deployment is authorized.

## Pre-build acceptance corrections

- Ratings display the exact numeric 0–10 score (including decimals and 0); blank means not rated. No five-star conversion.
- Manual episode counts are an optional offline fallback. Automatic lookups fill known episode counts and announced dates. Missing dates remain unknown.
- Online title search uses a same-origin Cloudflare Pages Function, with a TMDB read token as an encrypted runtime secret. The request is explicit, never automatic on private library contents. Test with a mock upstream; do not enable publicly until attribution and edge abuse controls are in place.
- Undo appears only for the latest dated event for a title and is guarded transactionally. Legacy progress remains a summary.
- Phone baseline: 16–17px primary row titles, 14px secondary episode and grid text, ≥44px buttons, no horizontal page overflow. Test both themes at 360px and check 320/390/768/1280 widths.

### Smart tracking/library additions
Use the approved Olive Archive Home, Library and Details components as the foundation. Returning/ready-to-start sections appear only when relevant, below the existing Home content. Compact countdowns and release labels supplement rather than replace personal watch status. Library sort and smart collections use the existing surface, accent and typography tokens; franchise headings are functional group labels. Rewatch confirmation uses the existing bottom-sheet pattern; duplicate warnings offer a direct link to the saved title and an intentional separate-version option. Preserve existing light/dark colors, logo, navigation, poster proportions, and tracking controls.
