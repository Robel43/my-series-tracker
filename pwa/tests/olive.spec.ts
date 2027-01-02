import {test,expect} from '@playwright/test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
const mime:Record<string,string>={'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'};
test('Olive Archive poster deck cycles across a large library; grid, details and themes remain usable',async({page},info)=>{
 const root=resolve('dist'),server=createServer(async(req,res)=>{
  const path=new URL(req.url!,'http://localhost').pathname;
  if(path==='/api/metadata/search'){res.writeHead(200,{'Content-Type':'application/json'});res.end('{"available":false}');return}
  const file=resolve(root,'.'+(path==='/'?'/index.html':path));
  if(!file.startsWith(root+sep)){res.writeHead(403);res.end();return}
  try{const data=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]??'application/octet-stream'});res.end(data)}catch{res.writeHead(404);res.end()}
 });
 await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
 const a=server.address();if(!a||typeof a==='string')throw Error('No server');
 const origin='http://127.0.0.1:'+a.port;
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const nav=(name:string)=>page.getByRole('navigation').getByRole('button',{name,exact:true}).click();
 try{
  await page.setViewportSize({width:390,height:844});await page.goto(origin+'/#more');
  const records=['First Signal','Northern Line','Wild Atlas','The Quiet City','After the Rain'].map(title=>({title,type:'series',status:'watching',platform:'QA',rating:8.75,notes:'Preserved',dateAdded:'2020-01-01T12:00:00Z',totalSeasons:2,currentSeason:1,currentEpisode:2,episodesPerSeason:8}));
  const backup={version:4,platforms:[{name:'QA'}],entries:records};
  await page.locator('#backup-file').setInputFiles({name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});
  await page.getByRole('button',{name:'Confirm migration'}).click();
  await expect(page.getByTestId('entry-count')).toHaveText('5 titles stored');
  await nav('Home');
  await expect(page.locator('.deck-poster.front')).toHaveCount(1);
  const start=await page.locator('.deck-poster.front').getAttribute('aria-label');
  const seen=new Set([start]);
  for(let i=0;i<5;i++){await page.getByRole('button',{name:'Next title',exact:true}).click();seen.add(await page.locator('.deck-poster.front').getAttribute('aria-label'))}
  expect(seen.size).toBe(5);
  await expect(page.locator('.deck-poster.front')).toHaveAttribute('aria-label',start!);
  await page.getByRole('button',{name:'Previous title',exact:true}).click();
  await expect(page.locator('.deck-poster.front')).not.toHaveAttribute('aria-label',start!);
  await page.screenshot({path:info.outputPath('olive-home-dark.png')});
  await page.getByRole('button',{name:'Light mode'}).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme','light');
  await page.screenshot({path:info.outputPath('olive-home-light.png')});
  await nav('Library');
  await expect(page.locator('.poster-grid .title-card')).toHaveCount(5);
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await page.screenshot({path:info.outputPath('olive-library-light.png')});
  await page.getByRole('button',{name:'Dark mode'}).click();
  await page.screenshot({path:info.outputPath('olive-library-dark.png')});
  await page.getByRole('button',{name:'List view'}).click();await expect(page.locator('.list-card')).toHaveCount(5);
  await page.getByRole('button',{name:'Grid view'}).click();
  await page.getByRole('button',{name:'Open library search'}).click();await page.getByLabel('Search library').fill('Northern');await expect(page.locator('.title-card')).toHaveCount(1);
  await page.locator('.title-card .card-button').click();await expect(page.getByRole('heading',{name:'Northern Line'})).toBeVisible();
  await expect(page.locator('.archive-detail .detail-identity')).toBeVisible();
  await page.getByRole('tab',{name:'Info'}).click();await expect(page.getByTestId('rating-display')).toHaveText('8.75/10');
  await page.getByRole('tab',{name:'Episodes'}).click();
  await page.screenshot({path:info.outputPath('olive-details-dark.png')});
  await page.getByRole('button',{name:'Light mode'}).click();await page.screenshot({path:info.outputPath('olive-details-light.png')});
  for(const width of [320,360,390,768,1280]){await page.setViewportSize({width,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)}
  await page.reload();await expect(page.locator('html')).toHaveAttribute('data-theme','light');await expect(page.getByRole('heading',{name:'Northern Line'})).toBeVisible();
  expect(errors).toEqual([]);
 } finally {server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()))}
});
