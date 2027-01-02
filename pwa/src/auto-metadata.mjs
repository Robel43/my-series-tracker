import {searchSeries,loadSeries,downloadArt,shortDescription} from './metadata.mjs';
import {dayKey,validDateKey,episodeMetadataPatch} from './library-tools.mjs';
import {validPosition} from './progress.mjs';
const HOUR=3600000,DAY=24*HOUR;
const key=s=>String(s??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export function titleQuery(title){
 const raw=String(title??'').trim(),m=raw.match(/\s*\((18\d{2}|19\d{2}|20\d{2})\)\s*$/);
 return {query:(m?raw.slice(0,m.index):raw).slice(0,120),year:m?.[1]??null};
}
export function chooseMatch(title,matches,knownYear=null){
 const {query,year}=titleQuery(title);const desired=year??knownYear;
 const exact=matches.filter(x=>key(x.title)===key(query)&&(!desired||String(x.year)===String(desired)));
 return exact.length===1?exact[0]:null;
}
async function api(path,params){
 const r=await fetch('./api/metadata/'+path+'?'+new URLSearchParams(params),{headers:{Accept:'application/json'},signal:AbortSignal.timeout(15000),redirect:'error'});
 if(!r.headers.get('content-type')?.includes('application/json'))throw Error('Metadata is unavailable');
 const data=await r.json();if(!r.ok){const e=Error(data.error||'Metadata is unavailable');e.status=r.status;throw e}return data;
}
export async function searchMatches(type,title){
 const {query}=titleQuery(title);if(query.length<2)return [];
 if(type==='series')return searchSeries(query);
 let tmdbAvailable=false;try{tmdbAvailable=(await api('search',{check:'1'})).available===true}catch{}
 if(tmdbAvailable){
  const r=await api('search',{type:'movie',q:query});
  if(r.results?.length)return r.results.map(x=>({...x,provider:'tmdb'}));
 }
 const r=await api('wikidata',{resource:'search',q:query});return Array.isArray(r.results)?r.results:[];
}
async function loadMatched(type,match){
 if(type==='series')return loadSeries(match.id);
 if(match.provider==='tmdb')return api('movie',{id:String(match.id)});
 if(match.provider==='wikidata')return api('wikidata',{resource:'movie',id:String(match.id)});
 throw Error('Unsupported metadata provider');
}
async function movieArt(provider,path){
 const endpoint=provider==='tmdb'?'artwork?'+new URLSearchParams({path}):'wikidata?'+new URLSearchParams({resource:'artwork',file:path});
 const response=await fetch('./api/metadata/'+endpoint,{signal:AbortSignal.timeout(18000),redirect:'error'});
 if(!response.ok||!/^image\/(jpeg|png|webp)$/.test(response.headers.get('content-type')?.split(';')[0]??''))throw Error('Artwork unavailable');
 const blob=await response.blob();if(blob.size>4*1024*1024)throw Error('Artwork too large');
 const url=URL.createObjectURL(blob);try{const img=new Image();img.src=url;await img.decode();const scale=Math.min(1,720/Math.max(img.width,img.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);return canvas.toDataURL('image/jpeg',.86)}finally{URL.revokeObjectURL(url)}
}
function hasArtwork(value){return typeof value==='string'&&/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,/i.test(value)}
export function nextSyncAt(entry,now=Date.now()){return Number(entry.metadataRetryAt??0)<=now}
export function isBound(entry){
 return Number.isSafeInteger(entry.metadataId)&&entry.metadataId>0&&(entry.type==='series'?entry.metadataProvider==='tvmaze':['tmdb','wikidata'].includes(entry.metadataProvider));
}
export async function applyMetadata(db,original,meta,art={},now=Date.now()){
 if(!meta||!Number.isSafeInteger(meta.id)||meta.id<1||!['tvmaze','tmdb','wikidata'].includes(meta.provider)||original.type==='series'&&meta.provider!=='tvmaze'||original.type==='movie'&&meta.provider==='tvmaze')throw Error('Invalid metadata response');
 return db.transaction('rw',db.table('entries'),db.table('seasons'),db.table('episodes'),db.table('viewingEvents'),async()=>{
  const table=db.table('entries'),entry=await table.get(original.id);
  if(!entry||entry.deletedAt||entry.title!==original.title||entry.type!==original.type||entry.metadataId!==original.metadataId||entry.metadataProvider!==original.metadataProvider)return false;
  const duplicate=(await table.toArray()).find(t=>t.id!==entry.id&&!t.deletedAt&&t.type===entry.type&&t.metadataProvider===meta.provider&&t.metadataId===meta.id);
  const patch={metadataDuplicateOf:duplicate&&!entry.separateVersion?duplicate.id:null,metadataProvider:meta.provider,metadataId:meta.id,metadataState:'synced',metadataCheckedAt:now,metadataRetryAt:now+(entry.status==='watching'?DAY:7*DAY)};
  if(entry.type==='series'&&Array.isArray(meta.announcedSeasons))patch.providerAnnouncedSeasons=meta.announcedSeasons.filter(s=>Number.isInteger(s.number)&&s.number>=1&&s.number<=100).map(s=>({number:s.number,premiereDate:validDateKey(s.premiereDate)?s.premiereDate:null})).slice(0,100);
  if(entry.type==='series'&&typeof meta.seriesStatus==='string'&&meta.seriesStatus)patch.providerSeriesStatus=meta.seriesStatus.slice(0,80);
  if(typeof meta.franchise==='string'&&meta.franchise&&(!entry.franchise||entry.franchise===entry.providerFranchise)){patch.franchise=meta.franchise.slice(0,120);patch.providerFranchise=patch.franchise;}
  const description=shortDescription(meta.description);if(description)patch.description=description;
  if(meta.runtimeMinutes>0&&meta.runtimeMinutes<=1440&&!entry.runtimeMinutes)patch.runtimeMinutes=meta.runtimeMinutes;
  if(validDateKey(meta.premiereDate)&&(!entry.premiereDate||entry.premiereDate===entry.providerPremiereDate)){patch.premiereDate=meta.premiereDate;patch.providerPremiereDate=meta.premiereDate}
  if(Array.isArray(meta.genres)&&meta.genres.length&&(!entry.tags?.length||JSON.stringify(entry.tags)===JSON.stringify(entry.providerTags))){patch.tags=meta.genres.map(x=>String(x).slice(0,80)).filter(Boolean).slice(0,30);patch.providerTags=patch.tags}
  if(entry.type==='series'&&(!entry.nextReleaseDate||entry.nextReleaseDate===entry.providerNextReleaseDate)){
   if(validDateKey(meta.nextReleaseDate)){patch.nextReleaseDate=meta.nextReleaseDate;patch.providerNextReleaseDate=meta.nextReleaseDate}
   else if(entry.providerNextReleaseDate){patch.nextReleaseDate=null;patch.providerNextReleaseDate=null}
  }
  if(entry.type==='movie'&&validDateKey(meta.premiereDate)&&meta.premiereDate>=dayKey()&&!entry.nextReleaseDate){patch.nextReleaseDate=meta.premiereDate;patch.providerNextReleaseDate=meta.premiereDate}
  if(hasArtwork(art.coverArt)&&(!hasArtwork(entry.coverArt)||entry.providerCover===true&&entry.coverArt===original.coverArt)){patch.coverArt=art.coverArt;patch.providerCover=true;patch.providerPosterPath=meta.posterPath;patch.artCredit=meta.artCredit??null}
  if(hasArtwork(art.backdropArt)&&(!hasArtwork(entry.backdropArt)||entry.providerBackdrop===true&&entry.backdropArt===original.backdropArt)){patch.backdropArt=art.backdropArt;patch.providerBackdrop=true;patch.providerBackdropPath=meta.backdropPath}
  if(entry.type==='series'){
   const oldSeasons=await db.table('seasons').where('entryId').equals(entry.id).toArray();
   const oldEpisodes=await db.table('episodes').where('entryId').equals(entry.id).toArray();
   const events=await db.table('viewingEvents').where('entryId').equals(entry.id).toArray();
   const done=new Set(events.map(x=>x.episodeId));
   // Preserve the exact old cursor without inventing dated viewing events.
   if(!oldEpisodes.length&&!validPosition(entry.trackingPosition)&&entry.legacyProgress&&entry.status!=='plan_to_watch'){
    const prior={season:entry.legacyProgress.currentSeason,episode:entry.legacyProgress.currentEpisode};
    if(validPosition(prior))patch.trackingPosition=prior;
   }
   const cursor=patch.trackingPosition??entry.trackingPosition;
   const oldSeasonMap=new Map(oldSeasons.map(s=>[s.number,s])),oldEpisodeMap=new Map(oldEpisodes.map(e=>[e.seasonNumber+':'+e.number,e]));
   let total=oldEpisodes.length;
   for(const season of meta.seasons??[]){
    if(!Number.isInteger(season.number)||season.number<1||season.number>100||!Number.isInteger(season.count)||season.count<1||season.count>500)continue;
    const old=oldSeasonMap.get(season.number),count=Math.max(old?.episodeCount??0,season.count),seasonId=old?.id??crypto.randomUUID();
    if(total+Math.max(0,count-(old?.episodeCount??0))>5000)break;
    if(old)await db.table('seasons').update(seasonId,{episodeCount:count});
    else await db.table('seasons').add({id:seasonId,entryId:entry.id,number:season.number,episodeCount:count});
    const info=new Map((season.episodes??[]).map(e=>[e.number,e]));
    const inserts=[];
    for(let n=1;n<=count;n++){
     const previous=oldEpisodeMap.get(season.number+':'+n),item=info.get(n);
     const watched=!!previous&&(done.has(previous.id)||previous.watchedBeforeTracking)||(validPosition(cursor)&&(season.number<cursor.season||season.number===cursor.season&&n<=cursor.episode));
     const change=episodeMetadataPatch(item,previous,watched);
     // A newly discovered episode date can still be shown for imported progress; do not invent a watch timestamp.
     if(!previous&&item?.airDate&&validDateKey(item.airDate)){change.airDate=item.airDate;change.providerAirDate=item.airDate;change.released=item.airDate<=dayKey()}
     if(previous){if(Object.keys(change).length)await db.table('episodes').update(previous.id,change)}
     else {inserts.push({id:crypto.randomUUID(),entryId:entry.id,seasonId,seasonNumber:season.number,number:n,released:false,airDate:null,...change});total++}
    }
    if(inserts.length)await db.table('episodes').bulkAdd(inserts);
   }
  }
  await table.update(entry.id,patch);return true;
 });
}
export async function refreshMetadata(db,id,forcedMatch=null,{now=Date.now(),search=searchMatches,load=loadMatched,poster=movieArt,seriesArt=downloadArt}={}){
 const table=db.table('entries'),original=await table.get(id);if(!original||original.deletedAt)return false;
 if(!forcedMatch&&!nextSyncAt(original,now))return false;
 // Small persisted lease avoids repeated refreshes on every render or reopen; retry after interrupted requests.
 if(!forcedMatch){const claimed=await db.transaction('rw',table,async()=>{const e=await table.get(id);if(!e||!nextSyncAt(e,now))return false;await table.update(id,{metadataRetryAt:now+2*60*1000});return true});if(!claimed)return false}
 try{
  let match=forcedMatch;
  if(!match&&isBound(original)){match={provider:original.metadataProvider,id:original.metadataId};if(original.type==='movie'&&original.metadataProvider==='wikidata'&&search===searchMatches){try{const candidates=await searchMatches('movie',original.title);const preferred=chooseMatch(original.title,candidates.filter(c=>c.provider==='tmdb'),original.premiereDate?.slice(0,4));if(preferred)match=preferred}catch{}}}
  if(!match){
   const matches=await search(original.type,original.title);
   match=chooseMatch(original.title,matches,original.premiereDate?.slice(0,4)??null);
   if(!match){await table.update(id,{metadataState:matches.length?'ambiguous':'not_found',metadataCheckedAt:now,metadataRetryAt:now+DAY});return false}
  }
  const meta=await load(original.type,match);
  if(meta.id!==match.id||meta.provider!==match.provider)throw Error('Unexpected metadata match');
  const wantsCover=meta.posterPath&&(!hasArtwork(original.coverArt)||original.providerCover&&original.providerPosterPath!==meta.posterPath);
  const wantsBackdrop=['tvmaze','tmdb'].includes(meta.provider)&&meta.backdropPath&&(!hasArtwork(original.backdropArt)||original.providerBackdrop&&original.providerBackdropPath!==meta.backdropPath);
  const [cover,backdrop]=await Promise.allSettled([wantsCover?(meta.provider==='tvmaze'?seriesArt(meta.posterPath):poster(meta.provider,meta.posterPath)):null,wantsBackdrop?(meta.provider==='tvmaze'?seriesArt(meta.backdropPath,'backdrop'):poster(meta.provider,meta.backdropPath)):null]);
  const ok=await applyMetadata(db,original,meta,{coverArt:cover.status==='fulfilled'?cover.value:null,backdropArt:backdrop.status==='fulfilled'?backdrop.value:null},now);
  if(ok&&(cover.status==='rejected'||backdrop.status==='rejected'))await table.update(id,{metadataRetryAt:now+HOUR});return ok;
 }catch(e){
  const latest=await table.get(id);
  if(latest&&latest.title===original.title)await table.update(id,{metadataState:'unavailable',metadataCheckedAt:now,metadataRetryAt:now+(e?.status===429?HOUR:15*60*1000)});
  return false;
 }
}
