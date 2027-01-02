import {protect} from '../../../server/metadata-guard.js';
// Public TVmaze image CDN only; no arbitrary path, query, redirect or credential forwarding.
export const onRequest=protect('tvmaze-artwork',async function({request}){
  if(request.method!=='GET')return new Response('Method not allowed',{status:405});
  const path=new URL(request.url).searchParams.get('path')||'';
  if(!/^\/uploads\/images\/(?:medium_portrait|medium_landscape|original_untouched|medium_untouched)\/\d{1,7}\/\d{1,12}\.(?:jpg|jpeg|png|webp)$/i.test(path))return new Response('Invalid image path',{status:400});
  const limit=8*1024*1024;
  try{
    const r=await fetch('https://static.tvmaze.com'+path,{redirect:'error',signal:AbortSignal.timeout(12000)});
    const mime=r.headers.get('content-type')?.split(';')[0];
    if(!r.ok||!['image/jpeg','image/png','image/webp'].includes(mime)||!r.body||Number(r.headers.get('content-length'))>limit)return new Response('Artwork unavailable',{status:502});
    const reader=r.body.getReader(),parts=[];let size=0;
    while(true){const v=await reader.read();if(v.done)break;size+=v.value.length;if(size>limit){await reader.cancel();return new Response('Artwork too large',{status:502})}parts.push(v.value)}
    return new Response(new Blob(parts,{type:mime}),{headers:{'Content-Type':mime,'Cache-Control':'public, max-age=86400','X-Content-Type-Options':'nosniff'}});
  }catch{return new Response('Artwork unavailable',{status:502})}
});
