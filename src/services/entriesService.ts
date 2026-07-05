import { db, type Entry, type EntryStatus, type EntryType } from '@/db/database';
import { isFuture } from 'date-fns';
import { refreshWidget } from './widgetService';
import { markUserActivity } from './notificationsService';

// Soft-delete retention window. Items in the Trash older than this are
// permanently purged on app start.
export const TRASH_RETENTION_DAYS = 30;

// ─── CRUD ──────────────────────────────────────────────

export async function createEntry(data: Omit<Entry, 'id' | 'dateAdded' | 'updatedAt'>): Promise<number> {
  const now = new Date();
  const id = await db.entries.add({
    ...data,
    dateAdded: now,
    updatedAt: now,
    completedAt: data.status === 'completed' ? now : undefined,
  } as Entry);
  refreshWidget();
  markUserActivity();
  return id;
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
  refreshWidget();
  markUserActivity();
}

export async function deleteEntry(id: number): Promise<void> {
  // Soft-delete: move to Trash. Use permanentlyDeleteEntry for a hard
  // delete (used by Trash and the auto-purge).
  await db.entries.update(id, { deletedAt: new Date() });
  refreshWidget();
}

export async function permanentlyDeleteEntry(id: number): Promise<void> {
  await db.entries.delete(id);
  refreshWidget();
}

export async function restoreEntry(id: number): Promise<void> {
  await db.entries.update(id, { deletedAt: undefined, updatedAt: new Date() });
  refreshWidget();
}

export async function listTrash(): Promise<Entry[]> {
  const all = await db.entries.toArray();
  return all
    .filter(e => !!e.deletedAt)
    .sort((a, b) => new Date(b.deletedAt!).getTime() - new Date(a.deletedAt!).getTime());
}

export async function emptyTrash(): Promise<number> {
  const trashed = await listTrash();
  await db.entries.bulkDelete(trashed.map(e => e.id!).filter(Boolean));
  return trashed.length;
}

export async function purgeExpiredTrash(): Promise<number> {
  const cutoff = Date.now() - TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;
  const all = await db.entries.toArray();
  const expired = all.filter(e => e.deletedAt && new Date(e.deletedAt).getTime() < cutoff);
  if (expired.length) {
    await db.entries.bulkDelete(expired.map(e => e.id!).filter(Boolean));
  }
  return expired.length;
}

export async function togglePinned(id: number): Promise<boolean> {
  const e = await db.entries.get(id);
  if (!e) return false;
  const next = !e.pinned;
  await db.entries.update(id, { pinned: next, updatedAt: new Date() });
  return next;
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

// ─── Bulk actions ────────────────────────────────────
// All bulk ops run in a single Dexie transaction so partial failures don't
// leave the library in a half-updated state.

export async function bulkUpdateStatus(ids: number[], status: EntryStatus): Promise<number> {
  if (ids.length === 0) return 0;
  const now = new Date();
  await db.transaction('rw', db.entries, async () => {
    for (const id of ids) {
      const existing = await db.entries.get(id);
      if (!existing) continue;
      const updates: Partial<Entry> = { status, updatedAt: now };
      if (status === 'completed' && existing.status !== 'completed') {
        updates.completedAt = now;
      } else if (status !== 'completed') {
        updates.completedAt = undefined;
      }
      await db.entries.update(id, updates);
    }
  });
  refreshWidget();
  markUserActivity();
  return ids.length;
}

export async function bulkUpdatePlatform(ids: number[], platform: string): Promise<number> {
  if (ids.length === 0) return 0;
  const now = new Date();
  await db.transaction('rw', db.entries, async () => {
    for (const id of ids) {
      await db.entries.update(id, { platform, updatedAt: now });
    }
  });
  refreshWidget();
  return ids.length;
}

export async function bulkSoftDelete(ids: number[]): Promise<number> {
  if (ids.length === 0) return 0;
  const now = new Date();
  await db.transaction('rw', db.entries, async () => {
    for (const id of ids) {
      await db.entries.update(id, { deletedAt: now });
    }
  });
  refreshWidget();
  return ids.length;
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
