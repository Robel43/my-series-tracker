import {TABLES} from './db.mjs';
import {validPosition} from './progress.mjs';
const isObject=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const validId=x=>typeof x==='string'&&x.length>0;
const dateOK=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
const fail=x=>{throw Error('Invalid PWA backup: '+x+'. No data changed.');};
export function inspectSnapshot(text){
  if(typeof text!=='string'||new TextEncoder().encode(text).length>100*1024*1024)fail('file size');
  let data;try{data=JSON.parse(text.replace(/^\uFEFF/,''))}catch{fail('JSON')}
  if(!isObject(data)||data.format!=='seriestracker-pwa-foundation'||data.version!==1||!isObject(data.tables)||!dateOK(data.exportedAt))fail('format or version');
  const tables=data.tables,maps={};
  for(const table of TABLES){
    const records=tables[table];if(!Array.isArray(records))fail(table);
    const index=new Map();for(const r of records){if(!isObject(r)||!validId(r.id)||index.has(r.id))fail(table+' IDs');index.set(r.id,r)}
    maps[table]=index;
  }
  const statuses=['plan_to_watch','watching','completed','dropped','on_hold'];
  for(const t of tables.entries){
    if(typeof t.title!=='string'||!t.title.trim()||!['series','movie'].includes(t.type)||!statuses.includes(t.status))fail('title');
    if(t.watchCycle!=null&&(!Number.isInteger(t.watchCycle)||t.watchCycle<0||t.watchCycle>10000))fail('viewing session');
    if(t.watchCycle>0&&t.type==='series'&&!validPosition(t.trackingPosition))fail('rewatch progress');
    if(t.trackingPosition!=null&&(t.type!=='series'||!validPosition(t.trackingPosition)))fail('tracking position');
    if(t.rating!=null&&(typeof t.rating!=='number'||!Number.isFinite(t.rating)||t.rating<0||t.rating>10))fail('rating');
    if(!dateOK(t.dateAdded)||t.collectionIds!=null&&(!Array.isArray(t.collectionIds)||t.collectionIds.some(id=>!maps.collections.has(id))))fail('title reference');
    if(t.tags!=null&&(!Array.isArray(t.tags)||t.tags.some(x=>typeof x!=='string')))fail('tags');
  }
  for(const c of [...tables.platforms,...tables.collections])if(typeof c.name!=='string'||!c.name.trim())fail('collection/platform name');
  const seasonKeys=new Set(),episodeKeys=new Set();
  for(const s of tables.seasons){
    const key=s.entryId+':'+s.number;
    if(maps.entries.get(s.entryId)?.type!=='series'||!Number.isInteger(s.number)||s.number<1||!Number.isInteger(s.episodeCount)||s.episodeCount<1||seasonKeys.has(key))fail('season');
    seasonKeys.add(key);
  }
  for(const e of tables.episodes){
    const s=maps.seasons.get(e.seasonId),key=e.seasonId+':'+e.number;
    if(!s||s.entryId!==e.entryId||s.number!==e.seasonNumber||!Number.isInteger(e.number)||e.number<1||e.number>s.episodeCount||episodeKeys.has(key)||e.airDate!=null&&!dateOK(e.airDate))fail('episode');
    episodeKeys.add(key);
  }
  const watched=new Set();
  for(const event of tables.viewingEvents){
    const t=maps.entries.get(event.entryId),episode=maps.episodes.get(event.episodeId);
    const cycle=event.watchCycle??0,key=event.entryId+':'+cycle+':'+(event.episodeId??'movie');
    if(!Number.isInteger(cycle)||cycle<0||cycle>(t?.watchCycle??0))fail('viewing session');
    if(!t||!dateOK(event.watchedAt)||!Number.isInteger(event.sequence)||event.sequence<1||watched.has(key)||t.type==='series'&&episode?.entryId!==t.id||t.type==='movie'&&event.episodeId!=null)fail('watch history');
    watched.add(key);
  }
  for(const m of tables.migrations)if(typeof m.originalText!=='string'||!dateOK(m.importedAt))fail('original migration');
  return {originalText:text,tables,summary:{entries:tables.entries.length,movies:tables.entries.filter(t=>t.type==='movie').length,series:tables.entries.filter(t=>t.type==='series').length,platforms:tables.platforms.length,collections:tables.collections.length,events:tables.viewingEvents.length}};
}
export async function restoreSnapshot(db,text){
  const plan=inspectSnapshot(text);
  return db.transaction('rw',TABLES.map(n=>db.table(n)),async()=>{
    for(const n of TABLES)if(await db.table(n).count())throw Error('This library is not empty. Snapshot restore cannot replace or merge existing records.');
    for(const n of TABLES)if(plan.tables[n].length)await db.table(n).bulkAdd(plan.tables[n]);
    return plan.summary;
  });
}
