import {test,expect} from '@playwright/test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
const mime:Record<string,string>={'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'};
test('series lookup fills artwork, dates and episodes and keeps personal info on refresh',async({page},info)=>{
 const root=resolve('dist'),poster=await readFile(resolve(root,'seriestracker-pink-192.png'));
 const url='https://static.tvmaze.com/uploads/images/medium_portrait/1/123.png';
 const show={id:42,name:'Test Galaxy',premiered:'2020-01-01',image:{medium:url},genres:['Drama'],averageRuntime:43,summary:'<p>A short voyage through the galaxy.</p>'};
 const payload=(resource:string|null)=>resource==='search'?[{show}]:resource==='show'?show:resource==='seasons'?[{number:1,episodeOrder:3},{number:2,episodeOrder:1}]:resource==='episodes'?[{season:1,number:1,name:'Pilot',airdate:'2020-01-01'},{season:1,number:2,name:'Chapter two',airdate:'2020-01-02'},{season:1,number:3,name:'Future',airdate:'2099-01-01'}]:[];
 const server=createServer(async(req,res)=>{
  const path=new URL(req.url!,'http://localhost').pathname;
  if(path==='/api/metadata/search'){res.writeHead(200,{'Content-Type':'application/json'});res.end('{"available":false}');return}
  if(path==='/api/metadata/wikidata'){const resource=new URL(req.url!,'http://localhost').searchParams.get('resource');if(resource==='artwork'){res.writeHead(200,{'Content-Type':'image/png'});res.end(poster);return}res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(resource==='search'?{results:[{provider:'wikidata',id:199,title:'Fictional Film',year:'2020'}]}:{provider:'wikidata',id:199,title:'Fictional Film',premiereDate:'2020-02-02',runtimeMinutes:92,description:'A short film about travel.',posterPath:'Test.png',artCredit:{file:'Test.png',license:'CC BY 4.0',credit:'Test creator'}}));return}
  if(path==='/api/metadata/tvmaze'){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(payload(new URL(req.url!,'http://localhost').searchParams.get('resource'))));return}
  if(path==='/api/metadata/tvmaze-artwork'){res.writeHead(200,{'Content-Type':'image/png'});res.end(poster);return}
  const file=resolve(root,'.'+(path==='/'?'/index.html':path));if(!file.startsWith(root+sep)){res.writeHead(403);res.end();return}
  try{const bytes=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]??'application/octet-stream'});res.end(bytes)}catch{res.writeHead(404);res.end()}
 });
 await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));const a=server.address();if(!a||typeof a==='string')throw Error('No server');const origin='http://127.0.0.1:'+a.port;
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('https://static.tvmaze.com/**',r=>r.fulfill({contentType:'image/png',body:poster}));
 try{
  await page.setViewportSize({width:360,height:800});await page.goto(origin+'/#home');
  await page.getByRole('button',{name:'Add title',exact:true}).first().click();await page.getByRole('button',{name:'Series',exact:true}).click();await page.getByLabel('Title',{exact:true}).fill('Test Galaxy');
  await expect(page.getByText('Automatic metadata')).toBeVisible();
  await expect(page.locator('form input[required]')).toHaveCount(0);
  await page.getByLabel('Status',{exact:true}).selectOption('watching');
  await page.getByRole('button',{name:'Optional details'}).click();await page.getByLabel('Rating (0–10)').fill('8.75');await page.getByLabel('Notes',{exact:true}).fill('Personal note');
  await page.getByRole('button',{name:'Save title'}).click();
  await expect(page.getByRole('heading',{name:'Test Galaxy'})).toBeVisible();
  await expect(page.locator('.episode-row').first()).toContainText('Pilot');
  await expect(page.locator('.detail-identity .art img')).toHaveAttribute('src',/^data:image\/jpeg;base64,/);
  await expect(page.getByText('A short voyage through the galaxy.',{exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Use details'})).toHaveCount(0);
  await page.getByRole('button',{name:'Mark S1 · E1 watched'}).click();await expect(page.getByRole('button',{name:'Mark S1 · E2 watched'})).toBeVisible();
  await page.getByRole('button',{name:/Last watched S1 · E1/}).click();
  await page.getByLabel('Last watched episode',{exact:true}).fill('0');
  await page.getByRole('button',{name:'Save progress'}).click();await expect(page.getByRole('button',{name:'Mark S1 · E1 watched'})).toBeVisible();
  await page.getByRole('button',{name:'Mark S1 · E1 watched'}).click();await expect(page.getByRole('button',{name:'Mark S1 · E2 watched'})).toBeVisible();
  await page.getByRole('tab',{name:'Watch History'}).click();await expect(page.locator('.history-row')).toHaveCount(1);
  await page.getByRole('tab',{name:'Info'}).click();await expect(page.getByTestId('rating-display')).toHaveText('8.75/10');await expect(page.getByText('Personal note',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Change match'}).click();await page.getByRole('button',{name:'Search',exact:true}).click();await page.getByRole('button',{name:/Test Galaxy/}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('tab',{name:'Episodes'}).click();await expect(page.getByRole('button',{name:'Mark S1 · E2 watched'})).toBeVisible();
  await page.getByRole('button',{name:'Light mode'}).click();await page.waitForTimeout(350);await page.screenshot({path:info.outputPath('metadata-details-light.png')});await page.getByRole('navigation').getByRole('button',{name:'Home'}).click();await expect(page.locator('.deck-poster.front .art img')).toHaveAttribute('src',/^data:image\/jpeg;base64,/);await page.screenshot({path:info.outputPath('metadata-home-light.png')});
  for(const width of [320,390,768]){await page.setViewportSize({width,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)}
  await page.getByRole('button',{name:'Add title',exact:true}).click();
  await page.getByLabel('Title',{exact:true}).fill('Fictional Film');
  await page.getByRole('button',{name:'Save title'}).click();
  await expect(page.getByRole('heading',{name:'Fictional Film'})).toBeVisible();
  await expect(page.locator('.movie-hero .art img')).toHaveAttribute('src',/^data:image\/jpeg;base64,/);
  await expect(page.getByText('A short film about travel.',{exact:true})).toBeVisible();
  await expect(page.getByText('Test creator · CC BY 4.0')).toBeVisible();
  await expect(page.getByRole('tab')).toHaveCount(0);
  await page.getByLabel('Watch status').selectOption('completed');
  await expect(page.getByText('✓ Watched',{exact:true})).toBeVisible();
  expect(errors).toEqual([]);
 }finally{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()))}
});
