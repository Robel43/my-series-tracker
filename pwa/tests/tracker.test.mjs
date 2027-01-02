import {quotaFixture} from './quota-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import {createDatabase,readLocalSnapshot} from '../src/db.mjs';
import {addManualTitle,formatRating,getNextEpisode,latestWatch,markWatched,undoLatestWatch,updateRating} from '../src/tracker.mjs';
import {onRequest} from '../functions/api/metadata/search.js';
import {onRequest as artwork} from '../functions/api/metadata/artwork.js';
const dbTest=async(fn)=>{const db=createDatabase('test-'+crypto.randomUUID());try{await fn(db)}finally{await db.delete()}};
const input={title:'Beyond the Horizon',type:'series',status:'watching',rating:8.75,seasons:[{count:3,released:3},{count:7,released:1}]};
test('ratings retain decimal and zero precision without star conversion', async()=>dbTest(async db=>{
  const id=await addManualTitle(db,{...input,type:'movie'});
  assert.equal(formatRating((await db.table('entries').get(id)).rating),'8.75/10');
  await updateRating(db,id,0);assert.equal(formatRating((await db.table('entries').get(id)).rating),'0/10');
  await updateRating(db,id,9.125);assert.equal(formatRating((await db.table('entries').get(id)).rating),'9.125/10');
  await assert.rejects(updateRating(db,id,10.1));assert.equal(formatRating((await db.table('entries').get(id)).rating),'9.125/10');
  await updateRating(db,id,null);assert.equal(formatRating((await db.table('entries').get(id)).rating),'Not rated');
}));
test('manual season structure supports different episode totals and no fabricated dates', async()=>dbTest(async db=>{
  const id=await addManualTitle(db,input);
  const snapshot=await readLocalSnapshot(db);
  assert.deepEqual(snapshot.seasons.sort((a,b)=>a.number-b.number).map(x=>x.episodeCount),[3,7]);
  assert.equal(snapshot.episodes.length,10);
  assert.equal(snapshot.episodes.filter(x=>x.released).length,4);
  assert.ok(snapshot.episodes.every(x=>x.airDate===null));
  assert.equal(snapshot.viewingEvents.length,0);
  assert.equal(snapshot.entries[0].id,id);
  await assert.rejects(addManualTitle(db,{...input,seasons:[{count:2,released:3}]}));
  assert.equal(await db.table('entries').count(),1);
}));
test('exact next episode, no future release, no duplications, latest-only undo across season boundary',async()=>dbTest(async db=>{
 const id=await addManualTitle(db,input);
 const episodes=await db.table('episodes').where('entryId').equals(id).toArray();
 const events=()=>db.table('viewingEvents').where('entryId').equals(id).toArray();
 const first=getNextEpisode(episodes,[]);assert.equal(first.number,1);assert.equal(first.seasonNumber,1);
 const results=await Promise.allSettled([markWatched(db,id,first.id),markWatched(db,id,first.id)]);
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
 for(let i=0;i<3;i++){const next=getNextEpisode(episodes,await events());await markWatched(db,id,next.id)}
 const all=await events();assert.equal(all.length,4);assert.equal(latestWatch(all).seasonNumber,2);assert.equal(getNextEpisode(episodes,all),null);
 await assert.rejects(undoLatestWatch(db,id,all.find(x=>x.sequence===1).id),/latest/);
 await undoLatestWatch(db,id,latestWatch(all).id);
 const next=getNextEpisode(episodes,await events());assert.equal(next.seasonNumber,2);assert.equal(next.number,1);
}));
test('movie has no episodes; undo restores original status',async()=>dbTest(async db=>{
 const id=await addManualTitle(db,{...input,type:'movie',status:'plan_to_watch'});
 assert.equal(await db.table('episodes').count(),0);
 const event=await markWatched(db,id);
 assert.equal((await db.table('entries').get(id)).status,'completed');
 await assert.rejects(markWatched(db,id));
 await undoLatestWatch(db,id,event);
 assert.equal((await db.table('entries').get(id)).status,'plan_to_watch');
 assert.equal(await db.table('viewingEvents').count(),0);
}));
test('online search availability and validation, no token in response',async()=>{
 const request=q=>new Request('https://beta.example/api/metadata/search?'+q);
 assert.equal((await (await onRequest({request:request('check=1'),env:{}})).json()).available,false);
 assert.equal((await onRequest({request:request('q=abc&type=series'),env:{}})).status,503);
 assert.equal((await onRequest({request:request('q=abc&type=evil'),env:{TMDB_API_READ_TOKEN:'test-only',TMDB_METADATA_ENABLED:'1',METADATA_QUOTA:quotaFixture()}})).status,400);
 const fetchOriginal=globalThis.fetch;
 try{
 globalThis.fetch=async(url,opts)=>{assert.equal(url.origin,'https://api.themoviedb.org');assert.equal(url.pathname,'/3/search/tv');assert.equal(url.searchParams.get('query'),'A & B');assert.equal(opts.headers.Authorization,'Bearer test-only');return new Response(JSON.stringify({results:[{id:15,name:'Example',first_air_date:'2024-01-02',overview:'Short text',poster_path:'/example.jpg',secret:'private'}]}),{status:200})};
 const response=await onRequest({request:request('q=A%20%26%20B&type=series'),env:{TMDB_API_READ_TOKEN:'test-only',TMDB_METADATA_ENABLED:'1',METADATA_QUOTA:quotaFixture()}});
 assert.equal(response.status,200);const body=await response.text();assert.ok(!body.includes('test-only')&&!body.includes('private'));assert.equal(JSON.parse(body).results[0].title,'Example');assert.equal(JSON.parse(body).results[0].posterPath,'/example.jpg');
 globalThis.fetch=async()=>new Response('blocked',{status:429});
 assert.equal((await onRequest({request:request('q=abc&type=movie'),env:{TMDB_API_READ_TOKEN:'test-only',TMDB_METADATA_ENABLED:'1',METADATA_QUOTA:quotaFixture()}})).status,429);
 }finally{globalThis.fetch=fetchOriginal}
});

test('optional poster proxy is gated, rejects arbitrary paths and enforces provider origin and content',async()=>{
 const request=path=>new Request('https://beta.example/api/metadata/artwork?'+new URLSearchParams({path}));
 const env={TMDB_API_READ_TOKEN:'secret-token',TMDB_METADATA_ENABLED:'1',METADATA_QUOTA:quotaFixture()};
 assert.equal((await artwork({request:request('/abc.jpg'),env:{TMDB_API_READ_TOKEN:'secret-token'}})).status,503);
 assert.equal((await artwork({request:request('/../../evil.jpg'),env})).status,400);
 const prior=globalThis.fetch;
 try{
  globalThis.fetch=async(url,opts)=>{assert.equal(url.href,'https://image.tmdb.org/t/p/w500/abc.jpg');assert.equal(opts.redirect,'error');return new Response(new Uint8Array([255,216,255]),{headers:{'Content-Type':'image/jpeg'}})};
  const ok=await artwork({request:request('/abc.jpg'),env});assert.equal(ok.status,200);assert.equal(ok.headers.get('Content-Type'),'image/jpeg');
  globalThis.fetch=async()=>new Response('html',{headers:{'Content-Type':'text/html'}});
  assert.equal((await artwork({request:request('/abc.jpg'),env})).status,502);
 }finally{globalThis.fetch=prior}
});
