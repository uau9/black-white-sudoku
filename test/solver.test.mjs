import test from 'node:test';
import assert from 'node:assert/strict';
import { createBoard } from '../dist/board.js';
import { validate } from '../dist/rules.js';
import { solve } from '../dist/solver.js';
import { linePatterns } from '../dist/patterns.js';
import { random } from '../dist/random.js';
import { all4, compatible, legal } from './oracle.mjs';

test('independent exhaustive validator comparison: all 65,536 complete 4×4 boards',()=>{
  assert.equal(all4.length,72);
  for(let m=0;m<65536;m++) {
    const c=Array.from({length:16},(_,k)=>(m>>k)&1);
    assert.equal(validate(createBoard(4,c),'complete').valid,legal(c),`mask ${m}`);
  }
});
test('all legal 4×4 boards and 1000 mixed partials agree with brute force',()=>{
  for(const cells of all4) assert.equal(solve(createBoard(4,cells)).status,'unique');
  const rng=random(20261213);
  for(let t=0;t<1000;t++) {
    const cells=Array.from({length:16},()=> rng()<0.6?-1:rng()<0.5?0:1);
    const expected=compatible(cells);
    const board=createBoard(4,cells), before=JSON.stringify(board);
    const result=solve(board);
    assert.equal(result.status,expected.length===0?'none':expected.length===1?'unique':'multiple');
    assert.equal(result.count,Math.min(expected.length,2));
    for(const s of result.solutions) assert.ok(expected.some(v=>v.join('')===s.cells.join('')));
    assert.equal(JSON.stringify(board),before);
  }
});
test('locally legal unsatisfiable input is none, search limits are unknown',()=>{
  const rng=random(44);
  let unsat;
  for(let t=0;t<10000&&!unsat;t++) {
    const c=Array.from({length:16},()=>rng()<0.5?-1:rng()<0.5?0:1);
    if(validate(createBoard(4,c)).valid&&!compatible(c).length) unsat=c;
  }
  assert.ok(unsat); assert.equal(solve(createBoard(4,unsat)).status,'none');
  for(const options of [{maxNodes:1},{maxWork:1}]) {
    const r=solve(createBoard(4),options);
    assert.equal(r.status,'unknown'); assert.equal(r.exhaustive,false);
  }
  const foundOne=solve(createBoard(4),{maxNodes:5});
  assert.equal(foundOne.count,1); assert.equal(foundOne.status,'unknown');
  for(const options of [{maxNodes:0},{maxWork:-1},{seed:NaN},{maxWork:1.5}]) assert.throws(()=>solve(createBoard(4),options));
});
test('all dimensions: valid line patterns, determinism and bounded search',()=>{
  for(const n of [4,6,8,10,12,14,16]) {
    const patterns=linePatterns(n);
    assert.ok(Object.isFrozen(patterns));
    for(const p of patterns) {
      const a=Array.from({length:n},(_,k)=>(p>>k)&1);
      assert.equal(a.reduce((s,v)=>s+v,0),n/2);
      for(let k=2;k<n;k++) assert.ok(a[k]!==a[k-1]||a[k]!==a[k-2]);
    }
    const a=solve(createBoard(n),{seed:n,maxWork:2_000_000});
    assert.deepEqual(a,solve(createBoard(n),{seed:n,maxWork:2_000_000}));
    assert.equal(a.status,'multiple');
    for(const b of a.solutions) assert.equal(legal(b.cells,n),true);
  }
});
