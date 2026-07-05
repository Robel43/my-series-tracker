import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, STATUS_LABELS, type Entry, type EntryStatus, type EntryType } from '@/db/database';
import { isFuture, differenceInDays } from 'date-fns';

export type StatusFilterType = 'all' | 'movie' | 'series';

export interface DashboardData {
  entries: Entry[];
  isLoading: boolean;
  totalMovies: number;
  totalSeries: number;
  totalCompleted: number;
  avgRating: string;
  completionRate: string;
  watching: Entry[];
  statusCounts: Record<EntryStatus, number>;
  statusTotal: number;
  continueWatching: Entry[];
  upcoming: Entry[];
  behindOn: Entry[];
  topRated: Entry[];
  recentlyCompleted: Entry[];
  platformCounts: [string, number][];
  pinned: Entry[];
  staleSuggestions: Entry[];
  tagCounts: [string, number][];
  topTag: string | null;
}

export function useDashboardData(statusView: StatusFilterType): DashboardData {
  const allEntriesRaw = useLiveQuery(() => db.entries.toArray());
  const isLoading = allEntriesRaw === undefined;
  const allEntries = allEntriesRaw ?? [];
  // Soft-deleted entries live in the Trash and never appear in normal views.
  const entries = useMemo(() => allEntries.filter(e => !e.deletedAt), [allEntries]);

  const computed = useMemo(() => {
    const totalMovies = entries.filter(e => e.type === 'movie').length;
    const totalSeries = entries.filter(e => e.type === 'series').length;
    const watching = entries.filter(e => e.status === 'watching');
    const totalCompleted = entries.filter(e => e.status === 'completed').length;
    const rated = entries.filter(e => e.rating > 0);
    const avgRating = rated.length
      ? (rated.reduce((s, e) => s + e.rating, 0) / rated.length).toFixed(1)
      : '—';

    // Completion rate: completed / total entries
    const completionRate = entries.length
      ? `${Math.round((totalCompleted / entries.length) * 100)}%`
      : '—';

    // Status breakdown filtered by type
    const statusEntries = statusView === 'all' ? entries : entries.filter(e => e.type === statusView);
    const statusCounts = {} as Record<EntryStatus, number>;
    (Object.keys(STATUS_LABELS) as EntryStatus[]).forEach(s => {
      statusCounts[s] = statusEntries.filter(e => e.status === s).length;
    });

    // Platform distribution
    const platformMap = new Map<string, number>();
    entries.forEach(e => {
      if (e.platform) platformMap.set(e.platform, (platformMap.get(e.platform) || 0) + 1);
    });
    const platformCounts = [...platformMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);

    // Upcoming releases
    const upcoming = entries
      .filter(e => e.nextReleaseDate && isFuture(new Date(e.nextReleaseDate)))
      .sort((a, b) => new Date(a.nextReleaseDate!).getTime() - new Date(b.nextReleaseDate!).getTime())
      .slice(0, 4);

    // Continue watching: only in-progress series, sorted by most recently
    // updated. Excludes completed/dropped entries.
    const continueWatching = entries
      .filter(e =>
        e.type === 'series' &&
        e.status === 'watching' &&
        (e.currentSeason || e.currentEpisode)
      )
      .sort((a, b) =>
        new Date(b.updatedAt || b.dateAdded).getTime() -
        new Date(a.updatedAt || a.dateAdded).getTime()
      )
      .slice(0, 4);

    // "Catch up" recommendations: watching series the user is likely behind on.
    // A series qualifies if it's been at least 7 days since the user last
    // updated it, OR its nextReleaseDate is already in the past (meaning a
    // new episode has likely aired and they haven't bumped the counter).
    // Sorted by staleness so the most-neglected series surface first.
    const now = new Date();
    const behindOn = entries
      .filter(e => {
        if (e.type !== 'series' || e.status !== 'watching') return false;
        const stale = differenceInDays(now, new Date(e.updatedAt || e.dateAdded)) >= 7;
        const releasedSince =
          e.nextReleaseDate &&
          new Date(e.nextReleaseDate) < now &&
          new Date(e.nextReleaseDate) > new Date(e.updatedAt || e.dateAdded);
        return stale || releasedSince;
      })
      .sort((a, b) =>
        new Date(a.updatedAt || a.dateAdded).getTime() -
        new Date(b.updatedAt || b.dateAdded).getTime()
      )
      .slice(0, 4);

    // Recently completed (now using completedAt)
    const recentlyCompleted = entries
      .filter(e => e.status === 'completed')
      .sort((a, b) => new Date(b.completedAt || b.dateAdded).getTime() - new Date(a.completedAt || a.dateAdded).getTime())
      .slice(0, 4);

    // Top rated
    const topRated = [...entries]
      .filter(e => e.rating > 0)
      .sort((a, b) => b.rating - a.rating)
      .slice(0, 4);

    // Pinned favourites — user-curated row.
    const pinned = entries
      .filter(e => e.pinned)
      .sort((a, b) =>
        new Date(b.updatedAt || b.dateAdded).getTime() -
        new Date(a.updatedAt || a.dateAdded).getTime()
      );

    // Smart suggestions: in-progress series untouched for 60+ days.
    // Capped at 5 so the section stays scannable.
    const STALE_DAYS = 60;
    const staleSuggestions = entries
      .filter(e =>
        e.type === 'series' &&
        (e.status === 'watching' || e.status === 'on_hold') &&
        differenceInDays(now, new Date(e.updatedAt || e.dateAdded)) >= STALE_DAYS
      )
      .sort((a, b) =>
        new Date(a.updatedAt || a.dateAdded).getTime() -
        new Date(b.updatedAt || b.dateAdded).getTime()
      )
      .slice(0, 5);

    // Tag / genre analytics: count uses across all live entries. Top 5.
    // Headline "topTag" only when the leader has ≥3 entries AND outpaces
    // #2 by ≥50% — avoids trivial headlines like "You watch a lot of X"
    // when it's really only 1 title.
    const tagMap = new Map<string, number>();
    entries.forEach(e => {
      (e.tags ?? []).forEach(t => {
        const k = t.trim();
        if (!k) return;
        tagMap.set(k, (tagMap.get(k) || 0) + 1);
      });
    });
    const tagCounts = [...tagMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    const topTag: string | null =
      tagCounts.length > 0 &&
      tagCounts[0][1] >= 3 &&
      tagCounts[0][1] >= (tagCounts[1]?.[1] ?? 0) * 1.5
        ? tagCounts[0][0]
        : null;

    return {
      entries,
      totalMovies,
      totalSeries,
      totalCompleted,
      avgRating,
      completionRate,
      watching,
      statusCounts,
      statusTotal: statusEntries.length,
      continueWatching,
      upcoming,
      behindOn,
      topRated,
      recentlyCompleted,
      platformCounts,
      pinned,
      staleSuggestions,
      tagCounts,
      topTag,
    };
  }, [entries, statusView]);

  return { ...computed, isLoading };
}
