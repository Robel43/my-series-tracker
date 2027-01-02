import {test,expect} from '@playwright/test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
const mime:Record<string,string>={'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'};
test('phone-sized light/dark flows: exact ratings, series counts, latest Undo, search and grid',async({page},info)=>{
 const root=resolve('dist');const server=createServer(async(req,res)=>{
  const path=new URL(req.url!,'http://localhost').pathname;
  if(path==='/api/metadata/search'){res.writeHead(200,{'Content-Type':'application/json'});res.end('{"available":false}');return}
  const f=resolve(root,'.'+(path==='/'?'/index.html':path));if(!f.startsWith(root+sep)){res.writeHead(403);res.end();return}
  try{const bytes=await readFile(f);res.writeHead(200,{'Content-Type':mime[extname(f)]??'application/octet-stream'});res.end(bytes)}catch{res.writeHead(404);res.end()}
 });
 await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
 const a=server.address();if(!a||typeof a==='string')throw Error('No server');
 const origin='http://127.0.0.1:'+a.port;
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 try{
 await page.setViewportSize({width:360,height:800});
 await page.goto(origin);
 const assertBrand=async()=>{
  await expect(page.locator(".brand img")).toBeVisible();
  await expect.poll(()=>page.locator(".brand img").evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth===192)).toBe(true);
  expect(await page.locator(".brand").evaluate(el=>el.getBoundingClientRect().right<=document.querySelector(".top-actions")!.getBoundingClientRect().left)).toBe(true);
 };
 await assertBrand();
 await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content","#171C16");
 await page.getByRole('button',{name:'Add title',exact:true}).first().click();
 await page.getByRole('button',{name:'Series',exact:true}).click();
 await page.getByLabel('Title',{exact:true}).fill('Beyond the Horizon — extended title');
 await page.getByLabel('Status',{exact:true}).selectOption('watching');
 await page.getByRole('button',{name:'Optional details'}).click();
 await page.getByLabel('Rating (0–10)').fill('8.75');
 await page.getByRole('button',{name:'Configure episodes manually'}).click();
 await page.getByLabel('Total episodes').first().fill('3');
 await page.getByLabel('Released',{exact:true}).first().fill('3');
 await page.getByRole('button',{name:'Add season'}).click();
 await page.getByLabel('Total episodes').nth(1).fill('7');
 await page.getByLabel('Released',{exact:true}).nth(1).fill('1');
 await page.evaluate(()=>window.scrollTo(0,0));
 await page.screenshot({path:info.outputPath('series-form-dark.png'),fullPage:false});
 await page.getByRole('button',{name:'Save title'}).click();
 await expect(page.getByRole('heading',{name:'Beyond the Horizon — extended title'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Mark S1 · E1 watched'})).toBeVisible();
 await expect(page.getByLabel('Season',{exact:true})).toHaveValue('1');
 await page.evaluate(()=>window.scrollTo(0,0));
 await page.locator('.episode-row').first().scrollIntoViewIfNeeded();
 await expect(page.locator('.episode-row').first()).toBeInViewport({ratio:0.5});
 await expect(page.locator('.episode-row').first()).toContainText('S1 · E1');
 await page.screenshot({path:info.outputPath('series-details-dark.png'),fullPage:false});
 await page.getByRole('button',{name:'Mark S1 · E1 watched'}).click();
 await page.getByRole('button',{name:'Mark S1 · E2 watched'}).click();
 await page.getByRole('tab',{name:'Watch History'}).click();
 await expect(page.getByRole('button',{name:'Undo',exact:true})).toHaveCount(1);
 await expect(page.locator('.history-row').first()).toContainText('S1 · E2');
 await page.locator('.history-row').first().scrollIntoViewIfNeeded();
 await page.waitForTimeout(2000);
 await page.screenshot({path:info.outputPath('history-dark.png'),fullPage:false});
 await page.getByRole('button',{name:'Undo',exact:true}).click();
 await expect(page.getByRole('button',{name:'Mark S1 · E2 watched'})).toBeVisible();
 await page.getByRole('tab',{name:'Info'}).click();
 await expect(page.getByTestId('rating-display')).toHaveText('8.75/10');
 await page.getByRole('button',{name:'Light mode'}).click();
 await assertBrand();
 await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content','#F7F5EB');
 await page.getByRole('tab',{name:'Episodes'}).click();
 await expect(page.getByRole('tab',{name:'Episodes'})).toHaveAttribute('aria-selected','true');
 await page.evaluate(()=>window.scrollTo(0,0));
 await page.waitForTimeout(2000);
 await page.screenshot({path:info.outputPath('series-details-light.png'),fullPage:false});
 let sizes=await page.locator('.episode-row strong, .episode-row span').evaluateAll(nodes=>nodes.map(n=>parseFloat(getComputedStyle(n).fontSize)));
 expect(Math.min(...sizes)).toBeGreaterThanOrEqual(14);
 await page.getByRole('navigation').getByRole('button',{name:'Library'}).click();
 await page.getByRole('button',{name:'Grid view'}).click();
 await expect(page.getByRole('checkbox')).toHaveCount(0);
 await page.getByRole('button',{name:'Select',exact:true}).click();
 await expect(page.getByRole('checkbox')).toHaveCount(1);
 await page.getByRole('button',{name:/Cancel/}).click();
 await page.getByRole('button',{name:'Add title',exact:true}).click();
 await expect(page.getByText('Automatic metadata')).toBeVisible();
 await page.getByRole('button',{name:'Optional details'}).click();
 await page.getByLabel('Title',{exact:true}).fill('Silent City');
 await page.getByLabel('Rating (0–10)').fill('9.25');
 await page.getByRole('button',{name:'Save title'}).click();
 await expect(page.getByTestId('rating-display')).toHaveText('9.25/10');
 await expect(page.getByRole('tab')).toHaveCount(0);
 await page.evaluate(()=>window.scrollTo(0,0));
 await page.screenshot({path:info.outputPath('movie-details-light.png'),fullPage:false});
 await page.getByRole('navigation').getByRole('button',{name:'Library'}).click();
 await expect(page.getByRole('button',{name:'All',exact:true})).toHaveAttribute('aria-pressed','true');
 await page.getByRole('button',{name:'Open library search'}).click();
 expect(await page.locator('.search').evaluate(e=>getComputedStyle(e).flexDirection)).toBe('row');
 await page.screenshot({path:info.outputPath('grid-light.png'),fullPage:false});
 await page.getByLabel('Search library',{exact:true}).fill('Silent');
 await expect(page.locator('.title-card')).toHaveCount(1);
 await page.getByLabel('Search library',{exact:true}).fill('');
 for(const width of [320,360,390,768,1280]){
   await page.setViewportSize({width,height:844});
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
   await assertBrand();
 }
 expect(errors).toEqual([]);
 }finally{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()))}
});
