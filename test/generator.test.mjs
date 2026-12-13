import test from 'node:test';
import assert from 'node:assert/strict';
import { generatePuzzle, publishPuzzle, verifyPublished, solve, solveLogic, validate, createBoard, puzzleId, auditPuzzle } from '../dist/index.js';
import { legal } from './oracle.mjs';

test('seven sizes: deterministic generation, unique, logically solvable, publish without answers',()=>{
  for(const n of [4,6,8,10,12,14,16]) {
    // Full carving for smaller boards; all-size full-carving acceptance is in benchmark.
    const o={seed:100+n,...(n>8?{maxRemovals:Math.floor(n*n*0.45)}:{})};
    const g=generatePuzzle(n,o);
    assert.deepEqual(g,generatePuzzle(n,o));
    assert.ok(g.stats.removed>0); assert.equal(g.stats.attempted,g.stats.removed+g.stats.nonUnique+g.stats.budgetRejected+g.stats.logicRejected);
    assert.equal(legal(g.solution.cells,n),true);
    assert.equal(validate(g.clues).valid,true);
    const s=solve(g.clues); assert.equal(s.status,'unique'); assert.deepEqual(s.solutions[0],g.solution);
    const l=solveLogic(g.clues); assert.equal(l.status,'solved'); assert.deepEqual(l.board,g.solution);
    const p=publishPuzzle(g); verifyPublished(p);
    assert.equal('solution' in p,false); assert.equal(p.difficulty.level,g.difficulty.level);
    verifyPublished(JSON.parse(JSON.stringify(p)));
  }
});
test('publication rejects ambiguity, unknown, invalid clues, invalid answers and tampering',()=>{
  const g=generatePuzzle(4,{seed:55}), p=publishPuzzle(g);
  assert.throws(()=>auditPuzzle(createBoard(4)),/multiple/);
  assert.throws(()=>auditPuzzle(g.clues,{maxWork:1}),/unknown/);
  assert.throws(()=>auditPuzzle(createBoard(4,Array(16).fill(0))),/invalid-clues/);
  assert.throws(()=>publishPuzzle({...g,solution:createBoard(4)}),/invalid-solution/);
  assert.throws(()=>publishPuzzle({...g,generatorVersion:'future'}),/version/);
  for(const tampered of [ {...p,id:'wrong'}, {...p,schemaVersion:2}, {...p,difficulty:{...p.difficulty,score:999}},
    {...p,verification:{}}, {...p,provenance:{...p.provenance,seed:-1}} ]) assert.throws(()=>verifyPublished(tampered));
  assert.notEqual(puzzleId(g.clues),puzzleId(g.solution));
});
test('generation option validation, deterministic budget failure and research mode',()=>{
  for(const options of [{seed:-1},{seed:1,maxRemovals:0},{seed:1,maxRemovals:17},{seed:1,maxNodes:0}]) assert.throws(()=>generatePuzzle(4,options));
  assert.throws(()=>generatePuzzle(16,{seed:1,maxWork:1}),/budget/);
  const g=generatePuzzle(4,{seed:5,requireLogic:false});
  assert.equal(solve(g.clues).status,'unique');
});
