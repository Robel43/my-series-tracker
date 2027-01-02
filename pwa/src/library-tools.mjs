import {atOrBefore,validPosition} from './progress.mjs';
import {findDuplicate} from './smart-library.mjs';
// Local-only library operations. No original source records or dated watch history are rewritten.
const integer=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
export const validDateKey=value=>{
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const d=new Date(value+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===value;
};
/** @param {string|Date} value @returns {string} */
export const dayKey=(value=new Date())=>{
  if(typeof value==='string'&&validDateKey(value))return value;
  const d=new Date(value);
  if(!Number.isFinite(+d))return '';
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
};
export const monthStart=(value,offset=0)=>{const d=new Date(value);return new Date(d.getFullYear(),d.getMonth()+offset,1,12)};
/** @param {string|Date} value @param {Intl.DateTimeFormatOptions} [options] */
export const dateLabel=(value,options={day:'numeric',month:'short',year:'numeric'})=>{
  if(!value)return 'Unknown';
  const d=validDateKey(value)?new Date(value+'T12:00:00'):new Date(value);
  return Number.isFinite(+d)?d.toLocaleDateString(undefined,options):'Unknown';
};
/** @param {any[]} episodes @param {any[]} events @param {{season:number,episode:number}|null} [position] */
export function progressOf(episodes,events,position=null){
  const ids=new Set(events.map(e=>e.episodeId));
  return {watched:episodes.filter(e=>validPosition(position)?atOrBefore(e,position):e.watchedBeforeTracking===true||ids.has(e.id)).length,total:episodes.length};
}
export function releaseItems(titles,episodes){
  const ids=new Map(titles.map(t=>[t.id,t]));
  const individual=episodes.filter(e=>ids.has(e.entryId)&&dayKey(e.airDate||'')).map(e=>({key:e.id,title:ids.get(e.entryId),date:dayKey(e.airDate),episode:e}));
  const other=titles.filter(t=>t.nextReleaseDate&&dayKey(t.nextReleaseDate)&&!individual.some(e=>e.title.id===t.id&&e.date===dayKey(t.nextReleaseDate))).map(t=>({key:t.id+'-release',title:t,date:dayKey(t.nextReleaseDate),episode:null}));
  return [...individual,...other].sort((a,b)=>a.date.localeCompare(b.date)||a.title.title.localeCompare(b.title.title));
}
export function viewingStats(titles,events,month){
  const byId=new Map(titles.map(t=>[t.id,t])),key=dayKey(month).slice(0,7), days=new Date(month.getFullYear(),month.getMonth()+1,0).getDate(), activity=Array(days).fill(0);
  const records=events.filter(e=>byId.has(e.entryId)&&dayKey(e.watchedAt).startsWith(key)).sort((a,b)=>b.watchedAt.localeCompare(a.watchedAt));
  const genres=new Map();let runtime=0,knownRuntime=0, movies=0;
  for(const e of records){
    const t=byId.get(e.entryId);activity[Number(dayKey(e.watchedAt).slice(-2))-1]++;
    if(!e.episodeId)movies++;
    if(integer(t.runtimeMinutes,1,1440)){runtime+=t.runtimeMinutes;knownRuntime++;}
    for(const tag of new Set(t.tags??[]))if(typeof tag==='string'&&tag.trim())genres.set(tag,(genres.get(tag)??0)+1);
  }
  const rated=[...new Set(records.map(e=>e.entryId))].map(id=>byId.get(id)).filter(t=>typeof t.rating==='number'&&Number.isFinite(t.rating));
  const totalTags=[...genres.values()].reduce((a,b)=>a+b,0);
  return {records,movies,episodes:records.length-movies,runtime,knownRuntime,average:rated.length?rated.reduce((n,t)=>n+t.rating,0)/rated.length:null,activity,genres:[...genres].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,5).map(([name,count])=>({name,count,share:count/totalTags}))};
}
export function calendarFile(items){
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//SeriesTracker//Release Calendar//EN','CALSCALE:GREGORIAN'];
  const escape=v=>String(v).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
  const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
  for(const e of items.filter(e=>validDateKey(e.date))){
    const start=e.date.replace(/-/g,''),end=new Date(e.date+'T12:00:00Z');end.setUTCDate(end.getUTCDate()+1);
    lines.push('BEGIN:VEVENT','UID:'+encodeURIComponent(e.key)+'@seriestracker.local','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+start,'DTEND;VALUE=DATE:'+end.toISOString().slice(0,10).replace(/-/g,''),'SUMMARY:'+escape(e.title.title+(e.episode?' · S'+e.episode.seasonNumber+' E'+e.episode.number:'')),'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  // Fold UTF-8 lines at the RFC 5545 limit without splitting unicode code points.
  const encoder=new TextEncoder();
  return lines.map(line=>{let out='',part='',bytes=0;for(const ch of line){const n=encoder.encode(ch).length;if(bytes+n>75){out+=part+'\r\n';part=' ';bytes=1;}part+=ch;bytes+=n;}return out+part}).join('\r\n')+'\r\n';
}
export function validateExtra(input){
  if(input.franchise!==undefined&&(typeof input.franchise!=='string'||input.franchise.length>120))throw Error('Franchise name is too long.');
  if(input.trackingPosition!==undefined&&!validPosition(input.trackingPosition))throw Error('Invalid season or episode.');
  if(input.runtimeMinutes!=null&&!integer(input.runtimeMinutes,1,1440))throw Error('Runtime must be between 1 and 1440 minutes.');
  if(input.premiereDate!=null&&!validDateKey(input.premiereDate))throw Error('Choose a valid premiere date.');
  if(input.metadataId!=null&&(!integer(input.metadataId,1,999999999999)||!['tvmaze','tmdb','wikidata'].includes(input.metadataProvider??'tmdb')))throw Error('Invalid metadata source.');
  if(input.episodeMetadata!==undefined){if(!Array.isArray(input.episodeMetadata)||input.episodeMetadata.length>5000)throw Error('Invalid episode metadata.');const seen=new Set();for(const e of input.episodeMetadata){const key=e?.season+':'+e?.number;if(!integer(e?.season,1,100)||!integer(e?.number,1,500)||e.airDate!=null&&!validDateKey(e.airDate)||typeof e.name!=='string'||e.name.length>240||seen.has(key))throw Error('Invalid episode metadata.');seen.add(key);}}
  if(input.nextReleaseDate!=null&&!validDateKey(input.nextReleaseDate))throw Error('Choose a valid release date.');
  for(const art of [input.coverArt,input.backdropArt])if(art!==undefined&&art!==null&&(typeof art!=='string'||art.length>4*1024*1024||!/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(art)))throw Error('Choose a PNG, JPEG, WebP or GIF under 3 MB.');
  if(input.tags!==undefined&&(!Array.isArray(input.tags)||input.tags.length>30||input.tags.some(t=>typeof t!=='string'||t.length>80)))throw Error('Use up to 30 short genres or tags.');
  if(input.collectionIds!==undefined&&(!Array.isArray(input.collectionIds)||input.collectionIds.some(id=>typeof id!=='string')))throw Error('Invalid collection.');
}
export function extraFields(input){
  const out={};for(const k of ['runtimeMinutes','premiereDate','nextReleaseDate','coverArt','backdropArt','tags','collectionIds','trackingPosition','franchise'])if(input[k]!==undefined)out[k]=input[k];
  if(input.franchise!==undefined)out.providerFranchise=null;
  if(input.coverArt!==undefined){out.providerCover=false;out.providerPosterPath=null;}
  if(input.backdropArt!==undefined){out.providerBackdrop=false;out.providerBackdropPath=null;}
  if(input.metadataId!=null){out.metadataId=input.metadataId;out.metadataProvider=input.metadataProvider??'tmdb';}
  return out;
}
// A metadata date never replaces an existing manual date or changes a watched episode.
export function episodeMetadataPatch(info,previous,watched=false){
 if(!info)return {};const patch={};
 if(info.name&&!previous?.episodeName)patch.episodeName=info.name;
 const date=info.airDate;if(date&&!watched&&(!previous?.airDate||previous.airDate===previous.providerAirDate)&&!(previous?.released&&date>dayKey())){patch.airDate=date;patch.providerAirDate=date;patch.released=date<=dayKey();}
 return patch;
}
export async function saveCollection(db,id,name){
  name=String(name??'').trim();if(!name||name.length>80)throw Error('Enter a collection name (up to 80 characters).');
  return db.transaction('rw',db.table('collections'),async()=>{
    const table=db.table('collections'),all=await table.toArray();
    if(all.some(c=>c.id!==id&&c.name.toLowerCase()===name.toLowerCase()))throw Error('A collection with this name already exists.');
    if(id){if(!await table.get(id))throw Error('Collection not found.');await table.update(id,{name,unresolved:false});return id;}
    const newId=crypto.randomUUID();await table.add({id:newId,name,unresolved:false});return newId;
  });
}
// Explicit confirmed structure. Existing episode identities, dates and history remain intact.
// The prior-watched marker represents undated progress confirmed by the owner, not a viewing event.
export async function editLibraryTitle(db,id,input,validateManual){
  validateExtra(input);
  return db.transaction('rw',db.table('entries'),db.table('seasons'),db.table('episodes'),db.table('viewingEvents'),db.table('collections'),async()=>{
    const entry=await db.table('entries').get(id);if(!entry||entry.deletedAt)throw Error('Title not found.');
    if(input.type!==entry.type)throw Error('Title type cannot change after creation.');
    if(entry.title!==input.title.trim()&&!input.allowDuplicate&&findDuplicate(await db.table('entries').toArray(),input,id))throw Error('A title with this name is already in your library.');
    validateManual({...input,type:input.seasons?entry.type:'movie'});
    if(input.collectionIds?.length){const known=await db.table('collections').bulkGet(input.collectionIds);if(known.some(c=>!c))throw Error('Collection not found.');}
    const oldSeasons=await db.table('seasons').where('entryId').equals(id).toArray();
    const oldEpisodes=await db.table('episodes').where('entryId').equals(id).toArray();
    const events=await db.table('viewingEvents').where('entryId').equals(id).toArray();
    if(entry.type==='series'&&input.seasons){
      if(input.seasons.length<oldSeasons.length)throw Error('Existing seasons cannot be removed.');
      const done=new Set(events.map(e=>e.episodeId));
      const metadata=new Map((input.episodeMetadata??[]).map(e=>[e.season+':'+e.number,e]));
      for(const [i,s] of input.seasons.entries()){
        const number=i+1,old=oldSeasons.find(x=>x.number===number),eps=oldEpisodes.filter(e=>e.seasonNumber===number);
        if(old&&s.count<old.episodeCount||eps.some(e=>e.number>s.count))throw Error('Episode counts cannot be reduced below the existing structure.');
        const prior=s.priorWatched??0;
        if(!integer(prior,0,s.released))throw Error('Previously watched count must not exceed released episodes.');
        if(old&&s.priorWatched!==undefined&&eps.filter(e=>e.watchedBeforeTracking).length!==prior)throw Error('Confirmed imported progress cannot be overwritten.');
        if(eps.some(e=>(e.released||done.has(e.id)||e.watchedBeforeTracking)&&e.number>s.released&&!e.airDate))throw Error('Released count cannot remove confirmed released or watched episodes.');
        const seasonId=old?.id??crypto.randomUUID();
        if(old)await db.table('seasons').update(seasonId,{episodeCount:s.count});
        else await db.table('seasons').add({id:seasonId,entryId:id,number,episodeCount:s.count});
        for(let n=1;n<=s.count;n++){
          const previous=eps.find(e=>e.number===n);
          const known=metadata.get(number+':'+n);
          if(previous)await db.table('episodes').update(previous.id,{released:n<=s.released||previous.released===true||done.has(previous.id),...episodeMetadataPatch(known,previous,done.has(previous.id)||previous.watchedBeforeTracking)});
          else {
            const priorWatched=!old&&entry.legacyProgress&&n<=prior;
            const patch=episodeMetadataPatch(known,null,false);
            // Prior watched confirmation must not conflict with a provider's future date.
            if(priorWatched&&patch.airDate&&patch.airDate>dayKey())throw Error('Previously watched episodes include a future release. Review your match and counts.');
            await db.table('episodes').add({id:crypto.randomUUID(),entryId:id,seasonId,seasonNumber:number,number:n,released:n<=s.released,airDate:null,...patch,...(priorWatched?{watchedBeforeTracking:true,released:true}:{})});
          }
        }
      }
    }
    await db.table('entries').update(id,{title:input.title.trim(),status:input.status,rating:input.rating===undefined?entry.rating:input.rating,notes:input.notes===undefined?entry.notes:input.notes.trim(),platform:input.platform===undefined?entry.platform:input.platform.trim(),...extraFields(input),...(entry.title!==input.title.trim()?{metadataId:null,metadataProvider:null,metadataRetryAt:0,metadataState:null,providerPosterPath:null,providerBackdropPath:null}:{}),...(entry.type==='series'&&input.seasons?{progressOrigin:entry.legacyProgress?'confirmed-imported-structure':'explicit-tracking'}:{}),updatedAt:new Date().toISOString()});
    return id;
  });
}

export async function updateEpisodeRelease(db,entryId,id,{airDate,released}){
  if(airDate!==null&&!validDateKey(airDate))throw Error('Choose a valid episode date.');
  if(typeof released!=='boolean')throw Error('Confirm whether the episode has released.');
  if(released&&airDate&&airDate>dayKey())throw Error('A future episode cannot be marked released.');
  return db.transaction('rw',db.table('entries'),db.table('episodes'),db.table('viewingEvents'),async()=>{
    const entry=await db.table('entries').get(entryId),episode=await db.table('episodes').get(id);
    if(!entry||entry.deletedAt||episode?.entryId!==entryId)throw Error('Episode not found.');
    const watched=atOrBefore(episode,entry.trackingPosition)||episode.watchedBeforeTracking||(await db.table('viewingEvents').where('episodeId').equals(id).count())>0;
    if(watched&&(!released||airDate&&airDate>dayKey()))throw Error('A watched episode must remain released.');
    await db.table('episodes').update(id,{released,airDate,providerAirDate:null});
    await db.table('entries').update(entryId,{updatedAt:new Date().toISOString()});
  });
}
