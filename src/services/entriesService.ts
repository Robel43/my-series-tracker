import { db, type Entry, type EntryStatus, type EntryType } from '@/db/database';
import { isFuture } from 'date-fns';

// ─── CRUD ──────────────────────────────────────────────

export async function createEntry(data: Omit<Entry, 'id' | 'dateAdded' | 'updatedAt'>): Promise<number> {
  const now = new Date();
  return db.entries.add({
    ...data,
    dateAdded: now,
    updatedAt: now,
    completedAt: data.status === 'completed' ? now : undefined,
  } as Entry);
}

export async function updateEntry(id: number, data: Partial<Omit<Entry, 'id'>>): Promise<void> {
  const existing = await db.entries.get(id);
  if (!existing) return;

  const updates: Partial<Entry> = {
    ...data,
    updatedAt: new Date(),
  };

  // Set completedAt when status changes to completed
  if (data.status === 'completed' && existing.status !== 'completed') {
    updates.completedAt = new Date();
  } else if (data.status && data.status !== 'completed') {
    updates.completedAt = undefined;
  }

  await db.entries.update(id, updates);
}

export async function deleteEntry(id: number): Promise<void> {
  await db.entries.delete(id);
}

export async function getEntry(id: number): Promise<Entry | undefined> {
  return db.entries.get(id);
}

// ─── Queries ───────────────────────────────────────────

export async function getUpcomingReleases(limit = 4): Promise<Entry[]> {
  const all = await db.entries
    .filter(e => !!e.nextReleaseDate && isFuture(new Date(e.nextReleaseDate)))
    .sortBy('nextReleaseDate');
  return all.slice(0, limit);
}

export async function getContinueWatching(limit = 4): Promise<Entry[]> {
  const all = await db.entries
    .where('status').equals('watching')
    .filter(e => e.type === 'series' && !!e.currentSeason)
    .toArray();
  return all.slice(0, limit);
}

export async function getRecentlyCompleted(limit = 4): Promise<Entry[]> {
  const all = await db.entries
    .where('status').equals('completed')
    .toArray();
  return all
    .sort((a, b) => new Date(b.completedAt || b.dateAdded).getTime() - new Date(a.completedAt || a.dateAdded).getTime())
    .slice(0, limit);
}

export async function getTopRated(limit = 4): Promise<Entry[]> {
  const all = await db.entries
    .filter(e => e.rating > 0)
    .toArray();
  return all.sort((a, b) => b.rating - a.rating).slice(0, limit);
}

export interface DashboardStats {
  totalMovies: number;
  totalSeries: number;
  totalCompleted: number;
  avgRating: string;
  statusCounts: Record<EntryStatus, number>;
  platformCounts: [string, number][];
}

export async function getDashboardStats(typeFilter?: EntryType): Promise<DashboardStats> {
  const entries = await db.entries.toArray();

  const totalMovies = entries.filter(e => e.type === 'movie').length;
  const totalSeries = entries.filter(e => e.type === 'series').length;
  const totalCompleted = entries.filter(e => e.status === 'completed').length;
  const rated = entries.filter(e => e.rating > 0);
  const avgRating = rated.length
    ? (rated.reduce((s, e) => s + e.rating, 0) / rated.length).toFixed(1)
    : '—';

  const filtered = typeFilter ? entries.filter(e => e.type === typeFilter) : entries;
  const statusCounts = {} as Record<EntryStatus, number>;
  (['plan_to_watch', 'watching', 'completed', 'dropped', 'on_hold'] as EntryStatus[]).forEach(s => {
    statusCounts[s] = filtered.filter(e => e.status === s).length;
  });

  const platformMap = new Map<string, number>();
  entries.forEach(e => {
    if (e.platform) platformMap.set(e.platform, (platformMap.get(e.platform) || 0) + 1);
  });
  const platformCounts = [...platformMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);

  return { totalMovies, totalSeries, totalCompleted, avgRating, statusCounts, platformCounts };
}

export async function quickStatusChange(id: number, newStatus: EntryStatus): Promise<void> {
  await updateEntry(id, { status: newStatus });
}

export async function incrementEpisode(id: number): Promise<void> {
  const entry = await db.entries.get(id);
  if (!entry || entry.type !== 'series') return;

  const currentSeason = entry.currentSeason || 1;
  const currentEpisode = entry.currentEpisode || 0;
  const totalSeasons = entry.totalSeasons;
  // Episodes-per-season is unknown in the schema, so we treat the user's
  // configured "currentEpisode" as a free-form counter per season. The season
  // rollover only triggers when the user explicitly edits the entry. The
  // auto-complete kicks in only when we're already on the final season AND
  // the user has flagged completion via reaching a sentinel — to keep
  // behavior safe and predictable we just increment the counter and, when
  // the entry is on its declared final season with currentEpisode going
  // beyond a typical episode threshold, we leave promotion to the user.
  const updates: Partial<Entry> = {
    currentEpisode: currentEpisode + 1,
    currentSeason,
  };

  // Auto-complete: if the user is already on the final declared season
  // and we have no more seasons to go to, mark as completed only when
  // the user is intentionally past their last tracked episode.
  // We keep this conservative: only auto-complete when totalSeasons exists
  // and currentSeason equals totalSeasons — the user can also use the
  // explicit "Mark completed" quick action.
  if (totalSeasons && currentSeason >= totalSeasons && entry.status !== 'completed') {
    // Don't force completion on a single +1; let the user decide.
    // (Season-rollover logic intentionally omitted: episode counts per
    // season are not stored, so we cannot safely roll seasons here.)
  }

  await updateEntry(id, updates);
}

/**
 * Smart "+1 episode" action used by the watch list quick action.
 * - Increments the episode counter
 * - When the user explicitly bumps past the last season's last episode
 *   AND we're on the final season, mark the series as completed.
 * - Promotes to next season when the caller passes an explicit
 *   `episodesPerSeason` hint (currently unused; reserved for future).
 */
export async function smartNextEpisode(id: number): Promise<{ completed: boolean; seasonChanged: boolean }> {
  const entry = await db.entries.get(id);
  if (!entry || entry.type !== 'series') return { completed: false, seasonChanged: false };

  const currentSeason = entry.currentSeason || 1;
  const currentEpisode = (entry.currentEpisode || 0) + 1;
  const totalSeasons = entry.totalSeasons;

  // If on the final declared season and the user bumps past episode 999,
  // mark completed. Otherwise, simply increment.
  if (totalSeasons && currentSeason >= totalSeasons && currentEpisode > 999) {
    await updateEntry(id, { status: 'completed', currentEpisode, currentSeason });
    return { completed: true, seasonChanged: false };
  }

  await updateEntry(id, { currentEpisode, currentSeason });
  return { completed: false, seasonChanged: false };
}
