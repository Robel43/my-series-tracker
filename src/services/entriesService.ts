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

/**
 * Smart episode increment for series.
 * - Increments currentEpisode.
 * - If currentEpisode would exceed episodesPerSeason and there is a next
 *   season available, advances to next season and resets episode to 1.
 * - If on the final season's final episode, automatically marks Completed.
 * Returns flags so the UI can surface friendly toasts.
 */
export async function incrementEpisode(
  id: number
): Promise<{ completed: boolean; seasonChanged: boolean }> {
  const entry = await db.entries.get(id);
  if (!entry || entry.type !== 'series') {
    return { completed: false, seasonChanged: false };
  }

  let currentSeason = entry.currentSeason || 1;
  let currentEpisode = (entry.currentEpisode || 0) + 1;
  const epsPerSeason = entry.episodesPerSeason;
  const totalSeasons = entry.totalSeasons;

  let seasonChanged = false;
  let completed = false;

  if (epsPerSeason && currentEpisode > epsPerSeason) {
    // We've gone past the last episode of the current season.
    if (totalSeasons && currentSeason >= totalSeasons) {
      // Final season finished -> mark completed, clamp episode at last.
      currentEpisode = epsPerSeason;
      completed = true;
    } else {
      // Roll over to next season, episode 1.
      currentSeason += 1;
      currentEpisode = 1;
      seasonChanged = true;
    }
  }

  const updates: Partial<Entry> = { currentSeason, currentEpisode };
  if (completed) updates.status = 'completed';

  await updateEntry(id, updates);
  return { completed, seasonChanged };
}
