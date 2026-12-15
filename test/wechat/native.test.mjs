import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { layout } from '../../wechat/src/layout.mjs';
import { solve, verifyPublished } from '../../dist/index.js';
import { bootBundle, mockWx } from './mock.mjs';
import { WechatGame, STORAGE_KEY } from '../../wechat/src/game.mjs';

const root = 'build/black-white-sudoku-wechat-1.0.2';
const bank = JSON.parse(await readFile('web/puzzles.json','utf8'));
const geometry = (m, hint = false) => {
  const i = m.api.getWindowInfo(); return layout(i.windowWidth,i.windowHeight,i.safeArea.top,i.windowHeight-i.safeArea.bottom,hint,m.api.getMenuButtonBoundingClientRect().bottom);
};
function tapRect(m,r) { m.tap(r.x+r.w/2,r.y+r.h/2); }
function button(m, id, hint = false) { const r = geometry(m,hint).buttons.find(b => b.id === id); m.tap(r.x+r.w/2,r.y+r.h/2); }
function cell(m, index, hint = false) { const s = m.saved().session, b = geometry(m,hint).board, k = b.w/s.size; m.tap(b.x+(index%s.size+.5)*k,b.y+(Math.floor(index/s.size)+.5)*k); }
function openSizes(m) { tapRect(m,geometry(m).size); }
function chooseSize(m, size) {
  openSizes(m);
  const label = `${size} × ${size}`;
  if (!m.sheet.itemList.includes(label)) m.choose(m.sheet.itemList.findIndex(s=>s.includes('更多尺寸')));
  m.choose(m.sheet.itemList.indexOf(label));
}

test('ready package has correct native config, independent worker and verified file hashes',async()=>{
  const manifest = JSON.parse(await readFile(`${root}/manifest.json`));
  assert.equal(manifest.version,'1.0.2'); assert.equal(manifest.puzzleCount,38); assert.ok(manifest.totalBytes<4*1024*1024);
  const project = JSON.parse(await readFile(`${root}/project.config.json`)); assert.equal(project.compileType,'minigame');
  manifest.appidConfigured ? assert.match(project.appid,/^wx[a-f\d]{16}$/i) : assert.equal(project.appid,'touristappid');
  const config = JSON.parse(await readFile(`${root}/game.json`)); assert.equal(config.workers,'workers'); assert.equal(config.deviceOrientation,'portrait');
  for(const [file,entry] of Object.entries(manifest.files)) {
    const body = await readFile(`${root}/${file}`); assert.equal(body.length,entry.bytes); assert.equal(createHash('sha256').update(body).digest('hex'),entry.sha256);
  }
  for(const file of ['game.js','workers/logic.js']) assert.doesNotMatch(await readFile(`${root}/${file}`,'utf8'),/\bdocument\.|\blocalStorage\.|\bfetch\(|require\(['"](?:node:|\.\.)/);
});
test('portrait phones and safe areas keep full board, toolbar and hint body in bounds',()=>{
  for(const [w,h,top,bottom] of [[320,568,20,0],[375,667,20,0],[390,844,47,34],[430,932,59,34],[768,1024,24,20]]) for(const hint of [false,true]) {
    const l = layout(w,h,top,bottom,hint);
    assert.ok(l.board.x>=0&&l.board.y>=top&&l.board.x+l.board.w<=w&&l.board.y+l.board.h<h-bottom);
    for(const r of l.buttons) assert.ok(r.y+r.h<h-bottom&&r.x+r.w<=w);
    if(hint) { assert.ok(l.panel.y>l.buttons[0].y+l.buttons[0].h); assert.ok(l.panelBody.h>20); assert.ok(l.apply.y+l.apply.h<=h-bottom); }
  }
});
test('actual game.js boots without DOM, supports older engines, touch input and whole-piece return',()=>{
  const m = bootBundle({oldEngine:true});
  assert.equal(m.saved().session.size,6); assert.ok(m.drawCalls>100);
  const p = m.saved().puzzle, i = p.clues.cells.indexOf(-1), given = p.clues.cells.findIndex(v=>v!==-1);
  cell(m,given); assert.deepEqual(m.saved().session.cells,p.clues.cells);
  cell(m,i); assert.equal(m.saved().session.cells[i],0); cell(m,i); assert.equal(m.saved().session.cells[i],1);
  button(m,'undo'); assert.equal(m.saved().session.cells[i],-1); button(m,'redo'); assert.equal(m.saved().session.cells[i],1);
  const l = geometry(m); tapRect(m,l.digits); assert.equal(m.saved().digits,true);
  const restore = bootBundle({raw:m.saved()}); assert.deepEqual(restore.saved(),m.saved());
});
test('app hide/show excludes background time and persists the last active interval',()=>{
  const m = bootBundle(); m.time+=1250; m.ticks[0](); assert.equal(m.saved().session.elapsedMs,0); // timed autosave is every 5s
  m.time+=750; m.handlers.Hide(); assert.equal(m.saved().session.elapsedMs,2000);
  m.time+=60000; m.handlers.Show(); m.time+=500; m.handlers.Hide(); assert.equal(m.saved().session.elapsedMs,2500);
});
test('native worker gives real logical hints and audited new puzzles, including daily and size actions',()=>{
  const m = bootBundle({oldEngine:true}); button(m,'hint');
  assert.equal(m.saved().session.hints,1);
  const l = geometry(m,true); m.tap(l.apply.x+10,l.apply.y+12); assert.ok(m.saved().session.history.length);
  m.tap(l.close.x+10,l.close.y+12);
  openSizes(m); m.choose(0); m.confirm(); assert.equal(m.saved().session.size,4);
  const id = m.saved().puzzle.id; button(m,'new'); assert.notEqual(m.saved().puzzle.id,id); verifyPublished(m.saved().puzzle);
  const normal = geometry(m); tapRect(m,normal.daily); assert.equal(m.saved().session.kind,'daily');
  assert.equal(m.saved().session.date,'2026-12-14'); assert.ok(m.threads.every(t=>t.dead));
});
test('all seven sizes work with the native six-item menu limit and persist after reopening',()=>{
  const m = bootBundle({oldEngine:true});
  for (const size of [4,6,8,10,12,14,16]) {
    chooseSize(m,size);
    const saved = m.saved();
    assert.equal(saved.session.size,size); assert.equal(saved.session.cells.length,size*size);
    assert.equal(saved.puzzle.id,bank.practice[size][0].id);
    assert.deepEqual(saved.session.cells,saved.puzzle.clues.cells);
    assert.equal(bootBundle({raw:saved}).saved().session.size,size);
  }
  assert.ok(m.sheets.every(s=>s.itemList.length<=6));
  const l = geometry(m); tapRect(m,l.daily);
  const count = m.sheets.length; openSizes(m);
  assert.equal(m.saved().session.kind,'daily'); assert.equal(m.sheets.length,count);
});
test('cancelling either size menu or replacement and selecting the current size preserve progress',()=>{
  const m = bootBundle(), i = m.saved().puzzle.clues.cells.indexOf(-1);
  cell(m,i); const original = m.saved();
  openSizes(m); m.cancelSheet(); assert.deepEqual(m.saved(),original);
  openSizes(m); m.choose(m.sheet.itemList.findIndex(s=>s.includes('更多尺寸')));
  m.cancelSheet(); assert.deepEqual(m.saved(),original);
  chooseSize(m,6); assert.equal(m.modals.length,0); assert.deepEqual(m.saved(),original);
  for (const size of [4,16]) { chooseSize(m,size); m.confirm(false); assert.deepEqual(m.saved(),original); }
  chooseSize(m,16); m.confirm(); assert.equal(m.saved().session.size,16);
  const large = m.saved(), count = m.modals.length;
  chooseSize(m,16); assert.equal(m.modals.length,count); assert.deepEqual(m.saved(),large);
});
test('unavailable size menus report the failure while preserving the board and stored progress',()=>{
  const m = mockWx({sheetFail:true});
  const game = new WechatGame(m.api,bank,{now:()=>m.time,schedule:()=>0}).start();
  const original = m.saved(); game.action('size');
  assert.match(game.note,/尺寸菜单.*重试/); assert.deepEqual(m.saved(),original);
  game.destroy();
});
test('cancel ignores late worker results and preserves the old board',()=>{
  const m = bootBundle({deferWorker:true}); const original=m.saved(); button(m,'new');
  const b=geometry(m).board; m.tap(b.x+b.w/2,b.y+b.h/2+20);
  m.threads[0].flush(true); assert.deepEqual(m.saved().session.cells,original.session.cells); assert.equal(m.saved().puzzle.id,original.puzzle.id);
});
test('unavailable workers, corrupt storage and failed backups keep a usable or protected game',()=>{
  const m = bootBundle({workerFail:true}); const id=m.saved().puzzle.id; button(m,'hint'); assert.match(m.modals.at(-1).title,/推理/); assert.equal(m.saved().puzzle.id,id);
  const corrupt=bootBundle({raw:{bad:true}}); assert.equal(corrupt.saved().session.size,6); assert.ok([...corrupt.storage.keys()].some(k=>k.includes('.backup.')));
  const protectedGame=bootBundle({raw:{bad:true},writeFail:true}); assert.deepEqual(protectedGame.storage.get(STORAGE_KEY),{bad:true}); assert.ok(protectedGame.drawCalls>100);
  const noStorage=bootBundle({writeFail:true}); assert.ok(noStorage.drawCalls>100);
});
test('Canvas completion card blocks underlying input, reopens, starts a new puzzle and scores once',()=>{
  const m=bootBundle(); openSizes(m); m.choose(0);
  const p=m.saved().puzzle, solution=solve(p.clues).solutions[0];
  for(let i=0;i<solution.cells.length;i++) if(p.clues.cells[i]===-1) {
    if(solution.cells[i]===1) {cell(m,i);cell(m,i);} else cell(m,i);
  }
  assert.equal(m.saved().session.complete,true); assert.ok(m.texts.includes('解开了，漂亮！'));
  assert.equal(m.modals.length,0); assert.equal(Object.keys(m.saved().records).length,1);
  const completed=m.saved();
  tapRect(m,geometry(m).result.card); assert.deepEqual(m.saved(),completed);
  button(m,'new'); assert.deepEqual(m.saved(),completed); // Outside tap closes without pressing the toolbar underneath.
  assert.ok(!m.texts.includes('解开了，漂亮！'));
  const l=geometry(m); m.tap(l.width/2,l.statusY); assert.ok(m.texts.includes('解开了，漂亮！'));
  tapRect(m,l.result.dismiss); button(m,'undo'); assert.equal(m.saved().session.complete,false);
  button(m,'redo'); assert.equal(m.saved().session.complete,true); assert.equal(Object.keys(m.saved().records).length,1);
  tapRect(m,l.result.next); assert.notEqual(m.saved().puzzle.id,p.id); assert.equal(m.saved().session.size,4);
  assert.equal(Object.keys(m.saved().records).length,1);
});
test('centered board, capsule spacing and completion card fit phone safe areas with usable controls',()=>{
  for (const [w,h,top,bottom,capsule] of [[320,568,20,0,64],[375,667,20,0,64],[390,844,47,34,91],[430,932,59,34,103],[768,1024,24,20,68],[390,844,47,34,122]]) {
    const l=layout(w,h,top,bottom,false,capsule), {card,dismiss,next}=l.result;
    assert.ok(l.menu.y>=capsule); assert.ok(l.digits.y>=capsule);
    assert.ok(l.board.y>l.size.y+l.size.h+20);
    assert.ok(Math.abs(l.board.y+l.board.h/2-(l.safeStart+l.safeEnd)/2)<=8);
    for (const r of [...l.buttons,l.practice,l.daily,l.size,l.menu,l.digits,dismiss,next]) {
      assert.ok(r.w>=44&&r.h>=44); assert.ok(r.x>=0&&r.x+r.w<=w&&r.y+r.h<=h-bottom);
    }
    assert.ok(card.y>=capsule&&card.y+card.h<=h-bottom);
    for (const r of [dismiss,next]) assert.ok(r.x>=card.x&&r.x+r.w<=card.x+card.w&&r.y+r.h<=card.y+card.h);
    assert.ok(l.footerY+(!l.compact?21:0)<h-bottom);
  }
});
test('daily completion card returns to practice and menu keeps rules and restart available',()=>{
  const m=mockWx(), game=new WechatGame(m.api,bank,{now:()=>m.time,schedule:()=>0}).start();
  game.action('menu'); m.choose(0); assert.match(m.modals.at(-1).content,/三个条件/);
  game.action('menu'); m.choose(1); m.confirm(); assert.equal(game.session.history.length,0);
  game.action('daily'); const solution=solve(game.puzzle.clues).solutions[0];
  for(let i=0;i<solution.cells.length;i++) if(game.puzzle.clues.cells[i]===-1) {
    game.action(`cell:${i}`); if(solution.cells[i]===1)game.action(`cell:${i}`);
  }
  assert.equal(game.winOpen,true); assert.equal(game.session.kind,'daily');
  const records=Object.keys(game.records).length; game.action('win:next');
  assert.equal(game.winOpen,false); assert.equal(game.session.kind,'practice');
  assert.equal(Object.keys(game.records).length,records); game.destroy();
});
test('scrolling long hint details does not move the board',()=>{
  const m=mockWx(); let now=0;
  const game=new WechatGame(m.api,bank,{now:()=>now,schedule:()=>0}).start();
  game.action('hint'); const before={...game.ui.board}, body=game.ui.panelBody;
  game.touchStart({touches:[{clientX:body.x+10,clientY:body.y+body.h-5}]});
  game.touchMove({touches:[{clientX:body.x+10,clientY:body.y-100}]}); game.touchEnd();
  assert.ok(game.hintScroll>0); assert.deepEqual(game.ui.board,before); game.destroy();
});
