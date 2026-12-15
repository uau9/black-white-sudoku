import { build } from 'esbuild';
import { mkdir, rm, readFile, writeFile, copyFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { verifyPublished, SIZES } from '../dist/index.js';

const version = '1.0.1', directory = `build/black-white-sudoku-wechat-${version}`;
const appid = process.env.WECHAT_APPID || 'touristappid';
if (appid !== 'touristappid' && !/^wx[a-f\d]{16}$/i.test(appid)) throw Error('WECHAT_APPID must be a valid wx AppID');
const bank = JSON.parse(await readFile('web/puzzles.json', 'utf8'));
const puzzles = [...Object.values(bank.practice).flat(), ...bank.daily];
if (puzzles.length !== 38 || bank.daily.length !== 31 || SIZES.some(n => !bank.practice[n]?.length)) throw Error('Invalid WeChat bank');
for (const p of puzzles) { if ('solution' in p) throw Error('Do not ship answers'); verifyPublished(p); }
if (new Set(puzzles.map(p => p.id)).size !== puzzles.length) throw Error('Duplicate puzzle');
await rm(directory, { recursive: true, force: true }); await mkdir(`${directory}/workers`, { recursive: true });
const common = { bundle: true, platform: 'neutral', format: 'cjs', target: ['es2017'], charset: 'utf8', legalComments: 'none', treeShaking: true };
await build({ ...common, entryPoints: ['wechat/src/entry.mjs'], outfile: `${directory}/game.js` });
await build({ ...common, entryPoints: ['wechat/src/worker.mjs'], outfile: `${directory}/workers/logic.js` });
await copyFile('wechat/config/game.json', `${directory}/game.json`);
const project = JSON.parse(await readFile('wechat/config/project.config.json', 'utf8')); project.appid = appid;
await writeFile(`${directory}/project.config.json`, JSON.stringify(project, null, 2) + '\n');
for (const file of ['使用说明.md','验收说明.md']) await copyFile(`wechat/${file}`, `${directory}/${file}`);
const files = {};
for (const path of ['game.js','game.json','project.config.json','workers/logic.js','使用说明.md','验收说明.md']) {
  const data = await readFile(`${directory}/${path}`);
  files[path] = { bytes: data.length, sha256: createHash('sha256').update(data).digest('hex') };
}
let sourceRevision = process.env.GITHUB_SHA || process.env.SOURCE_REVISION;
if (!sourceRevision) {
  try {
    const head = (await readFile('.git/HEAD', 'utf8')).trim();
    if (head.startsWith('ref: refs/')) {
      const ref = head.slice(5);
      try { sourceRevision = (await readFile(`.git/${ref}`, 'utf8')).trim(); }
      catch { sourceRevision = (await readFile('.git/packed-refs', 'utf8')).split('\n').find(line => line.endsWith(` ${ref}`))?.split(' ')[0]; }
    } else sourceRevision = head;
  } catch { /* Source ZIPs can be built without a .git directory. */ }
}
if (sourceRevision && !/^[a-f\d]{40}$/i.test(sourceRevision)) throw Error('Invalid source revision');
sourceRevision ||= 'unversioned-source';
const total = Object.values(files).reduce((sum, file) => sum + file.bytes, 0);
if (total > 4 * 1024 * 1024) throw Error('Package exceeds 4 MiB conservative budget');
await writeFile(`${directory}/manifest.json`, JSON.stringify({ version, platform: 'wechat-minigame', sourceRevision,
  appidConfigured: appid !== 'touristappid', puzzleCount: puzzles.length, totalBytes: total,
  validation: 'Automated wx API simulation; WeChat DevTools and real-device validation pending owner AppID', files }, null, 2) + '\n');
console.log(`Built ${directory}: ${total} bytes, ${puzzles.length} re-audited puzzles; AppID ${appid === 'touristappid' ? 'placeholder' : 'configured'}.`);
