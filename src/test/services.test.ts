import { describe, it, expect, beforeEach } from 'vitest';
import { entryFormSchema, type EntryFormData } from '@/hooks/useEntryForm';
import { exportData, importData, type ImportMode } from '@/services/exportImportService';
import { db } from '@/db/database';
import { createEntry, updateEntry, incrementEpisode } from '@/services/entriesService';
import {
  getReminderPrefs, setReminderPrefs,
  areNotificationsEnabled, setNotificationsEnabled,
} from '@/services/notificationsService';
import { fuzzySearchEntries } from '@/lib/fuzzy';
import {
  createCollection, renameCollection, deleteCollection,
  listCollections, countEntriesInCollection,
} from '@/services/collectionsService';
import {
  bulkUpdateStatus, bulkUpdatePlatform, bulkSoftDelete,
} from '@/services/entriesService';
import type { Entry } from '@/db/database';

// ─── Form Validation Tests ─────────────────────────────

describe('entryFormSchema', () => {
  const validMovie: EntryFormData = {
    title: 'Inception',
    type: 'movie',
    status: 'completed',
    platform: 'Netflix',
    rating: 9,
    notes: '',
    totalSeasons: null,
    currentSeason: null,
    currentEpisode: null,
    nextReleaseDate: null,
    episodesPerSeason: null,
    tags: [],
  };

  it('accepts a valid movie', () => {
    expect(entryFormSchema.safeParse(validMovie).success).toBe(true);
  });

  it('rejects empty title', () => {
    const result = entryFormSchema.safeParse({ ...validMovie, title: '' });
    expect(result.success).toBe(false);
  });

  it('rejects whitespace-only title', () => {
    const result = entryFormSchema.safeParse({ ...validMovie, title: '   ' });
    expect(result.success).toBe(false);
  });

  it('rejects rating > 10', () => {
    const result = entryFormSchema.safeParse({ ...validMovie, rating: 11 });
    expect(result.success).toBe(false);
  });

  it('rejects negative rating', () => {
    const result = entryFormSchema.safeParse({ ...validMovie, rating: -1 });
    expect(result.success).toBe(false);
  });

  it('rejects negative season values', () => {
    const result = entryFormSchema.safeParse({
      ...validMovie, type: 'series', currentSeason: -1,
    });
    expect(result.success).toBe(false);
  });

  it('rejects negative episode values', () => {
    const result = entryFormSchema.safeParse({
      ...validMovie, type: 'series', currentEpisode: -2,
    });
    expect(result.success).toBe(false);
  });

  it('rejects currentSeason > totalSeasons', () => {
    const result = entryFormSchema.safeParse({
      ...validMovie,
      type: 'series',
      totalSeasons: 3,
      currentSeason: 5,
    });
    expect(result.success).toBe(false);
  });

  it('allows currentSeason = totalSeasons', () => {
    const result = entryFormSchema.safeParse({
      ...validMovie,
      type: 'series',
      totalSeasons: 3,
      currentSeason: 3,
    });
    expect(result.success).toBe(true);
  });

  it('rejects notes longer than 2000 chars', () => {
    const result = entryFormSchema.safeParse({ ...validMovie, notes: 'a'.repeat(2001) });
    expect(result.success).toBe(false);
  });
});

// ─── Import/Export Tests ─────────────────────────────

describe('exportImportService', () => {
  beforeEach(async () => {
    await db.entries.clear();
    await db.platforms.clear();
  });

  it('export produces valid JSON with correct structure', async () => {
    await db.platforms.add({ name: 'Netflix' });
    await db.entries.add({
      title: 'Test Movie',
      type: 'movie',
      status: 'completed',
      platform: 'Netflix',
      rating: 8,
      notes: '',
      dateAdded: new Date(),
      updatedAt: new Date(),
      completedAt: new Date(),
    });

    const json = await exportData();
    const parsed = JSON.parse(json);
    expect(parsed.version).toBeGreaterThanOrEqual(4);
    expect(parsed.entries).toHaveLength(1);
    expect(parsed.platforms).toHaveLength(1);
    expect(parsed.entries[0].title).toBe('Test Movie');
    expect(Array.isArray(parsed.entries[0].tags)).toBe(true);
  });

  it('rejects invalid JSON', async () => {
    await expect(importData('not json', 'merge')).rejects.toThrow('Invalid JSON');
  });

  it('rejects invalid schema', async () => {
    await expect(importData('{"foo":"bar"}', 'merge')).rejects.toThrow('Invalid data format');
  });

  it('imports valid data in merge mode', async () => {
    const validExport = JSON.stringify({
      version: 4,
      exportedAt: new Date().toISOString(),
      entries: [{
        title: 'Imported Movie',
        type: 'movie',
        status: 'watching',
        platform: 'Hulu',
        rating: 7,
        notes: '',
        dateAdded: new Date().toISOString(),
      }],
      platforms: [{ name: 'Hulu' }],
    });

    const result = await importData(validExport, 'merge');
    expect(result.entriesImported).toBe(1);
    expect(result.platformsImported).toBe(1);

    const entries = await db.entries.toArray();
    expect(entries).toHaveLength(1);
    expect(entries[0].title).toBe('Imported Movie');
  });

  it('merge mode skips duplicates', async () => {
    await db.entries.add({
      title: 'Existing Movie',
      type: 'movie',
      status: 'watching',
      platform: '',
      rating: 5,
      notes: '',
      dateAdded: new Date(),
      updatedAt: new Date(),
    });

    const json = JSON.stringify({
      version: 4,
      exportedAt: new Date().toISOString(),
      entries: [{
        title: 'Existing Movie',
        type: 'movie',
        status: 'completed',
        platform: '',
        rating: 9,
        notes: '',
        dateAdded: new Date().toISOString(),
      }],
      platforms: [],
    });

    const result = await importData(json, 'merge');
    expect(result.entriesImported).toBe(0);
    expect(result.errors.length).toBeGreaterThan(0);

    const entries = await db.entries.toArray();
    expect(entries).toHaveLength(1);
    expect(entries[0].rating).toBe(5); // original preserved
  });

  it('replace mode clears existing data', async () => {
    await db.entries.add({
      title: 'Old',
      type: 'movie',
      status: 'watching',
      platform: '',
      rating: 1,
      notes: '',
      dateAdded: new Date(),
      updatedAt: new Date(),
    });

    const json = JSON.stringify({
      version: 4,
      exportedAt: new Date().toISOString(),
      entries: [{
        title: 'New',
        type: 'series',
        status: 'completed',
        platform: '',
        rating: 10,
        notes: '',
        dateAdded: new Date().toISOString(),
      }],
      platforms: [],
    });

    const result = await importData(json, 'replace');
    expect(result.entriesImported).toBe(1);

    const entries = await db.entries.toArray();
    expect(entries).toHaveLength(1);
    expect(entries[0].title).toBe('New');
  });
});

// ─── Entry Service Tests ─────────────────────────────

describe('entry completedAt behavior', () => {
  beforeEach(async () => {
    await db.entries.clear();
  });

  it('sets completedAt when status is completed on create', async () => {
    const id = await createEntry({
      title: 'Done Movie',
      type: 'movie',
      status: 'completed',
      platform: '',
      rating: 5,
      notes: '',
    });
    const entry = await db.entries.get(id);
    expect(entry?.completedAt).toBeDefined();
  });

  it('sets completedAt when status transitions to completed', async () => {
    const id = await createEntry({
      title: 'In Progress',
      type: 'series',
      status: 'watching',
      platform: '',
      rating: 0,
      notes: '',
    });
    const before = await db.entries.get(id);
    expect(before?.completedAt).toBeUndefined();

    await updateEntry(id, { status: 'completed' });
    const after = await db.entries.get(id);
    expect(after?.completedAt).toBeInstanceOf(Date);
  });

  it('clears completedAt when status moves away from completed', async () => {
    const id = await createEntry({
      title: 'Re-watch',
      type: 'movie',
      status: 'completed',
      platform: '',
      rating: 0,
      notes: '',
    });
    await updateEntry(id, { status: 'watching' });
    const after = await db.entries.get(id);
    expect(after?.completedAt).toBeUndefined();
  });
});

// ─── Episode increment logic ──────────────────────────

describe('incrementEpisode', () => {
  beforeEach(async () => {
    await db.entries.clear();
  });

  it('+1 episode within a season', async () => {
    const id = await createEntry({
      title: 'S',
      type: 'series',
      status: 'watching',
      platform: '',
      rating: 0,
      notes: '',
      totalSeasons: 2,
      episodesPerSeason: 10,
      currentSeason: 1,
      currentEpisode: 3,
    });
    const r = await incrementEpisode(id);
    expect(r).toEqual({ completed: false, seasonChanged: false });
    const e = await db.entries.get(id);
    expect(e?.currentEpisode).toBe(4);
    expect(e?.currentSeason).toBe(1);
  });

  it('rolls over to next season when past last episode', async () => {
    const id = await createEntry({
      title: 'S',
      type: 'series',
      status: 'watching',
      platform: '',
      rating: 0,
      notes: '',
      totalSeasons: 3,
      episodesPerSeason: 10,
      currentSeason: 1,
      currentEpisode: 10,
    });
    const r = await incrementEpisode(id);
    expect(r.seasonChanged).toBe(true);
    expect(r.completed).toBe(false);
    const e = await db.entries.get(id);
    expect(e?.currentSeason).toBe(2);
    expect(e?.currentEpisode).toBe(1);
  });

  it('marks completed when finishing the last episode of the last season', async () => {
    const id = await createEntry({
      title: 'S',
      type: 'series',
      status: 'watching',
      platform: '',
      rating: 0,
      notes: '',
      totalSeasons: 2,
      episodesPerSeason: 5,
      currentSeason: 2,
      currentEpisode: 5,
    });
    const r = await incrementEpisode(id);
    expect(r.completed).toBe(true);
    const e = await db.entries.get(id);
    expect(e?.status).toBe('completed');
    expect(e?.completedAt).toBeInstanceOf(Date);
  });

  it('does nothing for movies', async () => {
    const id = await createEntry({
      title: 'M',
      type: 'movie',
      status: 'watching',
      platform: '',
      rating: 0,
      notes: '',
    });
    const r = await incrementEpisode(id);
    expect(r).toEqual({ completed: false, seasonChanged: false });
  });
});

// ─── Notification preferences ─────────────────────────

describe('notification preferences', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('defaults to all reminders on, inactiveDays = 0', () => {
    expect(areNotificationsEnabled()).toBe(true);
    const prefs = getReminderPrefs();
    expect(prefs.releaseDay).toBe(true);
    expect(prefs.dayBefore).toBe(true);
    expect(prefs.inactiveDays).toBe(0);
  });

  it('persists toggling notifications off', () => {
    setNotificationsEnabled(false);
    expect(areNotificationsEnabled()).toBe(false);
  });

  it('persists partial reminder pref updates', () => {
    setReminderPrefs({ releaseDay: false });
    const prefs = getReminderPrefs();
    expect(prefs.releaseDay).toBe(false);
    expect(prefs.dayBefore).toBe(true);

    setReminderPrefs({ inactiveDays: 7 });
    expect(getReminderPrefs().inactiveDays).toBe(7);
  });
});

// ─── Platform Service Tests ─────────────────────────────

describe('platform operations', () => {
  beforeEach(async () => {
    await db.entries.clear();
    await db.platforms.clear();
  });

  it('rename propagates to entries', async () => {
    const pid = await db.platforms.add({ name: 'OldName' });
    await db.entries.add({
      title: 'Test',
      type: 'movie',
      status: 'watching',
      platform: 'OldName',
      rating: 5,
      notes: '',
      dateAdded: new Date(),
      updatedAt: new Date(),
    });

    const { renamePlatform } = await import('@/services/platformsService');
    await renamePlatform(pid, 'NewName');

    const entries = await db.entries.toArray();
    expect(entries[0].platform).toBe('NewName');
    const platform = await db.platforms.get(pid);
    expect(platform?.name).toBe('NewName');
  });

  it('merge moves entries and deletes source', async () => {
    const srcId = await db.platforms.add({ name: 'Source' });
    const tgtId = await db.platforms.add({ name: 'Target' });
    await db.entries.add({
      title: 'Test',
      type: 'movie',
      status: 'watching',
      platform: 'Source',
      rating: 5,
      notes: '',
      dateAdded: new Date(),
      updatedAt: new Date(),
    });

    const { mergePlatforms } = await import('@/services/platformsService');
    await mergePlatforms(srcId, tgtId);

    const entries = await db.entries.toArray();
    expect(entries[0].platform).toBe('Target');
    const platforms = await db.platforms.toArray();
    expect(platforms).toHaveLength(1);
    expect(platforms[0].name).toBe('Target');
  });
});

// ─── Fuzzy search ─────────────────────────────────────

describe('fuzzySearchEntries', () => {
  const makeEntry = (overrides: Partial<Entry>): Entry => ({
    title: '',
    type: 'movie',
    status: 'watching',
    platform: '',
    rating: 0,
    notes: '',
    dateAdded: new Date(),
    updatedAt: new Date(),
    ...overrides,
  } as Entry);

  const entries: Entry[] = [
    makeEntry({ title: 'Inception', notes: 'dreams within dreams', platform: 'Netflix', tags: ['sci-fi'] }),
    makeEntry({ title: 'Interstellar', notes: 'space epic', platform: 'HBO', tags: ['sci-fi'] }),
    makeEntry({ title: 'The Godfather', notes: 'mafia classic', platform: 'Prime', tags: ['drama'] }),
  ];

  it('returns all entries for empty query', () => {
    expect(fuzzySearchEntries(entries, '')).toHaveLength(3);
    expect(fuzzySearchEntries(entries, '   ')).toHaveLength(3);
  });

  it('finds exact title match', () => {
    const result = fuzzySearchEntries(entries, 'Inception');
    expect(result[0].title).toBe('Inception');
  });

  it('is typo-tolerant', () => {
    const result = fuzzySearchEntries(entries, 'Intersteller'); // missing "a"
    expect(result[0]?.title).toBe('Interstellar');
  });

  it('matches notes', () => {
    const result = fuzzySearchEntries(entries, 'mafia');
    expect(result[0]?.title).toBe('The Godfather');
  });

  it('matches tags', () => {
    const result = fuzzySearchEntries(entries, 'drama');
    expect(result.some(e => e.title === 'The Godfather')).toBe(true);
  });

  it('returns empty for no match', () => {
    const result = fuzzySearchEntries(entries, 'zzzznothingzzz');
    expect(result).toHaveLength(0);
  });
});

// ─── Collections ──────────────────────────────────────

describe('collectionsService', () => {
  beforeEach(async () => {
    await db.collections.clear();
    await db.entries.clear();
  });

  it('creates a collection with trimmed name', async () => {
    const id = await createCollection({ name: '  Favorites  ' });
    const c = await db.collections.get(id);
    expect(c?.name).toBe('Favorites');
  });

  it('rejects empty name', async () => {
    await expect(createCollection({ name: '   ' })).rejects.toThrow(/required/i);
  });

  it('rejects duplicate name case-insensitively', async () => {
    await createCollection({ name: 'Favorites' });
    await expect(createCollection({ name: 'favorites' })).rejects.toThrow(/exists/i);
  });

  it('lists collections sorted by name', async () => {
    await createCollection({ name: 'Zeta' });
    await createCollection({ name: 'Alpha' });
    await createCollection({ name: 'Mike' });
    const list = await listCollections();
    expect(list.map(c => c.name)).toEqual(['Alpha', 'Mike', 'Zeta']);
  });

  it('rename updates the collection', async () => {
    const id = await createCollection({ name: 'Old' });
    await renameCollection(id, 'New');
    expect((await db.collections.get(id))?.name).toBe('New');
  });

  it('delete prunes collection id from entries', async () => {
    const cid = await createCollection({ name: 'Watchlist' });
    const otherCid = await createCollection({ name: 'Other' });
    await db.entries.add({
      title: 'A', type: 'movie', status: 'watching', platform: '',
      rating: 0, notes: '', dateAdded: new Date(), updatedAt: new Date(),
      collectionIds: [cid, otherCid],
    });

    await deleteCollection(cid);

    expect(await db.collections.get(cid)).toBeUndefined();
    const entries = await db.entries.toArray();
    expect(entries[0].collectionIds).toEqual([otherCid]);
  });

  it('countEntriesInCollection returns correct count', async () => {
    const cid = await createCollection({ name: 'Faves' });
    await db.entries.bulkAdd([
      { title: 'A', type: 'movie', status: 'watching', platform: '', rating: 0, notes: '', dateAdded: new Date(), updatedAt: new Date(), collectionIds: [cid] } as Entry,
      { title: 'B', type: 'movie', status: 'watching', platform: '', rating: 0, notes: '', dateAdded: new Date(), updatedAt: new Date(), collectionIds: [cid] } as Entry,
      { title: 'C', type: 'movie', status: 'watching', platform: '', rating: 0, notes: '', dateAdded: new Date(), updatedAt: new Date() } as Entry,
    ]);
    expect(await countEntriesInCollection(cid)).toBe(2);
  });
});

// ─── Bulk actions ─────────────────────────────────────

describe('bulk actions', () => {
  beforeEach(async () => {
    await db.entries.clear();
  });

  async function seed(): Promise<number[]> {
    const now = new Date();
    return await Promise.all([
      db.entries.add({ title: 'A', type: 'movie', status: 'watching', platform: 'Netflix', rating: 0, notes: '', dateAdded: now, updatedAt: now } as Entry),
      db.entries.add({ title: 'B', type: 'series', status: 'watching', platform: 'Netflix', rating: 0, notes: '', dateAdded: now, updatedAt: now } as Entry),
      db.entries.add({ title: 'C', type: 'movie', status: 'plan_to_watch', platform: 'Hulu', rating: 0, notes: '', dateAdded: now, updatedAt: now } as Entry),
    ]);
  }

  it('bulkUpdateStatus updates all and sets completedAt when completed', async () => {
    const ids = await seed();
    const count = await bulkUpdateStatus(ids, 'completed');
    expect(count).toBe(3);
    const entries = await db.entries.toArray();
    for (const e of entries) {
      expect(e.status).toBe('completed');
      expect(e.completedAt).toBeInstanceOf(Date);
    }
  });

  it('bulkUpdateStatus clears completedAt when moving away from completed', async () => {
    const ids = await seed();
    await bulkUpdateStatus(ids, 'completed');
    await bulkUpdateStatus(ids, 'watching');
    const entries = await db.entries.toArray();
    for (const e of entries) {
      expect(e.status).toBe('watching');
      expect(e.completedAt).toBeUndefined();
    }
  });

  it('bulkUpdatePlatform updates all', async () => {
    const ids = await seed();
    const count = await bulkUpdatePlatform(ids, 'Disney+');
    expect(count).toBe(3);
    const entries = await db.entries.toArray();
    expect(entries.every(e => e.platform === 'Disney+')).toBe(true);
  });

  it('bulkSoftDelete sets deletedAt on all', async () => {
    const ids = await seed();
    const count = await bulkSoftDelete(ids);
    expect(count).toBe(3);
    const entries = await db.entries.toArray();
    expect(entries.every(e => e.deletedAt instanceof Date)).toBe(true);
  });

  it('empty id list is a no-op', async () => {
    await seed();
    expect(await bulkUpdateStatus([], 'completed')).toBe(0);
    expect(await bulkUpdatePlatform([], 'X')).toBe(0);
    expect(await bulkSoftDelete([])).toBe(0);
    const entries = await db.entries.toArray();
    expect(entries.every(e => e.deletedAt === undefined)).toBe(true);
  });

  it('skips non-existent ids gracefully', async () => {
    const ids = await seed();
    const count = await bulkUpdateStatus([...ids, 99999], 'dropped');
    // Returns requested count even if some are missing — underlying update() no-ops.
    expect(count).toBe(ids.length + 1);
    const entries = await db.entries.toArray();
    expect(entries.every(e => e.status === 'dropped')).toBe(true);
  });
});
