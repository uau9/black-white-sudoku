import test from 'node:test';
import assert from 'node:assert/strict';
import { createBoard, setCell } from '../dist/board.js';
import { validate } from '../dist/rules.js';
import { nextHint, solveLogic } from '../dist/logic.js';
import { rateDifficulty } from '../dist/difficulty.js';
import { random } from '../dist/random.js';
import { all4, compatible } from './oracle.mjs';

function replay(board, steps, solutions) {
  let b=board;
  for(const h of steps) {
    const i=h.target.row*b.size+h.target.column;
    assert.equal(b.cells[i],-1); assert.ok(h.explanation.length>10);
    assert.ok(h.evidence.every(e=>e>=0&&e<b.cells.length));
    for(const s of solutions) assert.equal(h.value,s[i]);
    if(h.proof) {
      const a=h.proof.assumption;
      let p=setCell(b,a.target,a.value);
      for(const sub of h.proof.steps) {
        const direct=nextHint(p,{allowContradiction:false});
        assert.equal(direct.status,'hint'); assert.deepEqual(direct.hint,sub);
        p=setCell(p,sub.target,sub.value);
      }
      const end=nextHint(p,{allowContradiction:false});
      assert.equal(end.status,'contradiction');
      assert.deepEqual(end.contradiction,h.proof.contradiction);
    }
    b=setCell(b,h.target,h.value);
    assert.equal(validate(b).valid,true);
  }
  return b;
}
test('every strategy has a real fixture; hints and contradiction proofs replay',()=>{
  const fixtures=[
    [-1,-1,-1,0,-1,0,0,1,-1,-1,-1,-1,-1,-1,-1,0],
    [-1,-1,1,-1,-1,-1,-1,1,-1,-1,-1,1,-1,1,1,-1],
    [-1,-1,-1,0,1,0,-1,-1,-1,-1,0,1,-1,-1,1,-1]
  ];
  const seen=new Set();
  for(const cells of fixtures) {
    const b=createBoard(4,cells), truth=compatible(cells);
    assert.ok(truth.length);
    const r=solveLogic(b);
    replay(b,r.steps,truth);
    r.steps.forEach(h=>seen.add(h.rule));
  }
  assert.deepEqual([...seen].sort(),['balance','contradiction','line-consensus','no-triple','uniqueness']);
});
test('3000 partial boards: every logical move holds in ALL independent compatible solutions',()=>{
  const rng=random(542);
  for(let t=0;t<3000;t++) {
    const source=all4[Math.floor(rng()*all4.length)];
    const cells=source.map(v=>rng()<0.7?-1:v), b=createBoard(4,cells);
    const r=solveLogic(b);
    assert.notEqual(r.status,'contradiction');
    const end=replay(b,r.steps,compatible(cells));
    assert.deepEqual(end,r.board);
    if(r.status==='solved') assert.equal(validate(end,'complete').valid,true);
    assert.deepEqual(b.cells,cells);
  }
});
test('empty stalls, invalid/impossible boards contradict, step limits and input validation',()=>{
  const b=createBoard(4);
  assert.equal(nextHint(b).status,'stalled');
  assert.equal(solveLogic(b).status,'stalled');
  assert.equal(rateDifficulty(solveLogic(b)).level,'ungraded');
  assert.equal(solveLogic(createBoard(4,Array(16).fill(0))).status,'contradiction');
  const impossible=createBoard(4,[0,-1,0,-1,0,-1,0,-1,-1,1,1,-1,-1,-1,1,-1]);
  assert.equal(validate(impossible).valid,true); assert.equal(compatible(impossible.cells).length,0);
  assert.equal(nextHint(impossible).status,'contradiction');
  const full=all4[0], sparse=full.map((v,i)=>i<2?-1:v);
  assert.equal(solveLogic(createBoard(4,sparse),{maxSteps:1}).status,'limit');
  for(const o of [{maxSteps:0},{maxProbeSteps:-1}]) assert.throws(()=>nextHint(b,o));
  const done=solveLogic(createBoard(4,full));
  assert.equal(done.status,'solved'); assert.equal(rateDifficulty(done).normalizedScore,0);
});
test('difficulty uses real strategy traces, not number of blanks',()=>{
  const easy=createBoard(4,[0,1,-1,-1,-1,-1,1,-1,-1,0,0,1,0,1,0,-1]);
  const medium=createBoard(4,[-1,-1,1,-1,1,0,-1,-1,1,0,0,-1,0,-1,-1,-1]);
  assert.equal(rateDifficulty(solveLogic(easy)).level,'easy');
  const d=rateDifficulty(solveLogic(medium));
  assert.equal(d.level,'medium'); assert.ok(d.score>d.steps);
  const partial=createBoard(4,[-1,-1,-1,0,1,0,-1,-1,-1,-1,0,1,-1,-1,1,-1]);
  const p=rateDifficulty(solveLogic(partial));
  assert.ok(p.rules.contradiction); assert.equal(p.maxAssumptionDepth,1);
  assert.equal(p.level,'ungraded'); // never call an unfinished puzzle hard
  const hard=createBoard(6,[1,-1,-1,1,-1,-1,-1,-1,1,-1,1,1,1,-1,-1,1,-1,0,-1,-1,1,-1,-1,-1,-1,0,-1,-1,0,1,-1,1,-1,0,-1,0]);
  const h=solveLogic(hard);
  assert.equal(h.status,'solved');
  assert.equal(validate(h.board,'complete').valid,true);
  assert.equal(rateDifficulty(h).level,'hard');
  assert.ok(rateDifficulty(h).probeSteps>0);
});
