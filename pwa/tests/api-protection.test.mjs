import test from 'node:test';
import assert from 'node:assert/strict';
import {quotaFixture} from './quota-fixture.mjs';
import {reserveQuota,RATE_LIMITS,protect,boundedJson} from '../server/metadata-guard.js';
import {onRequest as search} from '../functions/api/metadata/search.js';
import {onRequest as movie} from '../functions/api/metadata/movie.js';
import {onRequest as art} from '../functions/api/metadata/artwork.js';
import {onRequest as tvmaze} from '../functions/api/metadata/tvmaze.js';
import {onRequest as wikipedia} from '../functions/api/metadata/wikidata.js';
import {onRequest as tvArt} from '../functions/api/metadata/tvmaze-artwork.js';
const req=(route,query,ip='203.0.113.10',headers={})=>new Request('https://beta.example/api/metadata/'+route+'?'+query,{headers:{'CF-Connecting-IP':ip,...headers}});
const envFor=(db=quotaFixture())=>({TMDB_METADATA_ENABLED:'1',TMDB_API_READ_TOKEN:'synthetic-test-only',METADATA_QUOTA:db});
test('atomic limiter shares global burst across clients, never debits a rejected call and resets windows',async()=>{
 const db=quotaFixture(),now=120;
 const client=await Promise.all(Array.from({length:25},()=>reserveQuota(db,'clientA',now)));
 assert.equal(client.filter(x=>x.allowed).length,RATE_LIMITS[0].client);
 const other=await Promise.all(Array.from({length:20},()=>reserveQuota(db,'clientB',now)));
 assert.equal(other.filter(x=>x.allowed).length,RATE_LIMITS[0].global-RATE_LIMITS[0].client);
 assert.equal(db.sqlite.prepare("SELECT used FROM metadata_quota WHERE bucket='g:10:12'").get().used,30);
 assert.equal((await reserveQuota(db,'clientA',now+10)).allowed,true);
 assert.equal((await reserveQuota(db,'clientC',now+10,2)).allowed,true);
});
test('minute and daily budgets enforce strict shared upper bounds even when callers rotate IPs',async()=>{
 const db=quotaFixture();
 for(let i=0;i<180;i++)assert.equal((await reserveQuota(db,'c'+i,600+Math.floor(i/30)*10)).allowed,true);
 assert.equal((await reserveQuota(db,'new',659)).allowed,false);
 assert.equal((await reserveQuota(db,'new',660)).allowed,true);
 // Drive daily limits with actual SQL in bounded bursts.
 const dayDB=quotaFixture();
 for(let i=0;i<3000;i++)assert.equal((await reserveQuota(dayDB,'c'+i,Math.floor(i/10)*10)).allowed,true);
 assert.equal((await reserveQuota(dayDB,'other',4000)).allowed,false);
 assert.equal((await reserveQuota(dayDB,'other',86400)).allowed,true);
 const per=quotaFixture();
 for(let i=0;i<1200;i++)assert.equal((await reserveQuota(per,'one',Math.floor(i/10)*10)).allowed,true);
 assert.equal((await reserveQuota(per,'one',4000)).allowed,false);
 assert.equal((await reserveQuota(per,'two',4000)).allowed,true);
});
test('TMDB fails closed with missing binding, missing table or database outage; health never exposes secret',async()=>{
 const original=globalThis.fetch;let upstream=0;globalThis.fetch=async()=>{upstream++;throw Error('not permitted')};
 try{
  const none={TMDB_METADATA_ENABLED:'1',TMDB_API_READ_TOKEN:'synthetic-test-only'};
  for(const [fn,r] of [[search,req('search','type=movie&q=Example')],[movie,req('movie','id=123')],[art,req('artwork','path=%2Fposter.jpg')]]){
   assert.equal((await fn({request:r,env:none})).status,503);
   assert.equal((await fn({request:r,env:envFor({prepare(){throw Error('offline')}})})).status,503);
  }
  const db=quotaFixture();db.sqlite.exec('DROP TABLE metadata_quota');
  assert.deepEqual(await (await search({request:req('search','check=1'),env:envFor(db)})).json(),{available:false,protectionReady:false});
  assert.deepEqual(await (await search({request:req('search','check=1'),env:{...envFor(),TMDB_METADATA_ENABLED:'0'}})).json(),{available:false,protectionReady:true});
  assert.deepEqual(await (await search({request:req('search','check=1'),env:envFor()})).json(),{available:true,protectionReady:true});
  assert.equal(upstream,0);
 }finally{globalThis.fetch=original}
});
test('all metadata routes reject methods, foreign browser origins, extra fields, duplicate parameters and arbitrary URLs before touching DB or provider',async()=>{
 const db={prepare(){assert.fail('db called')}};
 const targets=[[search,'search','type=movie&q=Example'],[movie,'movie','id=123'],[art,'artwork','path=%2Fposter.jpg'],[tvmaze,'tvmaze','resource=show&id=123'],[wikipedia,'wikidata','resource=movie&id=123'],[tvArt,'tvmaze-artwork','path=%2Fuploads%2Fimages%2Fmedium_portrait%2F1%2F123.jpg']];
 for(const [fn,route,q] of targets){
  const env=envFor(db);
  assert.equal((await fn({request:new Request(req(route,q),{method:'POST'}),env})).status,405);
  assert.equal((await fn({request:req(route,q,'203.0.113.10',{'Origin':'https://other.example'}),env})).status,403);
  assert.equal((await fn({request:req(route,q,'203.0.113.10',{'Sec-Fetch-Site':'cross-site'}),env})).status,403);
  assert.equal((await fn({request:req(route,q+'&upstream=https://evil.example',undefined),env})).status,400);
  assert.equal((await fn({request:req(route,q+'&'+q,undefined),env})).status,400);
 }
});
test('shared limiter covers cached and uncached routes; spoofing XFF cannot evade quota',async()=>{
 const env=envFor(),f=protect('movie',async()=>new Response('{}',{headers:{'Content-Type':'application/json'}}));
 const fixed=Date.now;Date.now=()=>120000;
 try{
  for(let i=0;i<20;i++)assert.equal((await f({request:req('movie','id=123',undefined,{'X-Forwarded-For':'1.2.3.'+i}),env})).status,200);
  const r=await f({request:req('movie','id=123',undefined,{'X-Forwarded-For':'8.8.8.8'}),env});assert.equal(r.status,429);assert.equal(r.headers.get('Retry-After'),'60');
  assert.equal((await f({request:req('movie','id=123','203.0.113.11'),env})).status,200);
  assert.ok(!JSON.stringify(env.METADATA_QUOTA.sqlite.prepare('SELECT * FROM metadata_quota').all()).includes('203.0.113.'));
 }finally{Date.now=fixed}
});
test('canonical cache only stores successful public responses, does not bypass disable flag or cache 429s',async()=>{
 const previous=globalThis.caches,cache=new Map(),work=[];let calls=0;
 globalThis.caches={default:{match:async r=>cache.get(r.url)?.clone(),put:async(r,v)=>cache.set(r.url,v.clone())}};
 const env=envFor(),f=protect('search',async()=>{calls++;return new Response('{}',{status:calls===2?429:200,headers:{'Content-Type':'application/json'}})});
 const invoke=async(q,e=env)=>{const r=await f({request:req('search',q),env:e,waitUntil:p=>work.push(p)});await Promise.all(work.splice(0));return r};
 try{
  assert.equal((await invoke('type=movie&q=Example')).headers.get('X-Metadata-Cache'),'MISS');
  assert.equal((await invoke('q=%20Example%20&type=movie')).headers.get('X-Metadata-Cache'),'HIT');
  assert.equal(calls,1);
  assert.equal((await invoke('type=movie&q=Example',{...env,TMDB_METADATA_ENABLED:'0'})).status,503);
  assert.equal((await invoke('type=movie&q=Other')).status,429);
  assert.equal((await invoke('type=movie&q=Other')).status,200);
  assert.equal(calls,3);
  assert.equal(cache.size,2);
  assert.ok([...cache.keys()].every(k=>!k.includes('Example')&&!k.includes('synthetic-test-only')));
 }finally{globalThis.caches=previous}
});
test('oversized JSON provider responses reject before buffering or on stream limit',async()=>{
 await assert.rejects(boundedJson(new Response('{}',{headers:{'content-length':'1000'}}),16),/too large/);
 await assert.rejects(boundedJson(new Response('x'.repeat(20)),16),/too large/);
 assert.deepEqual(await boundedJson(new Response('{"ok":true}'),32),{ok:true});
});
