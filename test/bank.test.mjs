import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { verifyBank } from '../scripts/bank.mjs';

function cli(args) {return spawnSync(process.execPath,['scripts/bank.mjs',...args],{encoding:'utf8'});}
test('bank CLI generates unique reviewed public records, revalidates and fails atomically',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'takuzu-bank-'));
  try {
    const path=join(dir,'bank.json');
    let r=cli(['--size','4','--seed','17','--count','3','--out',path]);
    assert.equal(r.status,0,r.stderr);
    const original=await readFile(path,'utf8'), bank=JSON.parse(original);
    assert.equal(bank.puzzles.length,3); verifyBank(bank);
    assert.ok(bank.puzzles.every(p=>!('solution' in p)));
    assert.equal(cli(['--verify',path]).status,0);
    assert.throws(()=>verifyBank({...bank,puzzles:[bank.puzzles[0],bank.puzzles[0]]}),/Duplicate/);
    assert.throws(()=>verifyBank({schemaVersion:1,puzzles:[]}),/Invalid/);
    for(const args of [['--size','3'],['--seed','-1'],['--count','0'],['--other','x'],['--size'],['--size','4','--size','6'],['--verify',path,'--size','4']]) {
      r=cli([...args,...(args.includes('--verify')?[]:['--out',path])]);
      assert.notEqual(r.status,0);
      assert.equal(await readFile(path,'utf8'),original);
    }
    bank.puzzles[0].clues.cells.fill(-1);
    await writeFile(path,JSON.stringify(bank));
    assert.notEqual(cli(['--verify',path]).status,0);
  } finally {await rm(dir,{recursive:true,force:true});}
});
