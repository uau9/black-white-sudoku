import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { cpus, platform, arch } from 'node:os';
import { mkdir, writeFile } from 'node:fs/promises';
import { SIZES, generatePuzzle, solve, solveLogic, publishPuzzle, verifyPublished, validate } from '../dist/index.js';

const records=[];
for(const size of SIZES) {
  const seed=100+size;
  let start=performance.now();
  const generated=generatePuzzle(size,{seed});
  const generationMs=performance.now()-start;
  start=performance.now(); const search=solve(generated.clues); const solveMs=performance.now()-start;
  start=performance.now(); const logical=solveLogic(generated.clues); const logicMs=performance.now()-start;
  start=performance.now(); const published=publishPuzzle(generated); verifyPublished(published); const publicationMs=performance.now()-start;
  assert.equal(search.status,'unique'); assert.equal(logical.status,'solved');
  assert.equal(validate(generated.solution,'complete').valid,true);
  assert.deepEqual(logical.board,generated.solution);
  const record={size,seed,generationMs:Math.round(generationMs),solveMs:Math.round(solveMs),logicMs:Math.round(logicMs),
    publicationMs:Math.round(publicationMs),clues:generated.clues.cells.filter(v=>v!==-1).length,
    nodes:search.nodes,work:search.work,difficulty:generated.difficulty,stats:generated.stats};
  records.push(record); console.log(JSON.stringify(record));
}
await mkdir('artifacts',{recursive:true});
await writeFile('artifacts/benchmark.json',JSON.stringify({
  measuredAt:new Date().toISOString(),node:process.version,platform:platform(),arch:arch(),
  cpu:cpus()[0]?.model,logicalCpus:cpus().length,sampleCountPerSize:1,records
},null,2)+'\n');
