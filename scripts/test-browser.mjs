import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { solve } from '../dist/index.js';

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
  const confirm = async () => { if (await page.locator('#confirm-dialog').isVisible()) await page.locator('#confirm-dialog button[value=confirm]').click(); };
  await page.goto(url); await ready();
  await mkdir('test-results', { recursive: true });
  await page.screenshot({ path: 'test-results/desktop.png', fullPage: true });
  const given = page.locator('.cell.given').first(), before = await given.getAttribute('aria-label');
  await given.click({ force: true }); assert.equal(await given.getAttribute('aria-label'), before);
  const blank = page.locator('.cell:not(.given)').first();
  await blank.click(); assert.ok(await blank.locator('.white').count());
  await blank.click(); assert.ok(await blank.locator('.black').count());
  await page.locator('#undo').click(); assert.ok(await blank.locator('.white').count());
  await page.locator('#redo').click(); assert.ok(await blank.locator('.black').count());
  await page.locator('#display-mode').click(); assert.equal(await blank.locator('.piece').textContent(), '1');
  const saved = await read(); await page.reload(); await ready();
  const restored = await read(); assert.deepEqual(restored.session.cells, saved.session.cells); assert.equal(restored.display, 'digits');
  assert.ok(restored.session.elapsedMs >= saved.session.elapsedMs);
  await page.selectOption('#size', '4');
  await page.waitForSelector('#confirm-dialog[open]');
  await page.locator('#confirm-dialog button[value=cancel]').click(); assert.equal(await page.locator('.cell').count(), 36);
  await page.selectOption('#size', '4'); await page.waitForSelector('#confirm-dialog[open]'); await confirm(); await ready(16);
  const small = await read(), solution = solve(small.puzzle.clues).solutions[0];
  for (let i = 0; i < solution.cells.length; i++) if (small.puzzle.clues.cells[i] === -1) {
    await page.locator(`.cell[data-index="${i}"]`).focus(); await page.keyboard.press(String(solution.cells[i]));
  }
  assert.equal((await read()).session.complete, true); assert.equal(await page.locator('#completed-count').textContent(), '1');
  await page.reload(); await ready(16); assert.equal(await page.locator('#completed-count').textContent(), '1');
  await page.locator('#undo').click(); assert.equal((await read()).session.complete, false);
  await page.locator('#redo').click(); assert.equal((await read()).session.complete, true);
  assert.equal(await page.locator('#completed-count').textContent(), '1');
  await page.selectOption('#size', '6'); await ready();
  await page.locator('#hint-button').click(); await page.waitForSelector('#apply-hint:not([hidden])');
  assert.equal((await read()).session.hints, 1);
  const pending = await page.locator('.hint-cell').getAttribute('data-index');
  await page.locator('#apply-hint').click(); assert.notEqual((await read()).session.cells[Number(pending)], -1);
  await page.selectOption('#size', '4'); await confirm(); await ready(16);
  const oldId = (await read()).puzzle.id;
  await page.locator('#new-game').click(); await page.waitForFunction(id => {
    const raw = JSON.parse(localStorage.getItem('takuzu.web.v1')); return raw.puzzle.id !== id && document.querySelector('#loading').hidden;
  }, oldId, { timeout: 30000 });
  assert.equal((await read()).puzzle.clues.size, 4);
  await page.locator('#daily').click(); await confirm(); await ready();
  assert.equal((await read()).session.kind, 'daily'); assert.equal(await page.locator('#size').isDisabled(), true);
  const dailyId = (await read()).puzzle.id;
  await page.reload(); await ready(); assert.equal((await read()).puzzle.id, dailyId);
  await page.locator('#practice').click(); await ready();
  await page.selectOption('#size', '16'); await ready(256);
  const unchanged = (await read()).puzzle.id;
  await page.locator('#new-game').click(); await page.waitForSelector('#loading:not([hidden])');
  await page.locator('#cancel-work').click(); await ready(256); assert.equal((await read()).puzzle.id, unchanged);
  // Each supported width must fit, including the largest board.
  for (const width of [320, 375, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `overflow at ${width}`);
  }
  await page.setViewportSize({ width: 375, height: 812 }); await page.selectOption('#size', '6'); await ready();
  await page.locator('#display-mode').click();
  await page.screenshot({ path: 'test-results/mobile.png', fullPage: true });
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
  console.log('Browser checks passed: Pages prefix/assets, click/keyboard, locked clues, undo/redo, save/restore, win/stats, hints, worker generation/cancel, daily challenge, 320–1280px layout, corrupt/blocked storage.');
} catch (error) {
  if (testPage) {
    await testPage.screenshot({ path: 'test-results/failure.png', fullPage: true });
    console.error(await testPage.evaluate(() => ({ size: document.querySelector('#size').value, cells: document.querySelectorAll('.cell').length, dialog: document.querySelector('dialog').open, returnValue: document.querySelector('dialog').returnValue, status: document.querySelector('#status').textContent })));
  }
  console.error({ errors, badRequests });
  console.error(error);
  throw error;
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}
