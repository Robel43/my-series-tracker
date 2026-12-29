import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import {createDatabase,readLocalSnapshot} from '../src/db.mjs';
import {normalizeSearch,normalizeSeries,imagePath} from '../src/metadata.mjs';
import {addManualTitle,editTitle,markWatched,getNextEpisode} from '../src/tracker.mjs';
import {updateEpisodeRelease,releaseItems} from '../src/library-tools.mjs';
import {onRequest as artwork} from '../functions/api/metadata/tvmaze-artwork.js';
const show={id:123,name:'Synthetic title',premiered:'2020-01-01',image:{medium:'https://static.tvmaze.com/uploads/images/medium_portrait/1/123.jpg'},genres:['Drama'],averageRuntime:42};
const seasons=[{number:1,episodeOrder:3},{number:2,episodeOrder:2},{number:3,episodeOrder:null}];
const episodes=[{season:1,number:1,name:'Pilot',airdate:'2020-01-01'},{season:1,number:2,name:'Second',airdate:'2020-01-08'},{season:1,number:3,name:'Third',airdate:'2099-01-01'},{season:2,number:1,name:'Pending',airdate:null},{season:0,number:1,name:'Special'}];
test('TVmaze converts numbered episodes, dates, planned counts and artwork; unknown seasons stay unknown',()=>{
 const search=normalizeSearch([{show},{show:{id:-1,name:'bad'}}]);assert.equal(search.length,1);assert.equal(search[0].year,'2020');
 const m=normalizeSeries(show,seasons,episodes,[{type:'background',main:true,resolutions:{original:{url:'https://static.tvmaze.com/uploads/images/original_untouched/2/456.jpg'}}}],'2026-12-29');
 assert.equal(m.totalEpisodes,5);assert.equal(m.knownSeasons,3);assert.equal(m.partial,true);assert.equal(m.nextReleaseDate,'2099-01-01');assert.equal(m.seasons[1].episodes[0].airDate,null);assert.match(m.backdropPath,/456.jpg$/);assert.equal(m.runtimeMinutes,42);
 assert.equal(imagePath('https://static.tvmaze.com.evil.example/uploads/images/medium_portrait/1/123.jpg'),null);
 assert.equal(imagePath('https://static.tvmaze.com/uploads/images/medium_portrait/1/123.jpg?x=1'),null);
});
test('metadata fills dated episodes, preserves watch history, manual dates, personal fields and existing IDs on refresh',async()=>{
 const db=createDatabase('metadata-'+crypto.randomUUID());try{
  const m=normalizeSeries(show,seasons,episodes,[],'2026-12-29');const episodeMetadata=m.seasons.flatMap(s=>s.episodes.map(e=>({...e,season:s.number})));
  const id=await addManualTitle(db,{type:'series',title:show.name,status:'watching',rating:8.75,notes:'Keep me',platform:'Custom',metadataId:m.id,metadataProvider:'tvmaze',premiereDate:m.premiereDate,seasons:[{count:3,released:2},{count:2,released:0}],episodeMetadata});
  let snap=await readLocalSnapshot(db);snap.episodes.sort((a,b)=>a.seasonNumber-b.seasonNumber||a.number-b.number);assert.equal(snap.entries[0].metadataProvider,'tvmaze');assert.equal(snap.episodes.length,5);assert.equal(snap.episodes[0].episodeName,'Pilot');assert.equal(snap.episodes[2].released,false);assert.equal(snap.episodes[3].airDate,null);
  const first=getNextEpisode(snap.episodes,[]);await markWatched(db,id,first.id);
  await updateEpisodeRelease(db,id,snap.episodes[2].id,{airDate:'2099-02-01',released:false});snap=await readLocalSnapshot(db);snap.episodes.sort((a,b)=>a.seasonNumber-b.seasonNumber||a.number-b.number);
  await editTitle(db,id,{...snap.entries[0],seasons:[{count:4,released:2},{count:2,released:0}],episodeMetadata:[{season:1,number:1,name:'New name',airDate:'2021-01-01'},{season:1,number:3,name:'Third',airDate:'2099-03-01'},{season:1,number:4,name:'Fourth',airDate:'2099-04-01'}]});
  const after=await readLocalSnapshot(db);assert.equal(after.entries[0].rating,8.75);assert.equal(after.entries[0].notes,'Keep me');assert.deepEqual(after.viewingEvents,snap.viewingEvents);assert.ok(snap.episodes.every(e=>after.episodes.some(x=>x.id===e.id)));assert.equal(after.episodes.find(e=>e.id===first.id).airDate,'2020-01-01');assert.equal(after.episodes.find(e=>e.id===snap.episodes[2].id).airDate,'2099-02-01');assert.ok(releaseItems(after.entries,after.episodes).some(e=>e.date==='2099-04-01'));
 }finally{await db.delete()}
});
test('TVmaze artwork proxy rejects external and traversal paths without network',async()=>{
 for(const path of ['https://evil.example/image.jpg','/uploads/images/medium_portrait/1/../123.jpg','/uploads/images/medium_portrait/1/123.svg']){
  const r=await artwork({request:new Request('https://app.example/api?'+new URLSearchParams({path}))});assert.equal(r.status,400);
 }
});
test('series proxy rejects arbitrary endpoint and invalid id / query',async()=>{
 const {onRequest}=await import('../functions/api/metadata/tvmaze.js');
 for(const args of [{resource:'https://evil.example'},{resource:'show',id:'../foo'},{resource:'search',q:'x'}]){
  const r=await onRequest({request:new Request('https://app.example/api?'+new URLSearchParams(args))});assert.equal(r.status,400)
 }
});
