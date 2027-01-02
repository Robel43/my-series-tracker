import {test,expect} from '@playwright/test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
const mime:Record<string,string>={'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'};
test('approved calendar, insights, edit and confirmed imported progress work in both themes',async({page},info)=>{
 const root=resolve('dist');const server=createServer(async(req,res)=>{
  const path=new URL(req.url!,'http://localhost').pathname;
  if(path==='/api/metadata/search'){res.writeHead(200,{'Content-Type':'application/json'});res.end('{"available":false}');return}
  const f=resolve(root,'.'+(path==='/'?'/index.html':path));if(!f.startsWith(root+sep)){res.writeHead(403);res.end();return}
  try{const bytes=await readFile(f);res.writeHead(200,{'Content-Type':mime[extname(f)]??'application/octet-stream'});res.end(bytes)}catch{res.writeHead(404);res.end()}
 });
 await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));const a=server.address();if(!a||typeof a==='string')throw Error('No server');
 const origin='http://127.0.0.1:'+a.port;const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.setViewportSize({width:360,height:800});await page.goto(origin+'/#more');
  const backup={version:4,platforms:[{name:'QA'}],entries:[{title:'Test series',type:'series',status:'watching',rating:8.75,tags:['Drama'],notes:'Keep original',dateAdded:'2020-01-01T12:00:00Z',totalSeasons:1,currentSeason:1,currentEpisode:2,episodesPerSeason:5}]};
  await page.locator('#backup-file').setInputFiles({name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});
  await page.getByRole('button',{name:'Confirm migration'}).click();await expect(page.getByTestId('entry-count')).toHaveText('1 titles stored');
  await page.getByLabel('New collection').fill('Weekend');await page.getByRole('button',{name:'Add',exact:true}).click();await expect(page.getByRole('button',{name:/Weekend/})).toBeVisible();
  await page.getByRole('navigation').getByRole('button',{name:'Home'}).click();await expect(page.locator('.feature.chosen')).toContainText('Test series');
  await page.getByRole('button',{name:'Set up episode tracking'}).click();await page.getByRole('button',{name:'Set up episode tracking'}).click();
  await page.getByRole('button',{name:'Optional details'}).click();
  await page.getByRole('button',{name:'Configure episodes manually'}).click();
  await page.getByLabel('Total episodes').fill('5');await page.getByLabel('Released',{exact:true}).fill('4');await page.getByLabel('Previously watched').fill('2');
  await page.getByLabel('Runtime (min)').fill('45');await page.getByLabel('Weekend',{exact:true}).check();
  await page.getByRole('button',{name:'Save changes'}).click();await expect(page.getByRole('button',{name:'Mark S1 · E3 watched'})).toBeVisible();
  await page.getByRole('button',{name:'Mark S1 · E3 watched'}).click();await expect(page.getByRole('button',{name:'Mark S1 · E4 watched'})).toBeVisible();
  await page.getByRole('button',{name:'Edit release S1 · E5'}).click();await page.getByLabel('Confirmed date').fill('2099-12-01');await page.getByRole('button',{name:'Save release'}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);await page.getByRole('navigation').getByRole('button',{name:'Home'}).click();
  await expect(page.locator('.feature.chosen .progress')).toContainText('3 / 5 watched');
  await expect(page.locator('.release-card')).toContainText('Test series');await page.screenshot({path:info.outputPath('home-dark.png')});
  await page.getByRole('navigation').getByRole('button',{name:'Calendar'}).click();await expect(page.locator('.calendar-day').first()).toBeVisible();
  await expect(page.getByRole('button',{name:'Export calendar'})).toBeEnabled();await page.getByRole('button',{name:'Next month'}).click();
  await page.getByRole('button',{name:'Previous month'}).click();await page.screenshot({path:info.outputPath('calendar-dark.png')});
  await page.getByRole('navigation').getByRole('button',{name:'Insights'}).click();await expect(page.locator('.insight-tile').filter({hasText:'Episodes'})).toContainText('1');
  await expect(page.locator('.genre-list')).toContainText('Drama');await page.screenshot({path:info.outputPath('insights-dark.png')});
  await page.getByRole('button',{name:'Light mode'}).click();await page.screenshot({path:info.outputPath('insights-light.png')});
  await page.getByRole('navigation').getByRole('button',{name:'Calendar'}).click();await page.screenshot({path:info.outputPath('calendar-light.png')});
  await page.getByRole('navigation').getByRole('button',{name:'Home'}).click();await page.screenshot({path:info.outputPath('home-light.png')});
  await page.getByRole('navigation').getByRole('button',{name:'Library'}).click();await page.getByLabel('Collection filter').selectOption({label:'Weekend'});
  await expect(page.locator('.title-card')).toHaveCount(1);await page.getByRole('button',{name:'Grid view'}).click();
  await page.screenshot({path:info.outputPath('library-grid-light.png')});
  for(const width of [320,390,768]){await page.setViewportSize({width,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)}
  expect(errors).toEqual([]);
 }finally{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()))}
});
