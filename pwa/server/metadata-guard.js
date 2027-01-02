// Cloudflare Pages metadata gateway. Its only persistent state is expiring quota counters.
// No client keys, credentials, library data or arbitrary upstream URLs are accepted.
export const RATE_LIMITS = Object.freeze([
  {seconds:10,client:20,global:30},
  {seconds:60,client:100,global:180},
  {seconds:86400,client:1200,global:3000}
]);
const paidRoutes=new Set(['search','movie','artwork']); // TMDB credential-backed routes
const ns='seriestracker-metadata-v1';
const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'};
const json=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{...headers,...extra}});
export const dbBound=env=>typeof env?.METADATA_QUOTA?.prepare==='function';
export const tmdbConfigured=env=>env?.TMDB_METADATA_ENABLED==='1'&&typeof env.TMDB_API_READ_TOKEN==='string'&&env.TMDB_API_READ_TOKEN.trim().length>0&&dbBound(env);
const idOK=(id,max=9)=>new RegExp('^[1-9]\\d{0,'+(max-1)+'}$').test(id??'');
const queryOK=q=>typeof q==='string'&&q.trim().length>=2&&q.trim().length<=120&&!/[\x00-\x1f\x7f]/.test(q);
const posterOK=p=>typeof p==='string'&&/^\/[A-Za-z0-9_-]{1,100}\.(jpg|jpeg|png|webp)$/i.test(p);
const tvPosterOK=p=>typeof p==='string'&&/^\/uploads\/images\/(?:medium_portrait|medium_landscape|original_untouched|medium_untouched)\/\d{1,7}\/\d{1,12}\.(?:jpg|jpeg|png|webp)$/i.test(p);
const wikiPosterOK=p=>typeof p==='string'&&p.length>3&&p.length<=200&&!/[\x00-\x1f\x7f/\\]/.test(p)&&/\.(?:jpe?g|png|webp)$/i.test(p);

// Validate exact parameters before any quota/cache/provider work. Canonicalize equivalent queries.
export function lookup(route,url){
 const p=url.searchParams;
 const exact=(names)=>[...p.keys()].length===names.length&&names.every(k=>p.getAll(k).length===1);
 const resource=p.get('resource'),id=p.get('id'),q=p.get('q'),path=p.get('path'),file=p.get('file');
 const out=(params,ttl,weight=1)=>({params:new URLSearchParams(params),ttl,weight});
 switch(route){
  case 'search':
   if(exact(['check'])&&p.get('check')==='1')return {check:true};
   if(exact(['type','q'])&&['movie','series'].includes(p.get('type'))&&queryOK(q))return out({type:p.get('type'),q:q.trim()},600);
   break;
  case 'movie':
   if(exact(['id'])&&idOK(id))return out({id},21600);
   break;
  case 'artwork':
   if(exact(['path'])&&posterOK(path))return out({path},86400);
   break;
  case 'tvmaze':
   if(resource==='search'&&exact(['resource','q'])&&queryOK(q))return out({resource,q:q.trim()},600);
   if(['show','seasons','episodes','images'].includes(resource)&&exact(['resource','id'])&&idOK(id))return out({resource,id},1800);
   break;
  case 'tvmaze-artwork':
   if(exact(['path'])&&tvPosterOK(path))return out({path},86400);
   break;
  case 'wikidata':
   if(resource==='search'&&exact(['resource','q'])&&queryOK(q))return out({resource,q:q.trim()},600);
   if(resource==='movie'&&exact(['resource','id'])&&idOK(id,12))return out({resource,id},3600,2);
   if(resource==='artwork'&&exact(['resource','file'])&&wikiPosterOK(file))return out({resource,file},3600,2);
   break;
 }
 return null;
}
const hex=bytes=>[...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');
const enc=new TextEncoder();
const digest=async s=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
async function clientKey(request,env,now){
 // CF-Connecting-IP is supplied by Pages; don't trust X-Forwarded-For or caller-provided IDs.
 // With no edge IP, all such clients share one bucket. Rotate pseudonyms daily.
 const ip=request.headers.get('CF-Connecting-IP')??'unknown';
 const input=enc.encode(ns+'|'+Math.floor(now/86400)+'|'+ip.slice(0,64));
 if(env.TMDB_API_READ_TOKEN){
  const key=await crypto.subtle.importKey('raw',enc.encode(env.TMDB_API_READ_TOKEN),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return hex(await crypto.subtle.sign('HMAC',key,input));
 }
 return hex(await crypto.subtle.digest('SHA-256',input));
}
export async function reserveQuota(db,client,now,weight=1){
 const buckets=RATE_LIMITS.flatMap(({seconds,client:perClient,global})=>{
  const window=Math.floor(now/seconds),expiry=(window+1)*seconds;
  return [[`g:${seconds}:${window}`,global,expiry],[`c:${seconds}:${window}:${client}`,perClient,expiry]];
 });
 // One SQLite write statement atomically checks and increments every bucket.
 // A denied request increments NONE, including the global budget. No read/write race.
 const tuples=buckets.map((_,i)=>`(?${2+i*3},?${3+i*3},?${4+i*3})`).join(',');
 const sql=`WITH wanted(bucket,cap,expiry) AS (VALUES ${tuples})
 INSERT INTO metadata_quota(bucket,used,expires_at)
 SELECT bucket,?1,expiry FROM wanted
 WHERE NOT EXISTS (
  SELECT 1 FROM wanted w JOIN metadata_quota q ON q.bucket=w.bucket WHERE q.used+?1>w.cap
 )
 ON CONFLICT(bucket) DO UPDATE SET used=metadata_quota.used+excluded.used
 RETURNING bucket,used`;
 const result=await db.prepare(sql).bind(weight,...buckets.flat()).all();
 if(result.success!==true||!Array.isArray(result.results))throw Error('Quota store unavailable');
 if(result.results.length===0)return {allowed:false,cleanup:false};
 if(result.results.length!==buckets.length)throw Error('Quota store inconsistent');
 return {allowed:true,cleanup:result.results.some(row=>row.bucket===buckets[2][0]&&row.used===weight)};
}
async function cleanup(db,now){
 // Indexed bounded deletes, opportunistically once per active global minute.
 await db.prepare('DELETE FROM metadata_quota WHERE bucket IN (SELECT bucket FROM metadata_quota WHERE expires_at<=? ORDER BY expires_at LIMIT 600)').bind(now).run();
}
async function readiness(env){
 if(!dbBound(env))return false;
 try{const r=await env.METADATA_QUOTA.prepare('SELECT bucket,used,expires_at FROM metadata_quota LIMIT 1').all();return r.success===true}catch{return false}
}
const defer=(ctx,work)=>{const safe=work.catch(()=>{});if(typeof ctx.waitUntil==='function')ctx.waitUntil(safe);return safe};
function outgoing(r,cacheMode){
 const h=new Headers(r.headers);
 h.set('Cache-Control','no-store');h.set('X-Content-Type-Options','nosniff');h.set('Cross-Origin-Resource-Policy','same-origin');
 h.delete('Set-Cookie');h.delete('Access-Control-Allow-Origin');
 if(r.status===429&&!h.has('Retry-After'))h.set('Retry-After','60');
 if(cacheMode)h.set('X-Metadata-Cache',cacheMode);
 return new Response(r.body,{status:r.status,headers:h});
}
export function protect(route,handler){
 return async function(ctx){
  const {request,env={}}=ctx;
  if(request.method!=='GET')return json({error:'Method not allowed'},405,{Allow:'GET'});
  const url=new URL(request.url);
  // Blocks browser hotlinking/foreign-origin fetches, not a substitute for authentication.
  const origin=request.headers.get('Origin'),site=request.headers.get('Sec-Fetch-Site');
  if((origin&&origin!==url.origin)||(site&&!['same-origin','none'].includes(site)))return json({error:'Cross-origin metadata requests are not allowed'},403);
  if(url.search.length>1600)return json({error:'Invalid metadata lookup'},400);
  const spec=lookup(route,url);
  if(!spec)return json({error:'Invalid metadata lookup'},400);
  if(spec.check){
   const protectionReady=await readiness(env);
   return json({available:tmdbConfigured(env)&&protectionReady,protectionReady});
  }
  if(paidRoutes.has(route)&&!tmdbConfigured(env))return json({error:'TMDB is not configured or quota protection is unavailable'},503);
  // During setup only, keep existing public/keyless providers working.
  // Once the binding exists, ALL routes fail closed on quota database errors.
  if(!dbBound(env))return outgoing(await handler({...ctx,request:new Request(url.origin+url.pathname+'?'+spec.params,{method:'GET'})}));
  const now=Math.floor(Date.now()/1000);
  try{
   const quota=await reserveQuota(env.METADATA_QUOTA,await clientKey(request,env,now),now,spec.weight);
   if(!quota.allowed)return json({error:'Metadata is temporarily busy. Try again later.'},429,{'Retry-After':'60'});
   if(quota.cleanup)defer(ctx,cleanup(env.METADATA_QUOTA,now));
  }catch{return json({error:'Metadata protection is temporarily unavailable. Try again later.'},503,{'Retry-After':'60'})}
  // Cache only validated, successful public metadata. No auth headers or credentials in keys.
  // Cached hits still count against the quota, preventing cache hotlink floods.
  const canonical=url.origin+url.pathname+'?'+spec.params.toString();
  const cache=globalThis.caches?.default;
  const cacheKey=new Request(url.origin+'/__metadata_cache/'+ns+'/'+await digest(canonical));
  if(cache){try{const hit=await cache.match(cacheKey);if(hit)return outgoing(hit,'HIT')}catch{}}
  const response=await handler({...ctx,request:new Request(canonical,{method:'GET'})});
  const mime=response.headers.get('content-type')?.split(';')[0];
  if(cache&&response.status===200&&['application/json','image/jpeg','image/png','image/webp'].includes(mime)){
   const copy=response.clone(),h=new Headers(copy.headers);
   h.delete('Set-Cookie');h.set('Cache-Control','public, max-age='+spec.ttl);
   defer(ctx,Promise.resolve().then(()=>cache.put(cacheKey,new Response(copy.body,{status:200,headers:h}))));
  }
  return outgoing(response,cache?'MISS':null);
 };
}

// Bound provider JSON before buffering; never reflect provider error contents.
export async function boundedJson(response,max=2*1024*1024){
 if(!response.body||Number(response.headers.get('content-length'))>max)throw Error('Response too large');
 const reader=response.body.getReader(),parts=[];let size=0;
 while(true){const r=await reader.read();if(r.done)break;size+=r.value.length;if(size>max){await reader.cancel();throw Error('Response too large')}parts.push(r.value)}
 return JSON.parse(await new Blob(parts).text());
}
