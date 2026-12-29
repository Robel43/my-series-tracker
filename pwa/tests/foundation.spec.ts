import { test, expect } from '@playwright/test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
const mime:Record<string,string>={'.html':'text/html','.js':'application/javascript','.css':'text/css','.webmanifest':'application/manifest+json','.png':'image/png'};

const date='2026-12-01T08:00:00.000Z';
const backup={version:4,exportedAt:date,platforms:[{name:'QA'}],entries:[{title:'Synthetic title',type:'series',status:'watching',platform:'QA',rating:7,notes:'አማርኛ',tags:['Drama'],dateAdded:date,updatedAt:date,totalSeasons:3,currentSeason:2,currentEpisode:4,episodesPerSeason:10,nextReleaseDate:null,completedAt:null}]};
const source=JSON.stringify(backup);
test('preview, explicitly import, reject duplicate and conflicting imports, then offline reload', async ({page})=>{
  const root=resolve('dist');let disconnected=false;let nextRevision=false;
  const server=createServer(async (req,res)=>{
    if(disconnected){res.writeHead(503,{'Cache-Control':'no-store'});res.end('Test server offline');return;}
    const pathname=new URL(req.url!,'http://localhost').pathname;
    // Match Cloudflare Pages' production HTML canonicalization.
    if(pathname==='/index.html'){res.writeHead(308,{Location:'/','Cache-Control':'no-store'});res.end();return;}
    const f=resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
    if(!f.startsWith(root+sep)){res.writeHead(403);res.end();return;}
    try{
      let content=await readFile(f);
      if(nextRevision&&pathname==='/sw.js') content=Buffer.from(content.toString().replace(/const CACHE = PREFIX \+ '[0-9a-f]+';/,"const CACHE = PREFIX + 'next-tested-revision';"));
      res.writeHead(200,{'Content-Type':mime[extname(f)]??'application/octet-stream','Cache-Control':'no-store'});
      res.end(content);
    }catch{res.writeHead(404);res.end();}
  });
  await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
  const address=server.address();if(!address||typeof address==='string')throw Error('No server address');
  const origin='http://127.0.0.1:'+address.port;
  try{

  const pageErrors:string[]=[];page.on('pageerror',e=>pageErrors.push(e.message));
  await page.goto(origin+'/#more');
  await expect(page.getByTestId('entry-count')).toHaveText('0 titles stored');
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:45000});
  const cachedShell=await page.evaluate(async()=>{const name=(await caches.keys()).find(k=>k.startsWith('seriestracker-pwa:'));const c=await caches.open(name!);const r=await c.match(new URL('./',location.origin));return {ok:r?.ok,redirected:r?.redirected,legacy:!!(await c.match(new URL('/index.html',location.origin)))}});
  expect(cachedShell).toEqual({ok:true,redirected:false,legacy:false});
  const cachedBrand=await page.evaluate(async()=>{const name=(await caches.keys()).find(k=>k.startsWith('seriestracker-pwa:'));const cache=await caches.open(name!);const manifest=await (await cache.match(new URL('/manifest.webmanifest',location.origin)))!.json();return Promise.all(manifest.icons.map(async(icon:{src:string})=>{const r=await cache.match(new URL(icon.src,location.origin));return !!r?.ok&&r.headers.get('content-type')?.includes('image/png')}));});
  expect(cachedBrand).toEqual([true,true,true]);
  await page.reload();
  await expect(page.getByTestId('entry-count')).toHaveText('0 titles stored');
  const input=page.locator('#backup-file');
  const pick=async(text:string)=>input.setInputFiles({name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(text)});
  await pick('{');await expect(page.getByRole('alert')).toContainText('Invalid backup');
  await pick(source);await expect(page.getByTestId('import-preview')).toBeVisible();
  await expect(page.getByTestId('entry-count')).toHaveText('0 titles stored');
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  await expect(page.getByTestId('entry-count')).toHaveText('0 titles stored');
  await pick(source);await page.getByRole('button',{name:'Confirm migration'}).click();
  await expect(page.getByTestId('entry-count')).toHaveText('1 titles stored');
  await expect(page.getByTestId('migration-status')).toContainText('Migration completed');
  await pick(source);await page.getByRole('button',{name:'Confirm migration'}).click();
  await expect(page.getByTestId('migration-status')).toContainText('already imported');
  const modified=structuredClone(backup);modified.entries[0].notes='different';
  await pick(JSON.stringify(modified));await page.getByRole('button',{name:'Confirm migration'}).click();
  await expect(page.getByRole('alert')).toContainText('not empty');
  await expect(page.getByTestId('entry-count')).toHaveText('1 titles stored');
  const serialized=await page.evaluate(()=>new Promise<string>((resolve,reject)=>{
     const r=indexedDB.open('SeriesTrackerPWA');r.onerror=()=>reject(r.error);
     r.onsuccess=()=>{const db=r.result;const tx=db.transaction('migrations');const q=tx.objectStore('migrations').getAll();q.onsuccess=()=>{resolve(q.result[0].originalText);db.close()};q.onerror=()=>reject(q.error)};
  }));
  expect(serialized).toBe(source);
  // Service worker supplies the verified shell and its assets with network disabled.
  disconnected=true;
  await page.goto(origin+'/?offline-test=1#more',{waitUntil:'domcontentloaded'});
  await expect(page.getByTestId('entry-count')).toHaveText('1 titles stored');
  await expect.poll(()=>page.locator('.brand img').evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth===192)).toBe(true);
  disconnected=false;
  nextRevision=true;
  await page.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();if(!r)throw Error('No worker registration');await r.update();});
  await page.getByRole('button',{name:'Apply available update'}).click({timeout:45000});
  await expect(page.getByTestId('entry-count')).toHaveText('1 titles stored');
  await expect(page.getByRole('button',{name:'Apply available update'})).toHaveCount(0);
  expect(pageErrors).toEqual([]);
  }finally{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));}
});
