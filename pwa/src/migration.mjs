// Pure, offline migration. This module never reads browser storage or calls the network.
const TYPES = new Set(['movie', 'series']);
const STATUSES = new Set(['plan_to_watch', 'watching', 'completed', 'dropped', 'on_hold']);
const integerFields = ['totalSeasons', 'currentSeason', 'currentEpisode', 'episodesPerSeason'];
const dateFields = ['dateAdded', 'updatedAt', 'completedAt', 'nextReleaseDate', 'deletedAt'];
const optionalStrings = ['coverArt', 'colorTag'];
const object = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const defined = (x) => x !== null && x !== undefined;
const fail = (field) => { throw new Error('Invalid backup field: ' + field + '. No records were changed.'); };
const dateOK = (v) => typeof v === 'string' && v.length > 0 && Number.isFinite(Date.parse(v));
const identity = (x) => typeof x === 'string' && x.trim() !== '' || Number.isSafeInteger(x);
const clone = (x) => structuredClone(x);
export const MIGRATION_LIMIT = 100 * 1024 * 1024;

export async function inspectLegacyBackup(text) {
  if (typeof text !== 'string' || new TextEncoder().encode(text).length > MIGRATION_LIMIT) fail('file size');
  let data;
  try { data = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { fail('JSON'); }
  if (!object(data) || !Number.isInteger(data.version) || data.version < 1 || data.version > 6) fail('unsupported version');
  if (!Array.isArray(data.entries) || !Array.isArray(data.platforms)) fail('entries/platforms');
  if (defined(data.exportedAt) && !dateOK(data.exportedAt)) fail('exportedAt');
  if (defined(data.collections) && !Array.isArray(data.collections)) fail('collections');
  const warnings = [];
  const referencedCollections = new Map();
  for (const [i, entry] of data.entries.entries()) {
    const path = 'entries[' + i + ']';
    if (!object(entry)) fail(path);
    if (typeof entry.title !== 'string' || !entry.title.trim()) fail(path + '.title');
    if (!TYPES.has(entry.type)) fail(path + '.type');
    if (!STATUSES.has(entry.status)) fail(path + '.status');
    for (const field of ['platform', 'notes']) if (defined(entry[field]) && typeof entry[field] !== 'string') fail(path + '.' + field);
    if (defined(entry.rating) && (typeof entry.rating !== 'number' || !Number.isFinite(entry.rating) || entry.rating < 0 || entry.rating > 10)) fail(path + '.rating');
    if (!dateOK(entry.dateAdded)) fail(path + '.dateAdded');
    for (const field of dateFields.slice(1)) if (defined(entry[field]) && entry[field] !== '' && !dateOK(entry[field])) fail(path + '.' + field);
    for (const field of integerFields) if (defined(entry[field]) && (!Number.isSafeInteger(entry[field]) || entry[field] < 0)) fail(path + '.' + field);
    if (defined(entry.tags) && (!Array.isArray(entry.tags) || entry.tags.some(t => typeof t !== 'string'))) fail(path + '.tags');
    for (const field of optionalStrings) if (defined(entry[field]) && typeof entry[field] !== 'string') fail(path + '.' + field);
    if (defined(entry.pinned) && typeof entry.pinned !== 'boolean') fail(path + '.pinned');
    if (defined(entry.reminderWeekday) && (!Number.isInteger(entry.reminderWeekday) || entry.reminderWeekday < 0 || entry.reminderWeekday > 6)) fail(path + '.reminderWeekday');
    if (defined(entry.reminderHour) && (!Number.isInteger(entry.reminderHour) || entry.reminderHour < 0 || entry.reminderHour > 23)) fail(path + '.reminderHour');
    if (defined(entry.collectionIds)) {
      if (!Array.isArray(entry.collectionIds) || entry.collectionIds.some(id => !identity(id))) fail(path + '.collectionIds');
      for (const ref of entry.collectionIds) referencedCollections.set(String(ref), ref);
    }
    if (entry.currentSeason > entry.totalSeasons && entry.totalSeasons > 0 || entry.currentEpisode > entry.episodesPerSeason && entry.episodesPerSeason > 0) {
      warnings.push('Legacy progress outside the fixed-length estimate at entry ' + (i + 1) + '; kept unchanged.');
    }
  }
  for (const [i, platform] of data.platforms.entries()) {
    if (!object(platform) || typeof platform.name !== 'string' || !platform.name.trim()) fail('platforms[' + i + ']');
  }
  const knownCollections = new Map();
  for (const [i, c] of (data.collections ?? []).entries()) {
    if (!object(c) || !identity(c.id) || typeof c.name !== 'string' || !c.name.trim() || knownCollections.has(String(c.id))) fail('collections[' + i + ']');
    knownCollections.set(String(c.id), c);
  }
  const missingCollections = [...referencedCollections].filter(([key]) => !knownCollections.has(key));
  if (missingCollections.length) warnings.push(missingCollections.length + ' referenced collection name(s) were not exported; labelled unresolved (membership preserved).');
  if (!data.collections) warnings.push('This backup does not include the collection catalogue. No missing collection names can be inferred.');
  if (!data.entries.some(e => 'reminderWeekday' in e || 'reminderHour' in e)) warnings.push('No weekly reminder fields are included in this backup.');
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  const fingerprint = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
  const prefix = 'legacy:' + fingerprint + ':';
  const collectionId = ref => prefix + 'collection:' + encodeURIComponent(String(ref));
  const collections = [...knownCollections.values()].map(c => ({
    ...clone(c), id: collectionId(c.id), legacyId: c.id, unresolved: false, sourceRecord: clone(c)
  }));
  for (const [_, ref] of missingCollections) collections.push({
    id: collectionId(ref), name: 'Unidentified collection (' + ref + ')', legacyId: ref, unresolved: true
  });
  const entries = data.entries.map((source, index) => {
    const e = clone(source);
    return {
      ...e, id: prefix + 'entry:' + index,
      platform: source.platform ?? '', rating: source.rating ?? 0, notes: source.notes ?? '',
      tags: clone(source.tags ?? []), collectionIds: (source.collectionIds ?? []).map(collectionId),
      // Old progress is a summary, not proof of individual episode watch dates.
      legacyProgress: source.type === 'series' ? Object.fromEntries(integerFields.filter(f => f in source).map(f => [f, source[f]])) : null,
      progressOrigin: 'legacy-summary', sourceRecord: clone(source)
    };
  });
  const platforms = data.platforms.map((p, i) => ({ ...clone(p), id: prefix + 'platform:' + i, sourceRecord: clone(p) }));
  const statusCounts = Object.fromEntries([...STATUSES].map(s => [s, entries.filter(e => e.status === s).length]));
  const summary = {
    version: data.version, entries: entries.length, movies: entries.filter(e => e.type === 'movie').length,
    series: entries.filter(e => e.type === 'series').length, platforms: platforms.length,
    collections: collections.length, unresolvedCollections: missingCollections.length,
    reminderEntries: entries.filter(e => defined(e.reminderWeekday)).length,
    statusCounts, trashed: entries.filter(e => !!e.deletedAt).length
  };
  return { fingerprint, summary, warnings, entries, platforms, collections, originalText: text };
}
