// TVmaze public API: automatic title metadata, adapted data CC BY-SA.
// No saved library, rating, notes or progress are transmitted.
import {validDateKey,dayKey} from './library-tools.mjs';
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const str=(x,max=300)=>typeof x==='string'?x.trim().slice(0,max):'';
const date=x=>validDateKey(x)?x:null;
export function shortDescription(x,max=240){
 const plain=String(x??'').replace(/<[^>]*>/g,' ').replace(/&(?:amp|quot|apos|lt|gt|nbsp|#39);/g,m=>({'&amp;':'&','&quot;':'"','&apos;':"'",'&#39;':"'",'&lt;':'<','&gt;':'>','&nbsp;':' '})[m]??' ').replace(/\s+/g,' ').trim();
 if(plain.length<=max)return plain;
 const cut=plain.slice(0,max-1);return cut.slice(0,Math.max(cut.lastIndexOf(' '),max-35))+'…';
}
export const imagePath=value=>{
  try{const u=new URL(value);return u.origin==='https://static.tvmaze.com'&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\/uploads\/images\/(?:medium_portrait|medium_landscape|original_untouched|medium_untouched)\/\d{1,7}\/\d{1,12}\.(?:jpg|jpeg|png|webp)$/i.test(u.pathname)?u.pathname:null}catch{return null}
};
export const imageUrl=path=>path&&imagePath('https://static.tvmaze.com'+path)?'https://static.tvmaze.com'+path:null;
const poster=s=>imagePath(s.image?.medium)||imagePath(s.image?.original);
export function normalizeSearch(value){
  if(!Array.isArray(value))throw Error('Unexpected search response.');
  return value.filter(x=>int(x?.show?.id,1,1e9)&&str(x.show.name)).slice(0,12).map(({show:s})=>({id:s.id,title:str(s.name),year:date(s.premiered)?.slice(0,4)??null,provider:'tvmaze',posterPath:poster(s),description:[str(s.network?.name||s.webChannel?.name,80),str(s.language,40),str(s.status,40)].filter(Boolean).join(' · ')}));
}
export function normalizeSeries(show,seasonList,episodeList,images=[],today=dayKey()){
  if(!int(show?.id,1,1e9)||!str(show.name)||!Array.isArray(seasonList)||!Array.isArray(episodeList))throw Error('Incomplete series information. Try again.');
  const seasons=new Map();
  for(const s of seasonList)if(int(s?.number,1,100))seasons.set(s.number,{number:s.number,count:int(s.episodeOrder,1,500)?s.episodeOrder:0,episodes:[]});
  for(const e of episodeList){
    if(!int(e?.season,1,100)||!int(e.number,1,500)||e.type==='significant_special'||e.type==='insignificant_special')continue;
    if(!seasons.has(e.season))seasons.set(e.season,{number:e.season,count:0,episodes:[]});
    const s=seasons.get(e.season);if(s.episodes.some(x=>x.number===e.number))continue;
    s.count=Math.max(s.count,e.number);s.episodes.push({number:e.number,airDate:date(e.airdate),name:str(e.name,240)});
  }
  const rows=[...seasons.values()].sort((a,b)=>a.number-b.number);let contiguous=[],partial=false;
  for(const s of rows){if(s.number!==contiguous.length+1||!s.count||s.count+contiguous.reduce((n,x)=>n+x.count,0)>5000){partial=true;break}contiguous.push({...s,episodes:s.episodes.sort((a,b)=>a.number-b.number)});}
  const upcoming=[...contiguous.flatMap(s=>s.episodes).map(e=>e.airDate),...seasonList.filter(s=>int(s?.number,1,100)).map(s=>date(s.premiereDate))].filter(d=>d&&d>=today).sort()[0]??null;
  const background=(Array.isArray(images)?images:[]).filter(x=>x?.type==='background').sort((a,b)=>Number(!!b.main)-Number(!!a.main)).map(x=>imagePath(x.resolutions?.original?.url)).find(Boolean)??null;
  return {provider:'tvmaze',seriesStatus:str(show.status,80),announcedSeasons:seasonList.filter(s=>int(s?.number,1,100)).map(s=>({number:s.number,premiereDate:date(s.premiereDate)})),id:show.id,title:str(show.name),premiereDate:date(show.premiered),nextReleaseDate:upcoming,posterPath:poster(show),backdropPath:background,genres:(Array.isArray(show.genres)?show.genres:[]).map(x=>str(x,80)).filter(Boolean).slice(0,30),description:shortDescription(show.summary), runtimeMinutes:int(show.averageRuntime,1,1440)?show.averageRuntime:int(show.runtime,1,1440)?show.runtime:null,seasons:contiguous,partial:partial||!contiguous.length,knownSeasons:rows.length,totalEpisodes:contiguous.reduce((n,s)=>n+s.count,0)};
}
async function fetchJson(resource,params={}){
  const query=new URLSearchParams({resource,...params});
  let res;
  // Same-origin function avoids device-specific cross-origin behaviour. Local dev can use CORS.
  const direct=resource==='search'?'/search/shows?'+new URLSearchParams({q:params.q}):'/shows/'+params.id+(resource==='show'?'':'/'+resource);
  try{
    res=await fetch('./api/metadata/tvmaze?'+query,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(15000),redirect:'error'});
    if(res.status===404||!res.headers.get('content-type')?.includes('application/json'))throw Error('Local proxy unavailable');
  }catch(e){if(!import.meta.env?.DEV)throw e;res=await fetch('https://api.tvmaze.com'+direct,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(15000),redirect:'error'})}
  if(!res.ok){const error=Error(res.status===429?'TVmaze is busy. Wait a few seconds and try again.':'TVmaze is unavailable.');error.status=res.status;throw error;}
  return res.json();
}
export async function searchSeries(query){
  query=query.trim();if(query.length<2||query.length>120)throw Error('Enter at least two characters.');
  return normalizeSearch(await fetchJson('search',{q:query}));
}
export async function loadSeries(id){
  if(!int(id,1,999999999))throw Error('Invalid series.');
  const args={id:String(id)};
  const [show,seasons,episodes,images]=await Promise.all([fetchJson('show',args),fetchJson('seasons',args),fetchJson('episodes',args),fetchJson('images',args).catch(()=>[])]);
  if(show.id!==id)throw Error('Unexpected series response.');
  return normalizeSeries(show,seasons,episodes,images);
}
// Images are downloaded only for the selected match. Persist compact local images for offline use.
export async function downloadArt(path,kind='poster'){
  if(!imageUrl(path))return null;
  const proxy='./api/metadata/tvmaze-artwork?'+new URLSearchParams({path});
  let res;try{res=await fetch(proxy,{signal:AbortSignal.timeout(14000)});if(!res.ok||!res.headers.get('content-type')?.startsWith('image/'))throw Error('Proxy unavailable')}catch(e){if(!import.meta.env?.DEV)throw e;res=await fetch(imageUrl(path),{signal:AbortSignal.timeout(14000),redirect:'error'})}
  if(!res.ok||!/^image\/(jpeg|png|webp)$/.test(res.headers.get('content-type')?.split(';')[0]||''))throw Error('Artwork unavailable');
  const blob=await res.blob();if(blob.size>8*1024*1024)throw Error('Artwork too large');
  const url=URL.createObjectURL(blob);
  try{const img=new Image();img.src=url;await img.decode();const scale=Math.min(1,(kind==='poster'?720:1280)/Math.max(img.width,img.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);return canvas.toDataURL('image/jpeg',.86)}finally{URL.revokeObjectURL(url)}
}
