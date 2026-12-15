import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { solve, solveLogic } from '../dist/index.js';
import { newSession, play } from '../web/session.mjs';

// Test the real Pages project prefix rather than relying on a root-domain dev server.
const root = resolve('site'), prefix = '/black-white-sudoku/';
const types = { '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (!pathname.startsWith(prefix)) throw Error('outside base');
    const path = resolve(root, pathname.slice(prefix.length) || 'index.html');
    if (path !== root && !path.startsWith(root + sep)) throw Error('outside site');
    const body = await readFile(path);
    res.writeHead(200, { 'Content-Type': types[extname(path)] ?? 'application/octet-stream' }); res.end(body);
  } catch { res.writeHead(404); res.end('Not found'); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}${prefix}`;
const options = { headless: true, args: ['--no-sandbox'], ...(process.env.CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH } : {}) };
let browser, testPage;
const errors = [], badRequests = [];
try {
  browser = await chromium.launch(options);
  const context = await browser.newContext({ viewport: { width: 1280, height: 1080 }, locale: 'zh-CN' });
  const page = await context.newPage(); testPage = page;
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if (r.status() >= 400) badRequests.push(`${r.status()} ${r.url()}`); });
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('takuzu.web.v1')));
  const ready = async (count = 36) => { await page.waitForFunction(n => document.querySelectorAll('.cell').length === n && document.querySelector('#board').getAttribute('aria-busy') === 'false', count, { timeout: 10000 }); };
  const choose = async (size, level) => {
    await page.click('#size');
    await page.check('#sizes input[value="' + size + '"]');
    if (level) await page.check('#levels input[value="' + level + '"]');
    await page.click('#start');
  };
  const settings = async (theme, zoom, check) => {
    await page.click('#settings');
    await page.check('#preferences input[value="' + theme + '"]');
    await page.setChecked('#zoom', zoom);
    await page.setChecked('#auto-check', check);
    await page.click('#preferences .primary');
  };
  const confirm = async () => { if (await page.locator('#confirm-dialog').isVisible()) await page.locator('#confirm-dialog button[value=confirm]').click(); };
  await page.goto(url); await ready();
  await mkdir('test-results', { recursive: true });
  await page.screenshot({ path: 'test-results/desktop.png', fullPage: true });
  const given = page.locator('.cell.given').first(), before = await given.getAttribute('aria-label');
  await given.click({ force: true }); assert.equal(await given.getAttribute('aria-label'), before);
  const blank = page.locator('.cell:not(.given)').first();
  await blank.click(); assert.ok(await blank.locator('.white').count());
  await blank.click(); assert.ok(await blank.locator('.black').count());
  await page.locator('#undo').click(); assert.equal(await blank.locator('.piece').count(), 0);
  await page.locator('#redo').click(); assert.ok(await blank.locator('.black').count());
  await page.locator('#display-mode').click(); assert.equal(await blank.locator('.piece').textContent(), '1');
  const saved = await read(); await page.reload(); await ready();
  const restored = await read(); assert.deepEqual(restored.session.cells, saved.session.cells); assert.equal(restored.display, 'digits');
  assert.ok(restored.session.elapsedMs >= saved.session.elapsedMs);
  // A real v1 click-by-click save must keep its board/time/hints and adopt whole-piece return.
  const legacy = { ...saved, session: { ...newSession(saved.puzzle), schemaVersion: 1, elapsedMs: 6500, hints: 2 } };
  for (const key of ['theme','zoom','check','practice']) delete legacy[key];
  const legacyIndex = saved.puzzle.clues.cells.indexOf(-1);
  legacy.session.cells[legacyIndex] = 1;
  legacy.session.history = [{ index: legacyIndex, before: -1, after: 0 }, { index: legacyIndex, before: 0, after: 1 }];
  const legacyContext = await browser.newContext();
  await legacyContext.addInitScript(raw => localStorage.setItem('takuzu.web.v1', JSON.stringify(raw)), legacy);
  const legacyPage = await legacyContext.newPage(); await legacyPage.goto(url); await legacyPage.waitForSelector('.cell');
  await legacyPage.locator('#undo').click();
  const migrated = await legacyPage.evaluate(() => JSON.parse(localStorage.getItem('takuzu.web.v1')).session);
  assert.equal(migrated.schemaVersion, 2); assert.equal(migrated.cells[legacyIndex], -1);
  assert.ok(migrated.elapsedMs >= 6500); assert.equal(migrated.hints, 2);
  await legacyPage.locator('#redo').click();
  assert.equal(await legacyPage.locator(`.cell[data-index="${legacyIndex}"] .black`).count(), 1);
  await legacyContext.close();
  await choose(4);
  await page.waitForSelector('#confirm-dialog[open]');
  await page.locator('#confirm-dialog button[value=cancel]').click(); assert.equal(await page.locator('.cell').count(), 36);
  await choose(4); await page.waitForSelector('#confirm-dialog[open]'); await confirm(); await ready(16);
  const small = await read(), solution = solve(small.puzzle.clues).solutions[0];
  // Copy the first column into the third on the reviewed starter. These columns
  // coincide on the immutable clues and can be made identical by editable moves.
  const edit = async (i, value) => {
    await page.locator('.cell[data-index="' + i + '"]').focus();
    await page.keyboard.press(String(value));
  };
  const wrong = solution.cells.map((v, i, cells) => i % 4 === 2 ? cells[i - 2] : v);
  for (const i of [0,4,6,10,14]) await edit(i,wrong[i]);
  assert.equal(await page.textContent('#status'),'第1列与第3列重复');
  assert.deepEqual(await page.locator('#columns .invalid').allTextContents(),['1','3']);
  await settings('light',false,false);
  assert.equal(await page.locator('.cell.conflict').count(),0);
  for (let i=0;i<16;i++) if ((await read()).session.cells[i] === -1) await edit(i,wrong[i]);
  assert.ok(await page.locator('.cell.conflict').count()>=8);
  assert.equal((await read()).session.complete,false);
  assert.equal(await page.isVisible('#win-dialog'),false);
  await page.screenshot({path:'test-results/conflict.png'});
  await page.click('#menu');await page.click('#restart');await confirm();
  assert.deepEqual((await read()).session.cells,small.puzzle.clues.cells);
  await settings('light',false,true);

  for (let i = 0; i < solution.cells.length; i++) if (small.puzzle.clues.cells[i] === -1) {
    await page.locator(`.cell[data-index="${i}"]`).focus(); await page.keyboard.press(String(solution.cells[i]));
  }
  assert.equal((await read()).session.complete, true); assert.equal(await page.locator('#completed-count').textContent(), '1');
  await page.waitForSelector('#win-dialog[open]'); assert.match(await page.locator('#win-title').textContent(), /已完成/);
  assert.equal(await page.locator('#win-size').textContent(), '4 × 4');
  await page.locator('#win-dialog').evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
  await page.screenshot({ path: 'test-results/completion.png' });
  await page.locator('#win-dismiss').click(); assert.equal(await page.locator('#win-banner').isVisible(), true);
  await page.reload(); await ready(16); assert.equal(await page.locator('#completed-count').textContent(), '1');
  assert.equal(await page.locator('#win-dialog').isVisible(), false); assert.equal(await page.locator('#win-banner').isVisible(), true);
  await page.locator('#view-result').click(); await page.waitForSelector('#win-dialog[open]'); await page.locator('#win-dismiss').click();
  await page.locator('#undo').click(); assert.equal((await read()).session.complete, false);
  await page.locator('#redo').click(); assert.equal((await read()).session.complete, true);
  await page.locator('#win-dismiss').click();
  assert.equal(await page.locator('#completed-count').textContent(), '1');
  await choose(6); await ready();
  await page.locator('#hint-button').click(); await page.waitForSelector('#apply-hint:not([hidden])');
  assert.equal((await read()).session.hints, 1);
  assert.equal(await page.isVisible('#hint-details'), false);
  await page.click('#toggle-details');
  assert.equal((await read()).session.hints, 1);
  assert.equal(await page.locator('.hint-steps>li').count(), 3); assert.ok(await page.locator('.hint-diagram').count() >= 2);
  assert.ok(await page.locator('.mini-target').count() >= 2);
  const pending = await page.locator('.hint-cell').getAttribute('data-index');
  await page.locator('#apply-hint').click(); assert.notEqual((await read()).session.cells[Number(pending)], -1);
  await choose(4); await confirm(); await ready(16);
  const oldId = (await read()).puzzle.id;
  await page.locator('#new-game').click(); await page.waitForFunction(id => {
    const raw = JSON.parse(localStorage.getItem('takuzu.web.v1')); return raw.puzzle.id !== id && document.querySelector('#loading').hidden;
  }, oldId, { timeout: 30000 });
  assert.equal((await read()).puzzle.clues.size, 4);
  assert.equal((await read()).puzzle.difficulty.level, 'easy');
  await page.locator('#daily').click(); await confirm(); await ready();
  assert.equal((await read()).session.kind, 'daily'); assert.equal(await page.locator('#size').isDisabled(), true);
  const dailyId = (await read()).puzzle.id;
  await page.reload(); await ready(); assert.equal((await read()).puzzle.id, dailyId);
  await page.locator('#practice').click(); await ready(16);
  assert.equal((await read()).puzzle.difficulty.level, 'easy');
  await choose(16); await confirm(); await ready(256);
  const sixteen = await read();
  await page.click('#new-game');
  assert.notEqual((await read()).puzzle.id,sixteen.puzzle.id);
  assert.equal((await read()).puzzle.difficulty.level,'easy');
  // Simulate the local pool already played, so that a large-board request goes to a cancellable Worker.
  const publishedBank = JSON.parse(await readFile('site/web/puzzles.json', 'utf8'));
  const played = await read();
  for(const p of publishedBank.practice[16]) {
    played.records[p.id] = { elapsedMs:10000, hints:1, size:16, kind:'practice', level:p.difficulty.level };
  }
  const cancelContext=await browser.newContext();
  await cancelContext.addInitScript(raw=>localStorage.setItem('takuzu.web.v1',JSON.stringify(raw)),played);
  const cancelPage=await cancelContext.newPage();
  await cancelPage.goto(url);await cancelPage.waitForSelector('.cell');
  await cancelPage.locator('#new-game').click(); await cancelPage.waitForSelector('#loading:not([hidden])');
  await cancelPage.locator('#cancel-work').click();
  assert.equal(await cancelPage.evaluate(()=>JSON.parse(localStorage.getItem('takuzu.web.v1')).puzzle.id),played.puzzle.id);
  assert.equal(await cancelPage.isVisible('#loading'),false);
  await cancelContext.close();
  // Each supported width must fit, including the largest board.
  for (const width of [320, 375, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `overflow at ${width}`);
  }
  await page.setViewportSize({ width: 375, height: 812 }); await choose(6); await ready();
  await page.locator('#display-mode').click();
  await page.screenshot({ path: 'test-results/mobile.png', fullPage: true });
  const gridBefore = await page.locator('#board').boundingBox();
  await page.locator('#hint-button').click(); await page.waitForSelector('#apply-hint:not([hidden])');
  assert.equal((await page.locator('#board').boundingBox()).width, gridBefore.width);
  await page.screenshot({path:'test-results/mobile-brief.png'});
  const boardInView = async (p, height) => {
    const bounds = await p.locator('#board').boundingBox(), panel = await p.locator('#hint-panel').boundingBox();
    assert.ok(Math.abs(bounds.x + bounds.width / 2 - p.viewportSize().width / 2) < 2, 'Center the board when a hint opens');
    assert.ok(bounds.y >= 0 && bounds.y + bounds.height <= height + 1, `board left viewport: ${JSON.stringify(bounds)}`);
    assert.ok(panel.y >= bounds.y + bounds.height && panel.y + panel.height <= height + 1);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    return bounds;
  };
  for (const [width, height] of [[320,568],[375,667],[390,844],[667,375],[844,390],[932,430]]) {
    await page.setViewportSize({ width, height });
    const before = await boardInView(page, height);
    await page.locator('.hint-scroll').evaluate(el => { el.scrollTop = el.scrollHeight; });
    const after = await boardInView(page, height); assert.deepEqual(after, before);
  }
  await page.click('#toggle-details');
  for (const [width,height] of [[320,568],[390,844],[667,375],[844,390],[932,430]]) {
    await page.setViewportSize({width,height});
    const before = await boardInView(page,height);
    await page.locator('.hint-scroll').evaluate(el=>{ el.scrollTop=el.scrollHeight; });
    assert.deepEqual(await boardInView(page,height),before);
  }
  await page.setViewportSize({ width: 375, height: 667 });
  await page.locator('.hint-scroll').evaluate(el => { el.scrollTop = 0; });
  const firstDiagram = await page.locator('.hint-diagram').first().boundingBox(), hintViewport = await page.locator('.hint-scroll').boundingBox();
  assert.ok(firstDiagram.y + firstDiagram.height <= hintViewport.y + hintViewport.height + 1, 'First diagram should be visible without scrolling on a standard phone');
  await page.screenshot({ path: 'test-results/mobile-hint.png', fullPage: true });
  await page.locator('#close-hint').click();
  assert.equal(await page.locator('body').evaluate(el => el.classList.contains('hint-mode')), false);
  await choose(16); await confirm(); await ready(256);
  await page.locator('#hint-button').click(); await page.waitForSelector('#apply-hint:not([hidden])'); await boardInView(page, 667);
  await page.click('#toggle-details');await boardInView(page,667);
  await page.screenshot({ path: 'test-results/mobile-hint-16.png', fullPage: true });
  await page.locator('#close-hint').click(); await choose(6); await confirm(); await ready();
  // Expand an actual depth-one proof, not synthetic text, in the fixed mobile layout.

  let proofSave;
  for (const p of publishedBank.daily) {
    let s = newSession(p);
    for (const h of solveLogic(p.clues).steps) {
      if (h.rule === 'contradiction') { proofSave = { schemaVersion: 1, puzzle: p, session: s, display: 'pieces', records: {} }; break; }
      s = play(s, p, h.target.row * s.size + h.target.column, h.value);
    }
    if (proofSave) break;
  }
  assert.ok(proofSave, 'Need a real proof fixture in the reviewed bank');
  const proofContext = await browser.newContext({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true });
  await proofContext.addInitScript(raw => localStorage.setItem('takuzu.web.v1', JSON.stringify(raw)), proofSave);
  const proofPage = await proofContext.newPage(); await proofPage.goto(url); await proofPage.waitForSelector('.cell');
  await proofPage.locator('#hint-button').click(); await proofPage.click('#toggle-details');await proofPage.waitForSelector('.hint-proof');
  const initialBounds = await boardInView(proofPage, 667);
  await proofPage.locator('.hint-proof summary').click();
  assert.ok(await proofPage.locator('.hint-proof li').count() > 2);
  await proofPage.locator('.hint-scroll').evaluate(el => { el.scrollTop = el.scrollHeight; });
  assert.deepEqual(await boardInView(proofPage, 667), initialBounds);
  await proofPage.screenshot({ path: 'test-results/mobile-proof.png', fullPage: true });
  await proofContext.close();
  await page.setViewportSize({ width: 390, height: 844 });
  for(const size of [4,6,8,10,12,14,16]) for(const level of ['easy','medium','hard']) {
    await choose(size, level); await ready(size ** 2);
    const data = await read();
    assert.equal(data.puzzle.difficulty.level, level);
    assert.equal(data.session.size, size);
  }
  await choose(8,'medium'); await ready(64);
  await page.click('#display-mode');
  await settings('warm',false,true);
  const warm = await read();
  assert.equal(warm.display,'digits');assert.equal(warm.theme,'warm');
  await page.mouse.move(2,2); await page.screenshot({path:'test-results/warm.png'});
  await page.click('#size');await page.check('#levels input[value="hard"]');
  await page.screenshot({path:'test-results/practice.png'});
  await page.keyboard.press('Escape');assert.equal((await read()).puzzle.id,warm.puzzle.id);
  await page.click('#settings');await page.check('#preferences input[value="dark"]');
  await page.screenshot({path:'test-results/settings.png'});
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='warm');
  await settings('dark',false,false);await page.reload();await ready(64);
  const dark = await read();
  assert.equal(dark.theme,'dark');assert.equal(dark.check,false);assert.equal(dark.display,'digits');
  assert.deepEqual(dark.session.cells,warm.session.cells);
  await page.screenshot({path:'test-results/dark.png'});
  await choose(16,'medium');await ready(256);
  await settings('dark',true,true);
  const beforePan=await read(), vp=await page.locator('#viewport').boundingBox();
  await page.mouse.move(vp.x+280,vp.y+280);await page.mouse.down();
  await page.mouse.move(vp.x+40,vp.y+40,{steps:8});await page.mouse.up();
  await page.waitForFunction(()=>document.querySelector('#viewport').scrollLeft>200&&document.querySelector('#viewport').scrollTop>200);
  assert.deepEqual((await read()).session.cells,beforePan.session.cells);
  await page.screenshot({path:'test-results/zoom.png'});
  await page.click('#hint-button');await page.waitForSelector('#apply-hint');
  await boardInView(page,844);
  await page.click('#close-hint');
  assert.ok(await page.locator('#viewport').evaluate(el=>el.scrollLeft>200&&el.scrollTop>200));
  await page.click('#menu');await page.click('#open-rules');await page.waitForSelector('#rules-dialog[open]');
  await page.keyboard.press('Escape');
  const touchContext = await browser.newContext({viewport:{width:375,height:812},isMobile:true,hasTouch:true});
  const touchPage = await touchContext.newPage();
  await touchContext.addInitScript(raw => localStorage.setItem('takuzu.web.v1',JSON.stringify(raw)),beforePan);
  await touchPage.goto(url);await touchPage.waitForSelector('.cell');
  const touchBoard = await touchPage.locator('#viewport').boundingBox();
  const cdp = await touchContext.newCDPSession(touchPage);
  const touch = (type, delta) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints:type==='touchEnd'?[]:[
    {x:Math.round(touchBoard.x+270-delta),y:Math.round(touchBoard.y+270-delta)}
  ]});
  await touch('touchStart',0);
  for(let d=20;d<=180;d+=20) await touch('touchMove',d);
  await touch('touchEnd');
  await touchPage.waitForFunction(()=>document.querySelector('#viewport').scrollLeft>80 && document.querySelector('#viewport').scrollTop>80);
  assert.deepEqual(await touchPage.evaluate(()=>JSON.parse(localStorage.getItem('takuzu.web.v1')).session.cells),beforePan.session.cells);
  await touchContext.close();
  // Damage recovery preserves the original bytes in a backup.
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('test-corrupted')) {
      localStorage.setItem('takuzu.web.v1', '{broken'); sessionStorage.setItem('test-corrupted', '1');
    }
  });
  await page.reload(); await ready();
  assert.ok(await page.evaluate(() => Object.keys(localStorage).some(k => k.startsWith('takuzu.web.v1.backup.') && localStorage.getItem(k) === '{broken')));
  const blocked = await browser.newContext();
  await blocked.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('blocked', 'SecurityError'); }; });
  const privatePage = await blocked.newPage(); await privatePage.goto(url);
  await privatePage.waitForSelector('.cell'); assert.match(await privatePage.locator('#saved').textContent(), /无法保存/);
  await blocked.close();
  assert.deepEqual(errors, []); assert.deepEqual(badRequests, []);
  console.log('Browser checks passed: versioned Pages assets, 21 practice combinations, conflict checking, display settings, touch/mouse pan, whole-piece return/redo, v1 save migration, click/keyboard, completion dialog/banner/stats, detailed diagrams/proofs, fixed mobile board including 16×16 and landscape, worker generation/cancel, daily challenge, 320–1280px layout, corrupt/blocked storage.');
} catch (error) {
  if (testPage) {
    await testPage.screenshot({ path: 'test-results/failure.png', fullPage: true });
    console.error(await testPage.evaluate(() => ({ size: document.querySelector('#size').value, cells: document.querySelectorAll('.cell').length, dialog: document.querySelector('dialog[open]')?.id, status: document.querySelector('#status').textContent })));
  }
  console.error({ errors, badRequests });
  console.error(error);
  throw error;
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}
