import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('approved brand manifest preserves installed PWA identity and valid icon dimensions',()=>{
  const manifest=JSON.parse(readFileSync('public/manifest.webmanifest','utf8'));
  assert.equal(manifest.id,'./');
  assert.equal(manifest.start_url,'./');
  assert.equal(manifest.scope,'./');
  assert.equal(manifest.short_name,'SeriesTracker');
  assert.deepEqual(manifest.icons.map(x=>[x.sizes,x.purpose]),[['192x192','any'],['512x512','any'],['512x512','maskable']]);
  for(const icon of manifest.icons){
    assert.match(icon.src,/^\.\/seriestracker-pink-/);
    const png=readFileSync('public/'+icon.src.slice(2));
    assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    assert.equal(png.subarray(12,16).toString(),'IHDR');
    assert.equal(png.readUInt32BE(16)+'x'+png.readUInt32BE(20),icon.sizes);
    if(icon.purpose==='maskable')assert.ok([2,3].includes(png[25]),'maskable icon must be opaque');
  }
  for(const size of [192,512]){
    assert.deepEqual(readFileSync('public/icon-'+size+'.png'),readFileSync('public/seriestracker-pink-'+size+'.png'));
  }
});

test('approved TMDB logo is bundled unchanged and credited locally rather than hotlinked',async()=>{
 const {readFileSync}=await import('node:fs');
 const {createHash}=await import('node:crypto');
 const logo=readFileSync(new URL('../public/tmdb-attribution.svg',import.meta.url));
 assert.equal(createHash('sha1').update(logo).digest('hex'),'d6f7f0323283bf92471217d16e517181ff203cbf');
 const source=readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
 assert.match(source,/src="\.\/tmdb-attribution\.svg"/);
 assert.match(source,/Travis Bell · CC BY-SA 4\.0/);
 assert.match(source,/This product uses the TMDB API but is not endorsed or certified by TMDB/);
});
