import {atOrBefore,validPosition,currentPosition} from './progress.mjs';
import {cycleOf,eventCycle,cycleEvents,findDuplicate} from './smart-library.mjs';
import {extraFields,validateExtra,editLibraryTitle,validDateKey,dayKey,episodeMetadataPatch} from './library-tools.mjs';
// Explicit local tracking. Imported summary counters are never used to invent dated views.
const types = new Set(['movie', 'series']);
const statuses = new Set(['plan_to_watch', 'watching', 'completed', 'dropped', 'on_hold']);
const int = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
export function formatRating(rating) {
  return typeof rating === 'number' && Number.isFinite(rating) && rating >= 0 && rating <= 10 ? String(rating) + '/10' : 'Not rated';
}
export function validateManual(input) {
  validateExtra(input);
  if (!types.has(input.type) || typeof input.title !== 'string' || !input.title.trim() || input.title.trim().length > 300) throw Error('Enter a valid title.');
  if (!statuses.has(input.status)) throw Error('Choose a valid status.');
  if (input.rating != null && (typeof input.rating !== 'number' || !Number.isFinite(input.rating) || input.rating < 0 || input.rating > 10)) throw Error('Rating must be between 0 and 10.');
  if (input.type === 'series' && input.seasons!==undefined) {
    if (!Array.isArray(input.seasons) || !int(input.seasons.length, 1, 100)) throw Error('Enter between 1 and 100 seasons.');
    let count = 0;
    for (const season of input.seasons) {
      if (!int(season.count, 1, 500) || !int(season.released, 0, season.count)) throw Error('Each season needs an episode count (1–500) and a released count from 0 to the total.');
      count += season.count;
    }
    if (count > 5000) throw Error('Enter at most 5,000 episodes at a time.');
  }
}
/** @param {any[]} episodes @param {any[]} events @param {number} [now] @param {{season:number,episode:number}|null} [position] */
export function getNextEpisode(episodes, events, now = Date.now(), position = null) {
  const done = new Set(events.map(e => e.episodeId));
  return [...episodes].sort((a,b) => a.seasonNumber-b.seasonNumber || a.number-b.number).find(e => (validPosition(position)?!atOrBefore(e,position):!done.has(e.id) && !e.watchedBeforeTracking) && (e.airDate && Number.isFinite(Date.parse(e.airDate)) ? (validDateKey(e.airDate)?e.airDate<=dayKey(new Date(now)):Date.parse(e.airDate)<=now) : e.released===true)) || null;
}
export function latestWatch(events) {
  return [...events].sort((a,b) => (b.sequence ?? 0)-(a.sequence ?? 0) || b.watchedAt.localeCompare(a.watchedAt) || b.id.localeCompare(a.id))[0] || null;
}
export async function addManualTitle(db, input) {
  validateManual(input);
  const now = new Date().toISOString(), id = crypto.randomUUID();
  const entry = {id, title:input.title.trim(), type:input.type, status:input.status, rating:input.rating ?? null, platform:input.platform?.trim() ?? '', notes:input.notes?.trim() ?? '', tags:[], collectionIds:[], dateAdded:now, updatedAt:now, progressOrigin:'explicit-tracking', ...(input.allowDuplicate?{separateVersion:true}:{}), ...extraFields(input)};
  const seasons = [], episodes = [];
  const metadata=new Map((input.episodeMetadata??[]).map(e=>[e.season+':'+e.number,e]));
  if (entry.type === 'series') (input.seasons??[]).forEach((s,i) => {
    const seasonId = crypto.randomUUID(), number = i+1;
    seasons.push({id:seasonId, entryId:id, number, episodeCount:s.count});
    for(let n=1;n<=s.count;n++) episodes.push({id:crypto.randomUUID(),entryId:id,seasonId,seasonNumber:number,number:n,released:n<=s.released,airDate:null,...episodeMetadataPatch(metadata.get(number+':'+n),null)});
  });
  await db.transaction('rw',db.table('entries'),db.table('seasons'),db.table('episodes'),db.table('collections'),async()=>{
    if(input.collectionIds?.length&&(await db.table('collections').bulkGet(input.collectionIds)).some(c=>!c))throw Error('Collection not found.');
    const duplicate=findDuplicate(await db.table('entries').toArray(),input);if(duplicate&&!input.allowDuplicate)throw Error('This title is already in your library. Open it or confirm a different version.');
    await db.table('entries').add(entry);
    await db.table('seasons').bulkAdd(seasons);
    await db.table('episodes').bulkAdd(episodes);
  });
  return id;
}
export const editTitle=(db,id,input)=>editLibraryTitle(db,id,input,validateManual);
export async function updateRating(db, id, rating) {
  if (rating !== null && (typeof rating !== 'number' || !Number.isFinite(rating) || rating < 0 || rating > 10)) throw Error('Rating must be between 0 and 10.');
  await db.table('entries').update(id,{rating});
}
/** @param {any} db @param {string} id @param {string|null} expectedEpisodeId */
export async function markWatched(db, id, expectedEpisodeId = null) {
  return db.transaction('rw',db.table('entries'),db.table('episodes'),db.table('viewingEvents'),async()=>{
    const entry = await db.table('entries').get(id);
    if (!entry || entry.deletedAt) throw Error('Title not found.');
    const allEvents = await db.table('viewingEvents').where('entryId').equals(id).toArray();
    const events=cycleEvents(entry,allEvents),cycle=cycleOf(entry);
    let episode = null;
    if (entry.type==='series') {
      const episodes = await db.table('episodes').where('entryId').equals(id).toArray();
      episode = getNextEpisode(episodes, events, Date.now(), entry.trackingPosition??null);
      if (!episode || episode.id !== expectedEpisodeId) throw Error('The next episode changed or is not confirmed released. Refresh and try again.');
    } else if (entry.status==='completed') throw Error('This movie is already marked watched.');
    else if(events.length){await db.table('entries').update(id,{status:'completed',updatedAt:new Date().toISOString()});return null;}
    const now = new Date().toISOString();
    const sequence = (latestWatch(allEvents)?.sequence ?? 0)+1;
    // Moving a corrected cursor through an already recorded episode never duplicates history.
    if(episode&&validPosition(entry.trackingPosition)&&events.some(e=>e.episodeId===episode.id)){
      await db.table('entries').update(id,{trackingPosition:{season:episode.seasonNumber,episode:episode.number},status:'watching',updatedAt:now});return null;
    }
    const event = {id:crypto.randomUUID(), entryId:id, episodeId:episode?.id ?? null, seasonNumber:episode?.seasonNumber ?? null, episodeNumber:episode?.number ?? null, watchedAt:now, sequence, previousStatus:entry.status,...(cycle>0?{watchCycle:cycle}:{}), previousCompletedAt:entry.completedAt ?? null,...(episode&&validPosition(entry.trackingPosition)?{previousPosition:entry.trackingPosition}:{})};
    await db.table('viewingEvents').add(event);
    await db.table('entries').update(id,{status:entry.type==='movie'?'completed':'watching',completedAt:entry.type==='movie'?now:entry.completedAt??null,...(episode&&validPosition(entry.trackingPosition)?{trackingPosition:{season:episode.seasonNumber,episode:episode.number}}:{}),updatedAt:now});
    return event.id;
  });
}
export async function undoLatestWatch(db, id, eventId) {
  return db.transaction('rw',db.table('entries'),db.table('viewingEvents'),async()=>{
    const latest = latestWatch(await db.table('viewingEvents').where('entryId').equals(id).toArray());
    if (!latest || latest.id!==eventId) throw Error('Only the latest watch event can be undone.');
    const entry = await db.table('entries').get(id);
    if (!entry || entry.deletedAt) throw Error('Title not found.');
    if(eventCycle(latest)!==cycleOf(entry))throw Error('Previous viewing sessions are preserved.');
    await db.table('viewingEvents').delete(eventId);
    const expectedStatus=entry.type==='movie'?'completed':'watching';
    const restoreStatus=entry.status===expectedStatus;
    await db.table('entries').update(id,{...(restoreStatus?{status:latest.previousStatus,completedAt:latest.previousCompletedAt}:{}),...(latest.previousPosition&&entry.trackingPosition?.season===latest.seasonNumber&&entry.trackingPosition?.episode===latest.episodeNumber?{trackingPosition:latest.previousPosition}:{}),updatedAt:new Date().toISOString()});
  });
}

// Start a fresh viewing pass without removing any dated events or overwriting imported progress.
export async function startRewatch(db,id){
 return db.transaction('rw',db.table('entries'),db.table('episodes'),db.table('viewingEvents'),async()=>{
  const entry=await db.table('entries').get(id);if(!entry||entry.deletedAt)throw Error('Title not found.');
  const history=await db.table('viewingEvents').where('entryId').equals(id).toArray();
  const active=cycleEvents(entry,history),episodes=await db.table('episodes').where('entryId').equals(id).toArray();
  const pos=currentPosition(entry,episodes,active);
  if(entry.status!=='completed'&&!active.length&&!(entry.type==='series'&&(pos.season>1||pos.episode>0)))throw Error('There is no current viewing progress to restart.');
  const oldCycle=cycleOf(entry);if(oldCycle>=10000)throw Error('Too many viewing sessions.');
  const now=new Date().toISOString();
  const previous={cycle:oldCycle,status:entry.status,completedAt:entry.completedAt??null,position:entry.type==='series'?pos:null,restartedAt:now};
  await db.table('entries').update(id,{watchCycle:oldCycle+1,rewatchHistory:[...(entry.rewatchHistory??[]),previous],status:'watching',completedAt:null,...(entry.type==='series'?{trackingPosition:{season:1,episode:0}}:{}),updatedAt:now});
 });
}
