import { mkdir, readdir, rm, readFile, writeFile } from 'node:fs/promises';
import { verifyPublished, SIZES } from '../dist/index.js';
import { createHash } from 'node:crypto';

const bank = JSON.parse(await readFile('web/puzzles.json', 'utf8'));
if (bank.schemaVersion !== 1 || bank.daily.length !== 31) throw Error('Invalid web bank');
// Use the same reviewed practice set as the 1.0.3 mini game without changing daily order.
const extra = JSON.parse(await readFile('wechat/practice.json', 'utf8'));
for (const puzzle of extra) bank.practice[puzzle.clues.size].push(puzzle);
for (const size of SIZES) {
  for (const level of ['easy', 'medium', 'hard']) {
    if (bank.practice[size].filter(p => p.difficulty.level === level).length < 3) throw Error(`Missing ${size}×${size} ${level}`);
  }
  for (const p of bank.practice[size]) { if (p.clues.size !== size) throw Error('Wrong size'); verifyPublished(p); }
}
for (const p of bank.daily) verifyPublished(p);
const all = [...Object.values(bank.practice).flat(), ...bank.daily];
if (new Set(all.map(p => p.id)).size !== all.length) throw Error('Repeated puzzle in web bank');
if (all.some(p => 'solution' in p)) throw Error('Do not publish answer data');
await rm('site', { recursive: true, force: true });
await mkdir('site/web', { recursive: true }); await mkdir('site/dist', { recursive: true });
const assets = new Map();
for (const file of (await readdir('dist')).sort()) if (file.endsWith('.js')) assets.set(`dist/${file}`, await readFile(`dist/${file}`, 'utf8'));
for (const file of (await readdir('web')).sort()) assets.set(file === 'index.html' ? 'index.html' : `web/${file}`, await readFile(`web/${file}`, 'utf8'));
assets.set('web/puzzles.json', JSON.stringify(bank));
const hash = createHash('sha256');
for (const [path, content] of assets) hash.update(path + '\0' + content + '\0');
const version = hash.digest('hex').slice(0, 12);
for (const [path, content] of assets) {
  // Version every relative module/worker/style/data reference together, so a phone
  // cannot combine a cached old session module with the new UI. Saves keep their key.
  const versioned = content.replace(/(['"])(\.\.?\/[^'"\s]+\.(?:m?js|css|json|svg))\1/g, (_, quote, asset) => `${quote}${asset}?v=${version}${quote}`);
  await writeFile(`site/${path}`, versioned);
}
await writeFile('site/version.json', JSON.stringify({ schemaVersion: 1, release: '1.0.3', assetsVersion: version, puzzleCount: all.length }));
await writeFile('site/.nojekyll', '');
console.log(`Built site/ with ${all.length} re-audited puzzles and relative assets.`);
