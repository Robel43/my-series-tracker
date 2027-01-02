import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import {createDatabase,readLocalSnapshot} from '../src/db.mjs';
import {addManualTitle,markWatched,getNextEpisode,undoLatestWatch} from '../src/tracker.mjs';
import {chooseMatch,applyMetadata,refreshMetadata} from '../src/auto-metadata.mjs';
import {currentPosition,updateTracking} from '../src/progress.mjs';
import {progressOf} from '../src/library-tools.mjs';
import {shortDescription} from '../src/metadata.mjs';
const match={provider:'tvmaze',id:42,title:'Test Galaxy',year:'2020'};
const meta={...match,description:'<p>Across the stars.</p>',premiereDate:'2020-01-01',genres:['Drama'],runtimeMinutes:42,posterPath:'/poster',nextReleaseDate:'2099-01-01',seasons:[{number:1,count:4,episodes:[{number:1,name:'One',airDate:'2020-01-01'},{number:2,name:'Two',airDate:'2020-01-02'},{number:3,name:'Three',airDate:'2020-01-03'},{number:4,name:'Future',airDate:'2099-01-01'}]}]};
const withDb=async fn=>{const db=createDatabase('auto-'+crypto.randomUUID());try{await fn(db)}finally{await db.delete()}};
test('automatic match only accepts unique title and disambiguating year; synopsis is short plain text',()=>{
 assert.equal(chooseMatch('Test Galaxy',[match]).id,42);assert.equal(chooseMatch('Test Galaxy',[match,{...match,id:43,year:'2024'}]),null);assert.equal(chooseMatch('Test Galaxy (2024)',[match,{...match,id:43,year:'2024'}]).id,43);assert.equal(chooseMatch('Galaxy',[match]),null);assert.equal(shortDescription('<p>Hello &amp; welcome</p>'),'Hello & welcome');assert.ok(shortDescription('word '.repeat(100)).length<=240);
});
test('new titles auto-enrich without approval and retain local progress, manual artwork and ratings',async()=>withDb(async db=>{
 const id=await addManualTitle(db,{title:match.title,type:'series',status:'on_hold',rating:8.75,notes:'Keep',coverArt:'data:image/png;base64,AAAA',trackingPosition:{season:1,episode:2}});
 const success=await refreshMetadata(db,id,null,{search:async()=>[match],load:async()=>meta,seriesArt:async()=>{throw Error('do not replace user artwork')}});
 assert.equal(success,true);const s=await readLocalSnapshot(db),entry=s.entries[0];assert.equal(entry.status,'on_hold');assert.equal(entry.rating,8.75);assert.equal(entry.notes,'Keep');assert.equal(entry.coverArt,'data:image/png;base64,AAAA');assert.equal(entry.description,'Across the stars.');assert.equal(s.episodes.length,4);assert.equal(progressOf(s.episodes,s.viewingEvents,entry.trackingPosition).watched,2);assert.equal(s.viewingEvents.length,0);assert.equal(getNextEpisode(s.episodes,[],Date.now(),entry.trackingPosition).number,3);
 await updateTracking(db,id,{status:'watching',position:{season:1,episode:1}});const e2=s.episodes.find(e=>e.number===2);const first=await markWatched(db,id,e2.id);assert.ok(first);await undoLatestWatch(db,id,first);assert.deepEqual((await db.table('entries').get(id)).trackingPosition,{season:1,episode:1});await assert.rejects(updateTracking(db,id,{status:'watching',position:{season:1,episode:4}}),/not been released/);
}));
test('existing legacy progress remains undated and a later refresh preserves existing episode IDs and history',async()=>withDb(async db=>{
 const id=await addManualTitle(db,{title:match.title,type:'series',status:'watching'});await db.table('entries').update(id,{legacyProgress:{currentSeason:1,currentEpisode:2,totalSeasons:1}});
 const original=await db.table('entries').get(id);await applyMetadata(db,original,meta);let now=await readLocalSnapshot(db);assert.deepEqual(currentPosition(now.entries[0],now.episodes,now.viewingEvents),{season:1,episode:2});assert.equal(now.viewingEvents.length,0);await markWatched(db,id,now.episodes.find(x=>x.number===3).id);now=await readLocalSnapshot(db);
 await applyMetadata(db,now.entries[0],{...meta,seasons:[{...meta.seasons[0],count:5}]});
 const after=await readLocalSnapshot(db);assert.deepEqual(after.viewingEvents,now.viewingEvents);assert.ok(now.episodes.every(x=>after.episodes.some(y=>x.id===y.id)));assert.equal(after.episodes.length,5);
}));
test('ambiguous or unavailable metadata does not overwrite saved records',async()=>withDb(async db=>{
 const id=await addManualTitle(db,{title:match.title,type:'series',status:'watching'});assert.equal(await refreshMetadata(db,id,null,{search:async()=>[match,{...match,id:43}],load:async()=>{throw Error('unexpected')}}),false);const orig=await db.table('entries').get(id);assert.equal(orig.metadataState,'ambiguous');assert.equal(orig.metadataId,undefined);assert.equal(await db.table('episodes').count(),0);
}));
test('keyless movie metadata preserves personal data and has no series structure',async()=>withDb(async db=>{
 const id=await addManualTitle(db,{title:'Example Film',type:'movie',status:'completed',rating:9.5});const m={id:123,provider:'wikidata',title:'Example Film',year:'2020'};assert.equal(await refreshMetadata(db,id,null,{search:async()=>[m],load:async()=>({...m,premiereDate:'2020-10-01',runtimeMinutes:100,description:'2020 adventure film',posterPath:'Poster.png',artCredit:{file:'Poster.png',license:'CC BY 4.0',credit:'Creator'}}),poster:async()=> 'data:image/jpeg;base64,AAAA'}),true);const s=await readLocalSnapshot(db);assert.equal(s.entries[0].status,'completed');assert.equal(s.entries[0].rating,9.5);assert.equal(s.entries[0].artCredit.credit,'Creator');assert.equal(s.episodes.length,0);
}));
