import {protect,boundedJson} from '../../../server/metadata-guard.js';
import {isPosterPath,metadataEnabled} from './artwork.js';
// Cloudflare Pages Function. TMDB_API_READ_TOKEN is an encrypted runtime binding.
const json = (body,status=200) => new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export const onRequest=protect('search',async function({request,env}) {
  if (request.method !== 'GET') return json({error:'Method not allowed.'},405);
  const url = new URL(request.url);
  const type=url.searchParams.get('type'), query=(url.searchParams.get('q')??'').trim();
  if (!['movie','series'].includes(type) || query.length<2 || query.length>120) return json({error:'Enter 2–120 characters and choose Movie or Series.'},400);
  if (!metadataEnabled(env)) return json({error:'Online search is not configured. Enter the title manually.'},503);
  const upstream=new URL('https://api.themoviedb.org/3/search/'+(type==='movie'?'movie':'tv'));
  upstream.searchParams.set('query',query);upstream.searchParams.set('include_adult','false');upstream.searchParams.set('language','en-US');upstream.searchParams.set('page','1');
  try {
    const response=await fetch(upstream,{headers:{Authorization:'Bearer '+env.TMDB_API_READ_TOKEN,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(8000)});
    if (!response.ok) return json({error:response.status===429?'Search is busy. Try again later.':'Online search is unavailable. Manual entry is still available.'},response.status===429?429:502);
    const body=await boundedJson(response);
    const results=(Array.isArray(body.results)?body.results:[]).filter(x=>Number.isSafeInteger(x.id)&&typeof (type==='movie'?x.title:x.name)==='string').slice(0,12).map(x=>({id:x.id,title:(type==='movie'?x.title:x.name).slice(0,300),year:(type==='movie'?x.release_date:x.first_air_date)?.match?.(/^\d{4}/)?.[0]??null,posterPath:isPosterPath(x.poster_path)?x.poster_path:null,overview:typeof x.overview==='string'?x.overview.slice(0,500):''}));
    return json({results});
  }catch{return json({error:'Online search is unavailable. Manual entry is still available.'},502);}
});
