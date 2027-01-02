import {quotaFixture} from './quota-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import {createDatabase,readLocalSnapshot,exportFoundation} from '../src/db.mjs';
import {addManualTitle,markWatched,undoLatestWatch,startRewatch,getNextEpisode,editTitle} from '../src/tracker.mjs';
import {releaseState,countdown,sortTitles,inSmartCollection,findDuplicate,bulkLibrary,cycleEvents} from '../src/smart-library.mjs';
import {inspectSnapshot,restoreSnapshot} from '../src/snapshot.mjs';
import {applyMetadata} from '../src/auto-metadata.mjs';
import {saveCollection} from '../src/library-tools.mjs';
const withDb=async fn=>{const db=createDatabase('smart-'+crypto.randomUUID());try{await fn(db)}finally{await db.delete()}};
const title={id:'a',type:'series',title:'Example',status:'completed',trackingPosition:{season:1,episode:2}};
const eps=[{id:'e1',seasonNumber:1,number:1,released:true},{id:'e2',seasonNumber:1,number:2,released:true},{id:'e3',seasonNumber:2,number:1,airDate:'2099-03-01',released:false}];
test('release countdown and returning season derivation preserve status and avoid invented releases',()=>{
 assert.equal(countdown('2027-01-03','2027-01-02'),'Tomorrow');assert.equal(countdown('2027-01-02','2027-01-02'),'Today');assert.equal(countdown('2027-01-03','2027-01-04'),null);
 let state=releaseState(title,eps,[],'2027-01-02');assert.equal(state.returning,true);assert.equal(state.label,'New season announced');assert.equal(state.laterSeason,2);assert.equal(state.date,'2099-03-01');assert.equal(title.status,'completed');
 state=releaseState(title,eps,[],'2099-03-02');assert.equal(state.label,'New season available');
 assert.equal(releaseState({...title,providerSeriesStatus:'Ended'},eps.slice(0,2),[],'2027-01-02').state,'ended');
 assert.equal(releaseState(title,eps.slice(0,2),[],'2027-01-02').state,'season_completed');
 assert.equal(releaseState({...title,providerAnnouncedSeasons:[{number:2,premiereDate:null}]},eps.slice(0,2),[],'2027-01-02').returning,true);
 assert.equal(releaseState({...title,trackingPosition:{season:1,episode:1}},eps,[],'2027-01-02').returning,false);
});
test('library sorting and virtual collections respect ratings, real watch dates, upcoming releases',()=>{
 const a={id:'a',title:'Zulu',type:'movie',status:'plan_to_watch',rating:9,dateAdded:'2020-01-01'};
 const b={id:'b',title:'Alpha',type:'movie',status:'completed',rating:0,dateAdded:'2021-01-01'};
 const ev=[{entryId:'b',watchedAt:'2025-01-01'}];
 assert.deepEqual(sortTitles([a,b],'title',ev).map(x=>x.id),['b','a']);
 assert.deepEqual(sortTitles([a,b],'rating',ev).map(x=>x.id),['a','b']);
 assert.deepEqual(sortTitles([a,b],'recent_watched',ev).map(x=>x.id),['b','a']);
 assert.deepEqual(sortTitles([a,b],'recent_added',ev).map(x=>x.id),['b','a']);
 assert.equal(inSmartCollection(a,'rated',[],[]),true);assert.equal(inSmartCollection(b,'unwatched_movies',[],ev),false);assert.equal(inSmartCollection(title,'returning',eps,[],'2027-01-02'),true);
});
test('duplicate detection is atomic and permits distinctly dated versions without deleting old records',async()=>withDb(async db=>{
 const input={title:'The Example (2020)',type:'movie',status:'watching'};const id=await addManualTitle(db,input);
 await assert.rejects(addManualTitle(db,{...input,title:'The EXAMPLE'}),/already/);
 const other=await addManualTitle(db,{...input,title:'The Example (2024)'});
 await assert.rejects(editTitle(db,other,{...input,title:'The Example (2020)'}),/already/);
 await addManualTitle(db,{...input,allowDuplicate:true});assert.equal(await db.table('entries').count(),3);
 assert.equal((await db.table('entries').get(id)).title,input.title);
}));
test('movie rewatch creates a distinct event, undo only removes latest pass and restored backup retains both',async()=>withDb(async db=>{
 const id=await addManualTitle(db,{title:'Rewatch Film',type:'movie',status:'watching',notes:'Keep',rating:9.25});
 const prior=await markWatched(db,id);const before=await db.table('viewingEvents').get(prior);
 await startRewatch(db,id);let e=await db.table('entries').get(id);assert.equal(e.status,'watching');assert.equal(e.watchCycle,1);assert.equal(e.rating,9.25);assert.equal(e.notes,'Keep');
 await assert.rejects(undoLatestWatch(db,id,prior),/Previous viewing/);
 const second=await markWatched(db,id);let s=await readLocalSnapshot(db);assert.equal(s.viewingEvents.length,2);assert.deepEqual(s.viewingEvents.find(x=>x.id===prior),before);
 assert.equal(cycleEvents(s.entries[0],s.viewingEvents).length,1);
 const backup=await exportFoundation(db);assert.equal(inspectSnapshot(backup).summary.events,2);
 const restored=createDatabase('restore-'+crypto.randomUUID());try{await restoreSnapshot(restored,backup);assert.equal(await restored.table('viewingEvents').count(),2)}finally{await restored.delete()}
 await undoLatestWatch(db,id,second);assert.deepEqual(await db.table('viewingEvents').get(prior),before);assert.equal((await db.table('entries').get(id)).status,'watching');
}));
test('series rewatch starts from first released episode and no prior event is overwritten',async()=>withDb(async db=>{
 const id=await addManualTitle(db,{title:'Rewatch Series',type:'series',status:'watching',seasons:[{count:2,released:2}]});
 const eps=await db.table('episodes').toArray(),first=eps.find(e=>e.number===1),second=eps.find(e=>e.number===2);
 await markWatched(db,id,first.id);await markWatched(db,id,second.id);const old=await db.table('viewingEvents').toArray();
 await startRewatch(db,id);const entry=await db.table('entries').get(id);assert.deepEqual(entry.trackingPosition,{season:1,episode:0});assert.equal(getNextEpisode(eps,cycleEvents(entry,old),Date.now(),entry.trackingPosition).id,first.id);
 const latest=await markWatched(db,id,first.id);assert.equal(await db.table('viewingEvents').count(),3);assert.equal((await db.table('viewingEvents').get(latest)).watchCycle,1);
 assert.ok(old.every(e=>e.id!==latest));await undoLatestWatch(db,id,latest);assert.deepEqual(await db.table('viewingEvents').toArray(),old);
}));
test('bulk updates append collection membership, queue metadata and preserve existing history',async()=>withDb(async db=>{
 const x=await saveCollection(db,null,'Original'),y=await saveCollection(db,null,'New');const id=await addManualTitle(db,{title:'Bulk Example',type:'movie',status:'watching',collectionIds:[x],rating:8});
 await bulkLibrary(db,[id,id],{status:'on_hold',collectionId:y,refresh:true});const e=await db.table('entries').get(id);assert.deepEqual(e.collectionIds,[x,y]);assert.equal(e.metadataRetryAt,0);assert.equal(e.rating,8);assert.equal(e.status,'on_hold');
}));
test('provider return information adds seasons without status or personal progress changes',async()=>withDb(async db=>{
 const id=await addManualTitle(db,{title:'Example',type:'series',status:'completed',trackingPosition:{season:1,episode:2},seasons:[{count:2,released:2}]});
 const entry=await db.table('entries').get(id);await applyMetadata(db,entry,{provider:'tvmaze',id:32,title:'Example',seriesStatus:'Running',announcedSeasons:[{number:1,premiereDate:'2020-01-01'},{number:2,premiereDate:'2099-03-01'}],seasons:[{number:1,count:2,episodes:[]},{number:2,count:1,episodes:[{number:1,airDate:'2099-03-01',name:'Return'}]}]});
 const s=await readLocalSnapshot(db);assert.equal(s.entries[0].status,'completed');assert.deepEqual(s.entries[0].trackingPosition,entry.trackingPosition);assert.equal(s.viewingEvents.length,0);assert.equal(releaseState(s.entries[0],s.episodes,[],'2027-01-02').returning,true);
}));
test('TMDB movie metadata endpoint is secret-gated and returns bounded franchise, not cast or tokens',async()=>{
 const {onRequest}=await import('../functions/api/metadata/movie.js');const request=new Request('https://app.example/api/metadata/movie?id=123');
 assert.equal((await onRequest({request,env:{}})).status,503);
 const old=globalThis.fetch;try{
  globalThis.fetch=async(url,opts)=>{assert.match(String(url),/^https:\/\/api.themoviedb.org\/3\/movie\/123/);assert.equal(opts.headers.Authorization,'Bearer test-only');return new Response(JSON.stringify({id:123,title:'Film',belongs_to_collection:{id:99,name:'Film Collection'},release_date:'2020-01-01',poster_path:'/poster.jpg',backdrop_path:'/backdrop.jpg',overview:'Short description',runtime:100,genres:[{name:'Drama'}],cast:['Private'],token:'test-only'}))};
  const r=await onRequest({request,env:{TMDB_METADATA_ENABLED:'1',TMDB_API_READ_TOKEN:'test-only',METADATA_QUOTA:quotaFixture()}});assert.equal(r.status,200);const body=await r.json();assert.equal(body.franchise,'Film Collection');assert.equal(body.posterPath,'/poster.jpg');assert.equal(body.backdropPath,'/backdrop.jpg');assert.equal(body.cast,undefined);assert.equal(body.token,undefined);
 }finally{globalThis.fetch=old}
});
