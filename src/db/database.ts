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
  // Per-entry custom weekly reminder ("remind me about this every Friday").
  reminderWeekday?: number; // 0=Sun..6=Sat
  reminderHour?: number;    // 0..23
  // Lightweight free-form tags (e.g. Anime, Drama, Comedy).
  tags?: string[];
  // ── Personal library extras ───────────────────────────
  // Base64 data URL for cover art (picked from device gallery).
  coverArt?: string;
  // Semantic color key for color-coded entries (see ENTRY_COLORS).
  colorTag?: string;
  // Pinned to favourites row on Dashboard.
  pinned?: boolean;
  // Custom collections this entry belongs to (IDs from `collections` table).
  collectionIds?: number[];
  // Soft-delete timestamp. When set the entry lives in the Trash and is
  // hidden from all normal queries. Purged after 30 days.
  deletedAt?: Date;
}

export interface Platform {
  id?: number;
  name: string;
}

export interface Collection {
  id?: number;
  name: string;
  color?: string;   // semantic color key (see ENTRY_COLORS)
  icon?: string;    // optional emoji
  createdAt: Date;
}

class SeriesTrackerDB extends Dexie {
  entries!: EntityTable<Entry, 'id'>;
  platforms!: EntityTable<Platform, 'id'>;
  collections!: EntityTable<Collection, 'id'>;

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

    // v5: add coverArt (base64), colorTag, pinned, deletedAt for the
    // personal library features (cover art, color coding, pinned
    // favourites, soft-delete trash).
    this.version(5).stores({
      entries: '++id, title, type, status, platform, rating, dateAdded, updatedAt, completedAt, deletedAt, pinned, *tags',
      platforms: '++id, &name',
    }).upgrade(tx => {
      return tx.table('entries').toCollection().modify(entry => {
        if (entry.pinned === undefined) entry.pinned = false;
      });
    });

    // v6: custom collections. Multi-entry index on collectionIds for fast
    // membership filtering.
    this.version(6).stores({
      entries: '++id, title, type, status, platform, rating, dateAdded, updatedAt, completedAt, deletedAt, pinned, *tags, *collectionIds',
      platforms: '++id, &name',
      collections: '++id, &name, createdAt',
    }).upgrade(tx => {
      return tx.table('entries').toCollection().modify(entry => {
        if (!Array.isArray(entry.collectionIds)) entry.collectionIds = [];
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

// ─── Entry color coding ──────────────────────────────
// Used for color-coded entries (left border accent + tinted icon tile).
export const ENTRY_COLORS: { key: string; label: string; hsl: string }[] = [
  { key: 'none',    label: 'None',    hsl: '0 0% 60%' },
  { key: 'red',     label: 'Red',     hsl: '0 75% 58%' },
  { key: 'orange',  label: 'Orange',  hsl: '24 90% 55%' },
  { key: 'amber',   label: 'Amber',   hsl: '42 95% 55%' },
  { key: 'green',   label: 'Green',   hsl: '142 65% 45%' },
  { key: 'teal',    label: 'Teal',    hsl: '175 65% 42%' },
  { key: 'blue',    label: 'Blue',    hsl: '210 80% 55%' },
  { key: 'violet',  label: 'Violet',  hsl: '265 70% 60%' },
  { key: 'pink',    label: 'Pink',    hsl: '330 75% 60%' },
];

export function getEntryColorHsl(key?: string): string | null {
  if (!key || key === 'none') return null;
  const c = ENTRY_COLORS.find(c => c.key === key);
  return c ? c.hsl : null;
}
