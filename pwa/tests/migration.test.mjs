import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { inspectLegacyBackup } from '../src/migration.mjs';
import { createDatabase, importLegacyBackup, readLocalSnapshot, exportFoundation, getOriginalBackup } from '../src/db.mjs';
const date = '2026-12-15T12:00:00.000Z';
const backup = { version: 4, exportedAt: date, platforms: [{ name: 'Synthetic platform' }], entries: [
  { title: 'QA example series', type: 'series', status: 'watching', platform: 'Synthetic platform', rating: 8, notes: 'አማርኛ — Q,A', tags: ['Sci-Fi'], dateAdded: date, updatedAt: date, completedAt: null, nextReleaseDate: null, totalSeasons: 2, currentSeason: 2, currentEpisode: 3, episodesPerSeason: 6, unknownLegacyField: { keep: true } },
  { title: 'QA example movie', type: 'movie', status: 'completed', platform: 'Synthetic platform', rating: 9, notes: '', tags: [], dateAdded: date, updatedAt: date, completedAt: date, nextReleaseDate: null }
] };
const serialized = JSON.stringify(backup, null, 2);
const withDb = async fn => {
  const target = createDatabase('seriestracker-tests-' + crypto.randomUUID());
  try { await fn(target); } finally { await target.delete(); }
};
test('v4 preview preserves every source field, actual status, platform and legacy progress', async () => {
  const p = await inspectLegacyBackup(serialized);
  assert.equal(p.summary.entries, 2);
  assert.equal(p.summary.series, 1);
  assert.equal(p.summary.movies, 1);
  assert.deepEqual(p.entries.map(e => e.sourceRecord), backup.entries);
  assert.deepEqual(p.platforms.map(e => e.sourceRecord), backup.platforms);
  assert.equal(p.entries[0].legacyProgress.currentEpisode, 3);
  assert.equal(p.entries[0].progressOrigin, 'legacy-summary');
  assert.equal(p.originalText, serialized);
});
test('full backup with collections, unknown references, reminder fields and artwork retains original values', async () => {
  const b = structuredClone(backup); b.version = 5;
  b.collections = [{ id: 6, name: 'Synthetic collection', color: 'teal' }];
  Object.assign(b.entries[0], { collectionIds: [6, 8], reminderWeekday: 3, reminderHour: 19, pinned: true, coverArt: 'data:image/png;base64,AAAA', deletedAt: date });
  const p = await inspectLegacyBackup(JSON.stringify(b));
  assert.equal(p.collections.length, 2);
  assert.equal(p.collections[1].unresolved, true);
  assert.deepEqual(p.entries[0].collectionIds, p.collections.map(c => c.id));
  assert.deepEqual(p.entries[0].sourceRecord, b.entries[0]);
  assert.equal(p.entries[0].reminderHour,19);
  assert.equal(p.summary.trashed,1);
});
test('invalid JSON, schema, version, field/date and oversized progress are rejected or explicitly preserved', async () => {
  await assert.rejects(inspectLegacyBackup('{'));
  for (const mutate of [b => b.version = 99, b => b.entries[0].dateAdded='invalid', b => b.entries[0].rating=11, b => b.entries[0].currentEpisode=-1, b => b.entries[0].status='unknown']) {
    const b = structuredClone(backup); mutate(b); await assert.rejects(inspectLegacyBackup(JSON.stringify(b)));
  }
  const b=structuredClone(backup); b.entries[0].currentEpisode=12;
  const p=await inspectLegacyBackup(JSON.stringify(b));assert.equal(p.entries[0].legacyProgress.currentEpisode,12);assert.ok(p.warnings.some(w=>w.includes('outside')));
});
test('original source bytes and records rescued into isolated IndexedDB; no synthetic viewing events', async () => withDb(async target => {
  const r = await importLegacyBackup(target, serialized);
  assert.equal(r.alreadyImported, false);
  const persisted = await readLocalSnapshot(target);
  assert.deepEqual(persisted.entries.map(e => e.sourceRecord), backup.entries);
  assert.deepEqual(persisted.platforms.map(e => e.sourceRecord), backup.platforms);
  assert.equal(persisted.seasons.length, 0);
  assert.equal(persisted.episodes.length, 0);
  assert.equal(persisted.viewingEvents.length, 0);
  assert.equal(await getOriginalBackup(target), serialized);
  assert.equal(JSON.parse(await exportFoundation(target)).tables.migrations[0].originalText, serialized);
}));
test('identical imports are idempotent; different imports cannot overwrite a nonempty library', async () => withDb(async target => {
  await importLegacyBackup(target, serialized);
  assert.equal((await importLegacyBackup(target, serialized)).alreadyImported,true);
  const before = await readLocalSnapshot(target);
  const b = structuredClone(backup); b.entries[0].notes='different';
  await assert.rejects(importLegacyBackup(target, JSON.stringify(b)),/not empty/);
  assert.deepEqual(await readLocalSnapshot(target),before);
}));
test('bad backup does not create partial records', async () => withDb(async target => {
  const b=structuredClone(backup); b.entries[1].dateAdded='bad';
  await assert.rejects(importLegacyBackup(target, JSON.stringify(b)));
  assert.equal(await target.table('entries').count(),0);
  assert.equal(await target.table('platforms').count(),0);
}));
test('separate native app database is untouched; migration is isolated and reopenable', async () => withDb(async target => {
  const native = createDatabase('legacy-install-' + crypto.randomUUID());
  try {
    await native.table('entries').add({id:'native-only',title:'Native record'});
    await importLegacyBackup(target, serialized);
    target.close(); await target.open();
    assert.equal(await target.table('entries').count(),2);
    assert.deepEqual(await native.table('entries').toArray(),[{id:'native-only',title:'Native record'}]);
  } finally { await native.delete(); }
}));
test('concurrent imports of the exact file serialize without duplicates', async () => withDb(async target => {
  const results=await Promise.all([importLegacyBackup(target,serialized),importLegacyBackup(target,serialized)]);
  assert.equal(results.filter(x=>x.alreadyImported).length,1);
  assert.equal(await target.table('entries').count(),2);
}));
