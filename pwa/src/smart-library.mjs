// Derived states and virtual collections never modify personal status or prior watch history.
import {dayKey,validDateKey} from './library-tools.mjs';
import {atOrBefore,currentPosition,validPosition} from './progress.mjs';
const compare=(a,b)=>a.seasonNumber-b.seasonNumber||a.number-b.number;
export const cycleOf=t=>Number.isSafeInteger(t.watchCycle)&&t.watchCycle>=0?t.watchCycle:0;
export const eventCycle=e=>Number.isSafeInteger(e.watchCycle)&&e.watchCycle>=0?e.watchCycle:0;
export const cycleEvents=(title,events)=>events.filter(e=>eventCycle(e)===cycleOf(title));
export function countdown(date,today=dayKey()){
 if(!validDateKey(date)||!validDateKey(today))return null;
 const days=Math.round((Date.parse(date)-Date.parse(today))/86400000);
 return days<0?null:days===0?'Today':days===1?'Tomorrow':days+' days';
}
export function releaseState(title,episodes,events,today=dayKey()){
 const watchedIds=new Set(cycleEvents(title,events).map(e=>e.episodeId));
 const position=currentPosition(title,episodes,cycleEvents(title,events));
 const watched=e=>validPosition(title.trackingPosition)?atOrBefore(e,title.trackingPosition):watchedIds.has(e.id)||e.watchedBeforeTracking===true;
 const ordered=[...episodes].sort(compare),unwatched=ordered.filter(e=>!watched(e));
 const released=e=>validDateKey(e.airDate)?e.airDate<=today:e.released===true;
 const upcoming=unwatched.filter(e=>validDateKey(e.airDate)&&e.airDate>=today).sort((a,b)=>a.airDate.localeCompare(b.airDate)||compare(a,b))[0]??null;
 const available=unwatched.find(released)??null;
 const watchedCount=ordered.length-unwatched.length;
 const last=ordered.filter(watched).at(-1);
 const lastSeason=last?.seasonNumber??(position.episode>0?position.season:0);
 const finishedSeason=lastSeason>0&&ordered.some(e=>e.seasonNumber===lastSeason)&&!unwatched.some(e=>e.seasonNumber===lastSeason);
 const canReturn=['watching','completed','on_hold'].includes(title.status);
 // A return is only shown after a known earlier season was finished, with actual later-season evidence.
 const later=unwatched.find(e=>e.seasonNumber>lastSeason&&(released(e)||validDateKey(e.airDate)));
 const announced=(title.providerAnnouncedSeasons??[]).filter(s=>Number.isInteger(s.number)&&s.number>lastSeason).sort((a,b)=>a.number-b.number)[0];
 const returning=!!(canReturn&&finishedSeason&&(later||announced));
 const ended=['ended','cancelled','canceled'].includes(String(title.providerSeriesStatus??'').toLowerCase());
 let state='unknown',label='Release pending';
 if(available){state=returning?'returning':'available';label=returning?'New season available':'Next episode ready'}
 else if(returning){state='returning';label='New season announced'}
 else if(watchedCount>0&&unwatched.length===0&&ended){state='ended';label='Series ended'}
 else if(upcoming){state='waiting';label='Waiting for release'}
 else if(finishedSeason){state='season_completed';label='Season completed'}
 else if(watchedCount>0&&!available){state='caught_up';label='Caught up'}
 else if(title.type==='movie'&&validDateKey(title.nextReleaseDate)&&title.nextReleaseDate>=today){state='waiting';label='Upcoming release'}
 const date=upcoming?.airDate??(returning&&validDateKey(announced?.premiereDate)&&announced.premiereDate>=today?announced.premiereDate:null)??(validDateKey(title.nextReleaseDate)&&title.nextReleaseDate>=today&&!ordered.some(e=>e.airDate===title.nextReleaseDate)?title.nextReleaseDate:null);
 return {state,label,returning,available,upcoming,date,countdown:countdown(date,today),laterSeason:later?.seasonNumber??announced?.number??null,finishedSeason,watchedCount};
}
export const SMART_COLLECTIONS=[['unfinished','Unfinished'],['upcoming','Upcoming releases'],['rated','Highly rated (8+)'],['unwatched_movies','Unwatched movies'],['returning','Returning series'],['rewatching','Rewatching']];
export function inSmartCollection(title,key,episodes,events,today=dayKey()){
 if(!key)return true;
 if(key==='unfinished')return ['watching','on_hold'].includes(title.status);
 if(key==='rated')return typeof title.rating==='number'&&title.rating>=8;
 if(key==='unwatched_movies')return title.type==='movie'&&title.status!=='completed'&&!events.length&&cycleOf(title)===0;
 if(key==='rewatching')return cycleOf(title)>0&&title.status==='watching';
 const state=releaseState(title,episodes,events,today);
 if(key==='returning')return title.type==='series'&&state.returning;
 if(key==='upcoming')return !!state.date;
 return true;
}
export const SORT_OPTIONS=[['title','Title A–Z'],['recent_added','Recently added'],['recent_watched','Recently watched'],['release','Release year'],['rating','Highest rated']];
export function sortTitles(titles,sort,events){
 const latest=new Map();for(const e of events)if(!latest.has(e.entryId)||latest.get(e.entryId)<e.watchedAt)latest.set(e.entryId,e.watchedAt);
 const date=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))?Date.parse(x):-Infinity;
 const alpha=(a,b)=>a.title.localeCompare(b.title,undefined,{sensitivity:'base',numeric:true})||a.id.localeCompare(b.id);
 const metric=t=>sort==='recent_added'?date(t.dateAdded):sort==='recent_watched'?date(latest.get(t.id)):sort==='release'?date(t.premiereDate):sort==='rating'?(typeof t.rating==='number'?t.rating:-Infinity):0;
 return [...titles].sort((a,b)=>metric(b)-metric(a)||alpha(a,b));
}
const titleIdentity=raw=>{const t=String(raw??'').trim(),year=t.match(/\s*\((18\d{2}|19\d{2}|20\d{2})\)\s*$/);return {name:(year?t.slice(0,year.index):t).normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim(),year:year?.[1]??null}};
/** @param {any[]} titles @param {any} input @param {string|null} [excludeId] */
export function findDuplicate(titles,input,excludeId=null){
 const a=titleIdentity(input.title),year=a.year??input.premiereDate?.slice(0,4);
 return titles.find(t=>!t.deletedAt&&t.id!==excludeId&&t.type===input.type&&(
  input.metadataId!=null&&t.metadataId===input.metadataId&&t.metadataProvider===input.metadataProvider||
  (()=>{const b=titleIdentity(t.title),other=b.year??t.premiereDate?.slice(0,4);return !!a.name&&a.name===b.name&&(!year||!other||year===other)})()
 ))??null;
}
/** @param {any} db @param {string[]} ids @param {{status?:string,collectionId?:string,refresh?:boolean}} options */
export async function bulkLibrary(db,ids,{status,collectionId,refresh=false}){
 if(!Array.isArray(ids)||!ids.length||ids.length>10000)throw Error('Select titles first.');
 if(status!==undefined&&!['plan_to_watch','watching','on_hold','completed','dropped'].includes(status))throw Error('Invalid status.');
 return db.transaction('rw',db.table('entries'),db.table('collections'),async()=>{
  if(collectionId&&!await db.table('collections').get(collectionId))throw Error('Collection not found.');
  let count=0;for(const id of new Set(ids)){const t=await db.table('entries').get(id);if(!t||t.deletedAt)continue;const patch={};if(status)patch.status=status;if(collectionId)patch.collectionIds=[...new Set([...(t.collectionIds??[]),collectionId])];if(refresh)patch.metadataRetryAt=0;if(status||collectionId)patch.updatedAt=new Date().toISOString();await db.table('entries').update(id,patch);count++}
  return count;
 });
}
