import {protect} from '../../../server/metadata-guard.js';
// Fixed public TVmaze endpoints, no tokens or arbitrary upstream URLs.
const json=(body,status=200,cache='no-store')=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':cache,'X-Content-Type-Options':'nosniff'}});
export const onRequest=protect('tvmaze',async function({request}){
 if(request.method!=='GET')return json({error:'Method not allowed.'},405);
 const url=new URL(request.url),resource=url.searchParams.get('resource'),id=url.searchParams.get('id'),q=(url.searchParams.get('q')??'').trim();
 let path;
 if(resource==='search'){if(q.length<2||q.length>120)return json({error:'Enter 2–120 characters.'},400);path='/search/shows?'+new URLSearchParams({q})}
 else if(['show','seasons','episodes','images'].includes(resource)&&/^[1-9]\d{0,8}$/.test(id??''))path='/shows/'+id+(resource==='show'?'':'/'+resource);
 else return json({error:'Invalid series lookup.'},400);
 try{
   const r=await fetch('https://api.tvmaze.com'+path,{headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(12000)});
   if(!r.ok)return json({error:r.status===429?'TVmaze is busy. Wait a few seconds and try again.':'TVmaze is unavailable. Try again or enter manually.'},r.status===429?429:502);
   const max=12*1024*1024;if(!r.body||Number(r.headers.get('content-length'))>max)return json({error:'Series response is too large.'},502);
   const reader=r.body.getReader(),parts=[];let count=0;
   while(true){const v=await reader.read();if(v.done)break;count+=v.value.length;if(count>max){await reader.cancel();return json({error:'Series response is too large.'},502)}parts.push(v.value)}
   const raw=JSON.parse(await new Blob(parts).text());
   return json(raw,200,resource==='search'?'no-store':'public, max-age=1800');
 }catch{return json({error:'TVmaze is unavailable. Check your connection or enter manually.'},502)}
});
