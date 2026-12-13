import { mkdir, writeFile } from 'node:fs/promises';
import { generatePuzzle, publishPuzzle, SIZES } from '../dist/index.js';

const practice = {};
for (const size of SIZES) {
  const p = publishPuzzle(generatePuzzle(size, { seed: 20261213 + size, maxRemovals: Math.floor(size * size * .62) }));
  practice[size] = [p]; console.log(`Prepared ${size}×${size}`);
}
const daily = [];
for (let i = 0; i < 31; i++) daily.push(publishPuzzle(generatePuzzle(6, { seed: 50000 + i })));
await mkdir('web', { recursive: true });
await writeFile('web/puzzles.json', JSON.stringify({ schemaVersion: 1, practice, daily }) + '\n');
console.log('Published 7 practice puzzles and a fixed 31-day rotating daily bank; no answers included.');
