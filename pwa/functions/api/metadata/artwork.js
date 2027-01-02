import {protect,tmdbConfigured} from '../../../server/metadata-guard.js';
// Same-origin, bounded artwork retrieval after an explicit selection.
// Enable only after the private preview has access controls and TMDB attribution.
export const isPosterPath=path=>typeof path==='string'&&/^\/[A-Za-z0-9_-]{1,100}\.(jpg|jpeg|png|webp)$/i.test(path);
const limit=2*1024*1024;
export const metadataEnabled=tmdbConfigured;
export const onRequest=protect('artwork',async function({request,env}){
 if(request.method!=='GET')return new Response('Method not allowed',{status:405});
 if(!metadataEnabled(env))return new Response('Artwork search is not configured',{status:503});
 const path=new URL(request.url).searchParams.get('path');
 if(!isPosterPath(path))return new Response('Invalid artwork path',{status:400});
 try{
  const url=new URL('https://image.tmdb.org/t/p/w500'+path);
  const upstream=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(10000)});
  const mime=upstream.headers.get('content-type')?.split(';')[0]?.toLowerCase();
  if(!upstream.ok||!['image/jpeg','image/png','image/webp'].includes(mime)||!upstream.body||Number(upstream.headers.get('content-length'))>limit)return new Response('Artwork unavailable',{status:502});
  const reader=upstream.body.getReader(),chunks=[];let bytes=0;
  while(true){const part=await reader.read();if(part.done)break;bytes+=part.value.length;if(bytes>limit){await reader.cancel();return new Response('Artwork too large',{status:502})}chunks.push(part.value)}
  return new Response(new Blob(chunks,{type:mime}),{headers:{'Content-Type':mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 }catch{return new Response('Artwork unavailable',{status:502})}
});
