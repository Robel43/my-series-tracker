import {protect,boundedJson} from '../../../server/metadata-guard.js';
import {isPosterPath,metadataEnabled} from './artwork.js';
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export const onRequest=protect('movie',async function({request,env}){
 if(request.method!=='GET')return json({error:'Method not allowed'},405);
 if(!metadataEnabled(env))return json({error:'TMDB is not configured'},503);
 const id=new URL(request.url).searchParams.get('id');
 if(!/^[1-9]\d{0,8}$/.test(id??''))return json({error:'Invalid movie'},400);
 try{
  const r=await fetch('https://api.themoviedb.org/3/movie/'+id+'?language=en-US',{headers:{Authorization:'Bearer '+env.TMDB_API_READ_TOKEN,Accept:'application/json'},signal:AbortSignal.timeout(10000),redirect:'error'});
  if(!r.ok)return json({error:'Movie details unavailable'},r.status===429?429:502);
  const x=await boundedJson(r);if(String(x.id)!==id||typeof x.title!=='string')return json({error:'Unexpected movie details'},502);
  return json({provider:'tmdb',id:x.id,title:x.title.slice(0,300),premiereDate:/^\d{4}-\d{2}-\d{2}$/.test(x.release_date??'')?x.release_date:null,posterPath:isPosterPath(x.poster_path)?x.poster_path:null,backdropPath:isPosterPath(x.backdrop_path)?x.backdrop_path:null,franchise:typeof x.belongs_to_collection?.name==='string'?x.belongs_to_collection.name.slice(0,120):null,description:typeof x.overview==='string'?x.overview.slice(0,350):'',runtimeMinutes:Number.isInteger(x.runtime)&&x.runtime>0&&x.runtime<=1440?x.runtime:null,genres:(Array.isArray(x.genres)?x.genres:[]).map(g=>String(g.name??'').slice(0,80)).filter(Boolean).slice(0,30)});
 }catch{return json({error:'Movie details unavailable'},502)}
});
