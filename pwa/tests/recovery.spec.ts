import {test,expect} from '@playwright/test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
const mime:Record<string,string>={'.html':'text/html','.js':'application/javascript','.css':'text/css','.webmanifest':'application/manifest+json','.png':'image/png'};

test('Cloudflare redirect recovery: repair an already installed, broken worker without deleting library data',async({page,context,browserName})=>{
  const root=resolve('dist');
  const fixed=await readFile(resolve(root,'sw.js'),'utf8');
  const assets=fixed.match(/const ASSETS = (\[.*?\]);/)?.[1];
  if(!assets)throw Error('Generated asset list not found');
  const legacy=(await readFile('tests/fixtures/redirected-worker.js','utf8')).replace('__REVISION__','legacy-cloudflare-redirect-test').replace('__PRECACHE_ASSETS__',assets);
  let fixedDeploy=false;
  const server=createServer(async(req,res)=>{
    const pathname=new URL(req.url!,'http://localhost').pathname;
    if(pathname==='/index.html'){res.writeHead(308,{Location:'/','Cache-Control':'no-store'});res.end();return}
    if(pathname==='/sw.js'){res.writeHead(200,{'Content-Type':'application/javascript','Cache-Control':'no-cache'});res.end(fixedDeploy?fixed:legacy);return}
    const f=resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
    if(!f.startsWith(root+sep)){res.writeHead(403);res.end();return;}
    try{const data=await readFile(f);res.writeHead(200,{'Content-Type':mime[extname(f)]??'application/octet-stream','Cache-Control':'no-store'});res.end(data)}
    catch{res.writeHead(404);res.end()}
  });
  await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
  const address=server.address();if(!address||typeof address==='string')throw Error('No server address');
  const origin='http://127.0.0.1:'+address.port;
  const date='2026-12-01T08:00:00.000Z';
  const backup=JSON.stringify({version:4,exportedAt:date,platforms:[{name:'QA'}],entries:[{title:'Preserved after recovery',type:'series',status:'watching',platform:'QA',rating:8.75,notes:'QA data',tags:[],dateAdded:date,updatedAt:date,totalSeasons:3,currentSeason:2,currentEpisode:4,episodesPerSeason:10,nextReleaseDate:null,completedAt:null}]});
  try{
    // Initial visit is still successful before the legacy worker controls it.
    await page.goto(origin+'/#more');
    await expect(page.getByTestId('entry-count')).toHaveText('0 titles stored');
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:45000});
    const before=await page.evaluate(async()=>{
      const name=(await caches.keys()).find(k=>k.includes('legacy-cloudflare-redirect-test'))!;
      const r=await (await caches.open(name)).match(new URL('/index.html',location.origin));
      return {redirected:r?.redirected,finalUrl:r?.url};
    });
    expect(before.redirected).toBe(true);
    expect(before.finalUrl).toBe(origin+'/');
    await page.locator('#backup-file').setInputFiles({name:'qa.json',mimeType:'application/json',buffer:Buffer.from(backup)});
    await page.getByRole('button',{name:'Confirm migration'}).click();
    await expect(page.getByTestId('entry-count')).toHaveText('1 titles stored');
    // Demonstrate the failure with an independent new window in Chromium.
    // Other engines differ in navigation error reporting.
    const launch=await context.newPage();
    if(browserName==='chromium'){
      await expect(launch.goto(origin+'/')).rejects.toThrow(/ERR_FAILED|ERR_ABORTED/);
    }else{
      await launch.goto(origin+'/').catch(()=>{});
    }
    // Publish a fixed worker. An explicit browser update check models what
    // a browser does on subsequent launch; no in-app approval is needed.
    fixedDeploy=true;
    // Cache creation/deletion occurs during activation and is not, by
    // itself, proof that the new worker controls the old client yet.
    await page.evaluate(async()=>{
      const registration=await navigator.serviceWorker.getRegistration();
      if(!registration)throw Error('No registration');
      const original=navigator.serviceWorker.controller;
      const controlled=new Promise<void>((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('Updated worker did not take control')),30000);
        const check=()=>{
          if(navigator.serviceWorker.controller && navigator.serviceWorker.controller!==original){
            clearTimeout(timer);
            navigator.serviceWorker.removeEventListener('controllerchange',check);
            resolve();
          }
        };
        navigator.serviceWorker.addEventListener('controllerchange',check);
      });
      await registration.update();
      await controlled;
    });
    await page.waitForFunction(async()=>{
      const registration=await navigator.serviceWorker.getRegistration();
      return registration?.active?.state==='activated' && navigator.serviceWorker.controller?.state==='activated';
    },{},{timeout:45000});
    await page.waitForFunction(async()=>{
      const names=await caches.keys();
      const fixedName=names.find(n=>n.startsWith('seriestracker-pwa:')&&!n.includes('legacy-cloudflare-redirect-test'));
      if(!fixedName||names.some(n=>n.includes('legacy-cloudflare-redirect-test')))return false;
      const shell=await (await caches.open(fixedName)).match(new URL('/',location.origin));
      return !!shell?.ok&&!shell.redirected;
    },{},{timeout:45000});
    // Close the error page, just as on a phone. Reopen from the same profile,
    // not a fresh profile: existing local data must remain available.
    await launch.close();
    const recovered=await context.newPage();
    await recovered.goto(origin+'/#more');
    await expect(recovered.getByTestId('entry-count')).toHaveText('1 titles stored');
    await recovered.reload();
    await expect(recovered.getByTestId('entry-count')).toHaveText('1 titles stored');
    // Database and exact source remain unchanged, unlike clearing site data.
    const original=await recovered.evaluate(()=>new Promise<string>((resolve,reject)=>{
      const r=indexedDB.open('SeriesTrackerPWA');r.onerror=()=>reject(r.error);
      r.onsuccess=()=>{const db=r.result;const q=db.transaction('migrations').objectStore('migrations').getAll();q.onsuccess=()=>{resolve(q.result[0].originalText);db.close()};q.onerror=()=>reject(q.error)};
    }));
    expect(original).toBe(backup);
    await recovered.close();
  }finally{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));}
});
