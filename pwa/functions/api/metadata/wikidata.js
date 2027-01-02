import {protect,boundedJson} from '../../../server/metadata-guard.js';
// Keyless factual film metadata, with only Commons poster files (P3383).
// No arbitrary upstream URLs or private library information.
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const agent={'Accept':'application/json','User-Agent':'SeriesTrackerPWA/1.0 (https://seriestracker-beta.pages.dev/)'};
const idOK=id=>/^[1-9]\d{0,11}$/.test(id??'');
const filmDescription=x=>typeof x==='string'&&/\b(?:film|movie)\b/i.test(x)&&!/\b(?:film series|movie series|television series|episode|soundtrack|production company|film festival)\b/i.test(x);
const dateValue=x=>x?.precision>=11&&/^\+\d{4}-\d{2}-\d{2}T/.test(x.time??'')?x.time.slice(1,11):null;
const values=(e,p)=>(e.claims?.[p]??[]).filter(c=>c.rank!=='deprecated').map(c=>c.mainsnak?.datavalue?.value).filter(v=>v!=null);
export const validFilename=f=>typeof f==='string'&&f.length>3&&f.length<=200&&!/[\x00-\x1f\x7f/\\]/.test(f)&&/\.(?:jpe?g|png|webp)$/i.test(f);
async function get(host,params){
 const r=await fetch(host+'?'+new URLSearchParams({format:'json',...params}),{headers:agent,signal:AbortSignal.timeout(12000),redirect:'error'});
 if(!r.ok)throw Error('Provider unavailable');
 return boundedJson(r,4*1024*1024);
}
export async function commonsInfo(file){
 if(!validFilename(file))return null;
 const data=await get('https://commons.wikimedia.org/w/api.php',{action:'query',titles:'File:'+file,prop:'imageinfo',iiprop:'url|mime|extmetadata',iiurlwidth:'600'});
 const info=Object.values(data.query?.pages??{})[0]?.imageinfo?.[0];
 if(!info)return null;
 const license=String(info.extmetadata?.LicenseShortName?.value??'');
 if(!/^(?:Public domain|CC0(?: 1\.0)?|CC BY(?:-SA)? [234]\.\d)(?: International)?$/i.test(license))return null;
 const url=new URL(info.thumburl??info.url??'');
 if(url.origin!=='https://upload.wikimedia.org'||!url.pathname.startsWith('/wikipedia/commons/')||url.username||url.password||url.search||url.hash||!['image/jpeg','image/png','image/webp'].includes(info.mime))return null;
 const plain=s=>String(s??'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,180);
 return {url:url.href,license,credit:plain(info.extmetadata?.Artist?.value)||'Wikimedia Commons',file};
}
export const onRequest=protect('wikidata',async function({request}){
 if(request.method!=='GET')return json({error:'Method not allowed'},405);
 const p=new URL(request.url).searchParams,resource=p.get('resource');
 try{
  if(resource==='search'){
   const q=(p.get('q')??'').trim();if(q.length<2||q.length>120)return json({error:'Invalid title'},400);
   const data=await get('https://www.wikidata.org/w/api.php',{action:'wbsearchentities',search:q,language:'en',uselang:'en',type:'item',limit:'15'});
   return json({results:(data.search??[]).filter(x=>/^Q[1-9]\d{0,11}$/.test(x.id??'')&&typeof x.label==='string'&&filmDescription(x.description)).slice(0,12).map(x=>({provider:'wikidata',id:Number(x.id.slice(1)),title:x.label.slice(0,300),year:x.description.match(/\b(?:18|19|20)\d{2}\b/)?.[0]??null,description:x.description.slice(0,200)}))});
  }
  if(resource==='movie'){
   const id=p.get('id');if(!idOK(id))return json({error:'Invalid movie'},400);
   const data=await get('https://www.wikidata.org/w/api.php',{action:'wbgetentities',ids:'Q'+id,props:'labels|descriptions|claims',languages:'en'});
   const entity=data.entities?.['Q'+id],title=entity?.labels?.en?.value,description=entity?.descriptions?.en?.value;
   if(!title||!filmDescription(description))return json({error:'No matching film'},404);
   const premiereDate=values(entity,'P577').map(dateValue).filter(Boolean).sort()[0]??null;
   const runtime=values(entity,'P2047').find(x=>x.unit==='http://www.wikidata.org/entity/Q7727'||x.unit==='https://www.wikidata.org/entity/Q7727');
   const minutes=Math.round(Number(runtime?.amount));
   const file=values(entity,'P3383').find(validFilename);
   const art=file?await commonsInfo(file).catch(()=>null):null;
   return json({provider:'wikidata',id:Number(id),title:title.slice(0,300),description:description.slice(0,200),premiereDate,runtimeMinutes:Number.isInteger(minutes)&&minutes>0&&minutes<=1440?minutes:null,posterPath:art?.file??null,artCredit:art?{file:art.file,license:art.license,credit:art.credit}:null});
  }
  if(resource==='artwork'){
   const file=p.get('file');if(!validFilename(file))return json({error:'Invalid poster'},400);
   const art=await commonsInfo(file);if(!art)return json({error:'Poster unavailable'},404);
   const r=await fetch(art.url,{headers:agent,signal:AbortSignal.timeout(12000),redirect:'error'});
   const mime=r.headers.get('content-type')?.split(';')[0];if(!r.ok||!r.body||!['image/jpeg','image/png','image/webp'].includes(mime)||Number(r.headers.get('content-length'))>4*1024*1024)return json({error:'Poster unavailable'},502);
   const reader=r.body.getReader(),parts=[];let n=0;while(true){const part=await reader.read();if(part.done)break;n+=part.value.length;if(n>4*1024*1024){await reader.cancel();return json({error:'Poster too large'},502)}parts.push(part.value)}
   return new Response(new Blob(parts,{type:mime}),{headers:{'Content-Type':mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  }
  return json({error:'Invalid lookup'},400);
 }catch{return json({error:'Wikimedia unavailable'},502)}
});
