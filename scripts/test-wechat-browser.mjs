import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile,mkdir } from 'node:fs/promises';
import { resolve,sep } from 'node:path';
import assert from 'node:assert/strict';
import { layout } from '../wechat/src/layout.mjs';
import { solve } from '../dist/index.js';

const root=resolve('build/black-white-sudoku-wechat-1.0.2');
const harness={'/':'test/wechat/harness.html','/wx-mock.js':'test/wechat/browser-wx.js','/worker-bridge.js':'test/wechat/browser-worker.js'};
const server=createServer(async(req,res)=>{
  try{const path=new URL(req.url,'http://local').pathname;let file=harness[path];if(!file){file=resolve(root,'.'+path);if(!file.startsWith(root+sep))throw Error('outside root');}
    const body=await readFile(file);res.writeHead(200,{'Content-Type':path==='/'?'text/html':'text/javascript'});res.end(body);
  }catch{res.writeHead(404);res.end('not found');}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));let browser,page;
const errors=[];
try{
  browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH}:{})});
  const context=await browser.newContext({viewport:{width:375,height:812},deviceScaleFactor:2});page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});
  const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('takuzu.wechat.v1')));
  const tap=async(rect)=>page.mouse.click(rect.x+rect.w/2,rect.y+rect.h/2);
  const geometry=async(hint=false)=>{const v=page.viewportSize(),s=await page.evaluate(()=>window.__safe||{top:24,bottom:20});return layout(v.width,v.height,s.top,s.bottom,hint,s.capsuleBottom||0);};
  const waitResize=()=>page.waitForFunction(()=>{const c=document.querySelector('canvas'),d=Math.max(1,Math.min(devicePixelRatio,3));return c.width===Math.round(innerWidth*d)&&c.height===Math.round(innerHeight*d);});
  const button=async(id,hint=false)=>tap((await geometry(hint)).buttons.find(r=>r.id===id));
  const tapCell=async(index)=>{const s=(await saved()).session,b=(await geometry()).board,k=b.w/s.size;await page.mouse.click(b.x+(index%s.size+.5)*k,b.y+(Math.floor(index/s.size)+.5)*k);};
  await page.goto(`http://127.0.0.1:${server.address().port}/`);await page.waitForFunction(()=>!!localStorage.getItem('takuzu.wechat.v1'));assert.deepEqual(errors,[]);
  await mkdir('test-results',{recursive:true});await page.screenshot({path:'test-results/wechat-home.png'});
  const p=(await saved()).puzzle,i=p.clues.cells.indexOf(-1);await tapCell(i);await tapCell(i);assert.equal((await saved()).session.cells[i],1);
  await button('undo');assert.equal((await saved()).session.cells[i],-1);await button('redo');assert.equal((await saved()).session.cells[i],1);
  await page.reload();await page.waitForFunction(index=>JSON.parse(localStorage.getItem('takuzu.wechat.v1')).session.cells[index]===1,i);
  const view=page.viewportSize(),normal=layout(view.width,view.height,24,20);
  const openSizes=()=>page.mouse.click(view.width-60,normal.tabsY+15);
  const chooseSize=async(size)=>{
    await openSizes();
    const choice=page.getByRole('button',{name:`${size} × ${size}`,exact:true});
    if(!await choice.isVisible())await page.getByRole('button',{name:'更多尺寸（14 / 16）',exact:true}).click();
    await choice.click();
  };
  const beforeSize=await saved();
  await openSizes();await page.getByRole('button',{name:'取消',exact:true}).click();assert.deepEqual(await saved(),beforeSize);
  await openSizes();await page.getByRole('button',{name:'更多尺寸（14 / 16）',exact:true}).click();
  await page.screenshot({path:'test-results/wechat-more-sizes.png'});
  await page.getByRole('button',{name:'取消',exact:true}).click();assert.deepEqual(await saved(),beforeSize);
  await chooseSize(16);await page.getByRole('button',{name:'取消',exact:true}).click();assert.deepEqual(await saved(),beforeSize);
  for(const size of [4,6,8,10,12,14,16]){
    await chooseSize(size);
    if(await page.getByRole('button',{name:'开始新题',exact:true}).isVisible())await page.getByRole('button',{name:'开始新题',exact:true}).click();
    assert.equal((await saved()).session.size,size);assert.equal((await saved()).session.cells.length,size*size);
  }
  assert.equal(await page.evaluate(()=>window.__actionSheets.every(items=>items.length<=6)),true);
  await page.reload();await page.waitForFunction(()=>JSON.parse(localStorage.getItem('takuzu.wechat.v1')).session.size===16);
  await page.screenshot({path:'test-results/wechat-16x16.png'});
  await chooseSize(8);
  const small=(await saved()).puzzle,solution=solve(small.clues).solutions[0];
  for(let k=0;k<solution.cells.length;k++)if(small.clues.cells[k]===-1){await tapCell(k);if(solution.cells[k]===1)await tapCell(k);}
  assert.equal((await saved()).session.complete,true);
  await page.waitForFunction(()=>window.__canvasText.includes('解开了，漂亮！'));
  assert.equal(await page.locator('#modal').isVisible(),false);
  await page.screenshot({path:'test-results/wechat-complete.png'});
  const finished=await saved();
  await tap(normal.result.card);assert.deepEqual(await saved(),finished);
  await tap(normal.digits);assert.deepEqual(await saved(),finished);
  await page.waitForFunction(()=>!window.__canvasText.includes('解开了，漂亮！'));
  await page.mouse.click(view.width/2,normal.statusY);
  await page.waitForFunction(()=>window.__canvasText.includes('解开了，漂亮！'));
  for(const [width,height,top,bottom,capsuleBottom] of [[320,568,20,0,64],[390,844,47,34,91],[430,932,59,34,103]]){
    await page.evaluate(value=>{window.__safe=value;},{top,bottom,capsuleBottom});await page.setViewportSize({width,height});await waitResize();
    await page.screenshot({path:`test-results/wechat-complete-${width}.png`});
    assert.equal(await page.evaluate(()=>window.__canvasText.includes('解开了，漂亮！')),true);
  }
  await page.evaluate(()=>{window.__safe={top:24,bottom:20};});await page.setViewportSize(view);await waitResize();
  await tap(normal.result.dismiss);assert.equal(Object.keys((await saved()).records).length,1);
  await page.mouse.click(view.width-60,normal.tabsY+15);await page.getByRole('button',{name:'6 × 6',exact:true}).click();
  await button('hint');await page.waitForFunction(()=>JSON.parse(localStorage.getItem('takuzu.wechat.v1')).session.hints===1);
  let l=layout(view.width,view.height,24,20,true);await page.screenshot({path:'test-results/wechat-hint.png'});
  await page.mouse.move(l.panelBody.x+60,l.panelBody.y+l.panelBody.h-10);await page.mouse.down();await page.mouse.move(l.panelBody.x+60,l.panelBody.y-120,{steps:8});await page.mouse.up();
  await page.screenshot({path:'test-results/wechat-hint-scrolled.png'});await tap(l.apply);assert.ok((await saved()).session.history.length>0);
  await tap(l.close);
  for(const [width,height] of [[320,568],[390,844],[430,932]]){
    await page.setViewportSize({width,height});await waitResize();await page.screenshot({path:`test-results/wechat-${width}.png`});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }
  // Verify native capsule insets and hint scrolling on the shortest phone, too.
  await page.evaluate(()=>{window.__safe={top:47,bottom:34,capsuleBottom:122};});await page.setViewportSize({width:390,height:844});await waitResize();
  await page.screenshot({path:'test-results/wechat-capsule-safe.png'});
  await page.evaluate(()=>{window.__safe={top:20,bottom:0,capsuleBottom:64};});await page.setViewportSize({width:320,height:568});await waitResize();
  await button('hint');await page.waitForFunction(()=>JSON.parse(localStorage.getItem('takuzu.wechat.v1')).session.hints===2);
  await page.screenshot({path:'test-results/wechat-short-hint.png'});
  const shortBody=(await geometry(true)).panelBody;
  const firstDiagram=await page.evaluate(body=>{
    const circles=window.__canvasArcs.filter(p=>p.x>=body.x&&p.x<=body.x+body.w&&p.y>=body.y);
    const first=Math.min(...circles.map(p=>p.y));return circles.filter(p=>Math.abs(p.y-first)<1);
  },shortBody);
  assert.ok(firstDiagram.length>0);
  assert.ok(firstDiagram.every(p=>p.y-p.r>=shortBody.y&&p.y+p.r<=shortBody.y+shortBody.h),'first hint diagram must be completely visible on the short phone');
  assert.deepEqual(errors,[]);console.log('WeChat Canvas simulation passed: built package, seven sizes, safe capsule spacing, centered board, Canvas result card/input isolation/reopening, real Worker hints and phone layouts.');
}catch(error){console.error(errors);if(page)await page.screenshot({path:'test-results/wechat-failure.png'});throw error;}
finally{if(browser)await browser.close();await new Promise(done=>server.close(done));}
