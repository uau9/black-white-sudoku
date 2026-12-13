import { mkdir, readdir, copyFile, rm, readFile, writeFile } from 'node:fs/promises';
import { verifyPublished, SIZES } from '../dist/index.js';

const bank = JSON.parse(await readFile('web/puzzles.json', 'utf8'));
if (bank.schemaVersion !== 1 || bank.daily.length !== 31) throw Error('Invalid web bank');
for (const size of SIZES) {
  if (!bank.practice[size]?.length) throw Error(`Missing ${size}×${size}`);
  for (const p of bank.practice[size]) { if (p.clues.size !== size) throw Error('Wrong size'); verifyPublished(p); }
}
for (const p of bank.daily) verifyPublished(p);
const all = [...Object.values(bank.practice).flat(), ...bank.daily];
if (new Set(all.map(p => p.id)).size !== all.length) throw Error('Repeated puzzle in web bank');
if (all.some(p => 'solution' in p)) throw Error('Do not publish answer data');
await rm('site', { recursive: true, force: true });
await mkdir('site/web', { recursive: true }); await mkdir('site/dist', { recursive: true });
for (const file of await readdir('dist')) if (file.endsWith('.js')) await copyFile(`dist/${file}`, `site/dist/${file}`);
for (const file of await readdir('web')) if (file !== 'index.html') await copyFile(`web/${file}`, `site/web/${file}`);
await copyFile('web/index.html', 'site/index.html'); await writeFile('site/.nojekyll', '');
console.log(`Built site/ with ${all.length} re-audited puzzles and relative assets.`);
