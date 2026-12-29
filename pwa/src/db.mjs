import Dexie from 'dexie';
import { inspectLegacyBackup } from './migration.mjs';

export function createDatabase(name = 'SeriesTrackerPWA') {
  const db = new Dexie(name);
  // Never reuse the existing Capacitor database name or automatically copy
  // data between origins. All imports are explicit and transactional.
  db.version(1).stores({
    entries: '&id,type,status,updatedAt,platform,deletedAt,*collectionIds',
    platforms: '&id,name',
    collections: '&id,name',
    seasons: '&id,entryId,[entryId+number]',
    episodes: '&id,entryId,seasonId,[seasonId+number],airDate',
    viewingEvents: '&id,entryId,episodeId,watchedAt',
    settings: '&id',
    migrations: '&id,importedAt'
  });
  return db;
}

export const db = createDatabase();
export const TABLES = ['entries','platforms','collections','seasons','episodes','viewingEvents','settings','migrations'];

export async function importLegacyBackup(target, originalText) {
  // Revalidate the original bytes rather than trusting mutable preview data.
  const plan = await inspectLegacyBackup(originalText);
  return target.transaction('rw', TABLES.map(n => target.table(n)), async () => {
    const prior = await target.table('migrations').get(plan.fingerprint);
    if (prior) return { alreadyImported: true, summary: prior.summary };
    for (const table of TABLES) {
      if (await target.table(table).count()) throw new Error('This library is not empty. Phase 1 does not merge or replace records; export your current library before proceeding in a later release.');
    }
    await target.table('entries').bulkAdd(plan.entries);
    await target.table('platforms').bulkAdd(plan.platforms);
    await target.table('collections').bulkAdd(plan.collections);
    await target.table('migrations').add({
      id: plan.fingerprint, importedAt: new Date().toISOString(), summary: plan.summary,
      warnings: plan.warnings, originalText: plan.originalText
    });
    // Legacy counters remain exact; no individual watched episodes, watch
    // dates, or season episode counts are fabricated. Tables await the
    // approved Phase 3 tracker and metadata.
    return { alreadyImported: false, summary: plan.summary };
  });
}

export async function readLocalSnapshot(target = db) {
  const tables = TABLES.map(n => target.table(n));
  return target.transaction('r', tables, async () => {
    const out = {};
    for (const name of TABLES) out[name] = await target.table(name).toArray();
    return out;
  });
}

export async function exportFoundation(target = db) {
  const tables = await readLocalSnapshot(target);
  return JSON.stringify({ format: 'seriestracker-pwa-foundation', version: 1, exportedAt: new Date().toISOString(), tables }, null, 2);
}

export async function getOriginalBackup(target = db) {
  const migrations = await target.table('migrations').toArray();
  return migrations[0]?.originalText ?? null;
}
