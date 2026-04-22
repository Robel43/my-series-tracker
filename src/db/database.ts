import Dexie, { type EntityTable } from 'dexie';

export type EntryType = 'movie' | 'series';
export type EntryStatus = 'plan_to_watch' | 'watching' | 'completed' | 'dropped' | 'on_hold';

export interface Entry {
  id?: number;
  title: string;
  type: EntryType;
  status: EntryStatus;
  platform: string;
  rating: number;
  notes: string;
  dateAdded: Date;
  updatedAt: Date;
  completedAt?: Date;
  // Series-specific
  totalSeasons?: number;
  currentSeason?: number;
  currentEpisode?: number;
  episodesPerSeason?: number;
  nextReleaseDate?: Date;
  notificationId?: number;
  // Lightweight free-form tags (e.g. Anime, Drama, Comedy).
  tags?: string[];
}

export interface Platform {
  id?: number;
  name: string;
}

class SeriesTrackerDB extends Dexie {
  entries!: EntityTable<Entry, 'id'>;
  platforms!: EntityTable<Platform, 'id'>;

  constructor() {
    super('SeriesTrackerDB');
    
    this.version(1).stores({
      entries: '++id, title, type, status, platform, rating, dateAdded',
      platforms: '++id, &name',
    });

    this.version(2).stores({
      entries: '++id, title, type, status, platform, rating, dateAdded, updatedAt, completedAt',
      platforms: '++id, &name',
    }).upgrade(tx => {
      return tx.table('entries').toCollection().modify(entry => {
        if (!entry.updatedAt) entry.updatedAt = entry.dateAdded || new Date();
        if (entry.status === 'completed' && !entry.completedAt) {
          entry.completedAt = entry.dateAdded || new Date();
        }
      });
    });

    // v3: add episodesPerSeason for smart episode rollover.
    // No index changes; no data migration needed (field is optional).
    this.version(3).stores({
      entries: '++id, title, type, status, platform, rating, dateAdded, updatedAt, completedAt',
      platforms: '++id, &name',
    });

    // v4: add tags array on entries. No index changes; tags is optional.
    // Multi-entry index on tags for efficient tag-based filtering.
    this.version(4).stores({
      entries: '++id, title, type, status, platform, rating, dateAdded, updatedAt, completedAt, *tags',
      platforms: '++id, &name',
    }).upgrade(tx => {
      return tx.table('entries').toCollection().modify(entry => {
        if (!Array.isArray(entry.tags)) entry.tags = [];
      });
    });
  }
}

export const db = new SeriesTrackerDB();

// Seed default platforms
db.on('populate', () => {
  db.platforms.bulkAdd([
    { name: 'Netflix' },
    { name: 'Amazon Prime' },
    { name: 'Disney+' },
    { name: 'HBO Max' },
    { name: 'Apple TV+' },
    { name: 'Hulu' },
    { name: 'Crunchyroll' },
    { name: 'Other' },
  ]);
});

export const STATUS_LABELS: Record<EntryStatus, string> = {
  plan_to_watch: 'Plan to Watch',
  watching: 'Watching',
  completed: 'Completed',
  dropped: 'Dropped',
  on_hold: 'On Hold',
};
