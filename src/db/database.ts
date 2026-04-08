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
  // Series-specific
  totalSeasons?: number;
  currentSeason?: number;
  currentEpisode?: number;
  nextReleaseDate?: Date;
  notificationId?: number;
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
