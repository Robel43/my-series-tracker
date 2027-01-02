import {test,expect} from '@playwright/test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
const mime:Record<string,string>={'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
test('Olive Archive smart library, returns, duplicate checks and rewatch in both themes',async({page},info)=>{
 const root=resolve('dist'),show={id:43,name:'Return Example',premiered:'2020-01-01',status:'Running',genres:['Drama'],summary:'A test series.'};
 let tmdbAvailable=false;
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url!,'http://localhost'),path=url.pathname;
  if(path==='/api/metadata/search'){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({available:tmdbAvailable,protectionReady:true}));return}
  if(path==='/api/metadata/tvmaze'){const resource=url.searchParams.get('resource');const payload=resource==='search'?[{show}]:resource==='show'?show:resource==='seasons'?[{number:1,episodeOrder:1,premiereDate:'2020-01-01'},{number:2,episodeOrder:1,premiereDate:'2099-01-01'}]:resource==='episodes'?[{season:1,number:1,name:'First',airdate:'2020-01-01'},{season:2,number:1,name:'Return',airdate:'2099-01-01'}]:[];res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(payload));return}
  if(path==='/api/metadata/wikidata'){res.writeHead(200,{'Content-Type':'application/json'});res.end('{"results":[]}');return}
  const file=resolve(root,'.'+(path==='/'?'/index.html':path));if(!file.startsWith(root+sep)){res.writeHead(403);res.end();return}
  try{const bytes=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]??'application/octet-stream'});res.end(bytes)}catch{res.writeHead(404);res.end()}
 });
 await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));const a=server.address();if(!a||typeof a==='string')throw Error('No server');const origin='http://127.0.0.1:'+a.port;
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const nav=(name:string)=>page.getByRole('navigation').getByRole('button',{name,exact:true}).click();
 try{
  await page.setViewportSize({width:360,height:800});await page.goto(origin);
  await page.getByRole('button',{name:'Add title',exact:true}).first().click();await page.getByRole('button',{name:'Series',exact:true}).click();await page.getByLabel('Title',{exact:true}).fill('Return Example');await page.getByLabel('Status',{exact:true}).selectOption('completed');await page.getByLabel('Last watched episode',{exact:true}).fill('1');await page.getByRole('button',{name:'Save title'}).click();
  await expect(page.locator('.tracking-extras')).toContainText('New season announced');await expect(page.getByLabel('Watch status')).toHaveValue('completed');
  await nav('Home');await expect(page.getByRole('heading',{name:'Returning series'})).toBeVisible();await expect(page.locator('.returning-row')).toContainText('Season 2');
  await page.getByRole('button',{name:'View returning series'}).click();await expect(page.getByLabel('Collection filter')).toHaveValue('smart:returning');await expect(page.locator('.title-card')).toHaveCount(1);
  await page.getByLabel('Collection filter').selectOption('');
  await page.getByRole('button',{name:'Add title',exact:true}).click();await page.getByLabel('Title',{exact:true}).fill('Rewatch Example');
  await page.getByRole('button',{name:'Optional details'}).click();await page.getByLabel('Rating (0–10)').fill('9.5');await page.getByLabel('Franchise / series group').fill('Example franchise');
  await page.getByRole('button',{name:'Save title'}).click();await expect(page.getByRole('heading',{name:'Rewatch Example'})).toBeVisible();
  await nav('Home');await expect(page.getByRole('heading',{name:'Ready to start'})).toBeVisible();await page.locator('.ready-strip').getByRole('button',{name:/Rewatch Example/}).click();
  await page.getByRole('button',{name:'Mark watched',exact:true}).click();await expect(page.locator('.history-row')).toHaveCount(1);
  await page.getByRole('button',{name:'Start rewatch',exact:true}).click();await page.getByRole('dialog',{name:'Start rewatch'}).getByRole('button',{name:'Start rewatch'}).click();await expect(page.getByText('Viewing pass 2',{exact:true})).toBeVisible();await expect(page.locator('.history-row')).toHaveCount(1);
  await page.getByRole('button',{name:'Mark watched',exact:true}).click();await expect(page.locator('.history-row')).toHaveCount(2);await expect(page.locator('.history-row').first()).toContainText('Pass 2');await expect(page.getByTestId('rating-display')).toHaveText('9.5/10');
  await page.getByRole('button',{name:'Undo',exact:true}).click();await expect(page.locator('.history-row')).toHaveCount(1);await expect(page.locator('.history-row')).toContainText('Pass 1');
  await nav('Library');await page.getByLabel('Sort library').selectOption('rating');await expect(page.locator('.title-card').first()).toContainText('Rewatch Example');
  await page.getByLabel('Collection filter').selectOption('smart:rated');await expect(page.locator('.title-card')).toHaveCount(1);
  await page.getByLabel('Collection filter').selectOption('');await page.getByLabel('Sort library').selectOption('franchise');await expect(page.getByRole('heading',{name:'Example franchise'})).toBeVisible();
  await page.getByRole('button',{name:'Add title',exact:true}).click();await page.getByLabel('Title',{exact:true}).fill('Rewatch Example');await expect(page.getByText('Already in library')).toBeVisible();await expect(page.getByRole('button',{name:'Save title'})).toBeDisabled();
  await page.getByRole('button',{name:'Open existing'}).click();await expect(page.getByRole('heading',{name:'Rewatch Example'})).toBeVisible();
  tmdbAvailable=true;await nav('More');await expect(page.getByText('Movie metadata: TMDB connected')).toBeVisible();
  const logo=page.getByAltText('The Movie Database',{exact:true});await expect(logo).toBeVisible();await expect.poll(()=>logo.evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>0)).toBe(true);
  await expect(page.getByText('Travis Bell · CC BY-SA 4.0')).toBeVisible();
  await page.getByLabel('New collection').fill('Test Shelf');await page.getByRole('button',{name:'Add',exact:true}).click();await expect(page.getByRole('button',{name:/Test Shelf/})).toBeVisible();
  await nav('Library');await page.getByLabel('Sort library').selectOption('rating');await page.getByRole('button',{name:'Select',exact:true}).click();await page.getByRole('checkbox',{name:'Select Rewatch Example'}).check();await page.getByLabel('Add selected to collection').selectOption({label:'Test Shelf'});await page.getByLabel('Collection filter').selectOption({label:'Test Shelf'});await expect(page.locator('.title-card')).toHaveCount(1);
  await page.getByLabel('Collection filter').selectOption('');await page.screenshot({path:info.outputPath('smart-library-dark.png')});
  await page.getByRole('button',{name:'Light mode'}).click();await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content','#F7F5EB');await page.screenshot({path:info.outputPath('smart-library-light.png')});
  for(const width of [320,360,390,768,1280]){await page.setViewportSize({width,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)}
  expect(errors).toEqual([]);
 }finally{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()))}
});
