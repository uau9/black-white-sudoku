import test from 'node:test';
import assert from 'node:assert/strict';
import { createBoard, setCell, indexOf, lineIndices, positionOf } from '../dist/board.js';
import { validate } from '../dist/rules.js';

const good = [0,0,1,1, 0,1,0,1, 1,0,1,0, 1,1,0,0];
test('all sizes, defensive copy, pure writes and coordinates', () => {
  for (const n of [4,6,8,10,12,14,16]) {
    const b = createBoard(n); assert.equal(b.cells.length,n*n);
    assert.equal(validate(b).valid,true); assert.equal(validate(b,'complete').valid,false);
    const c = setCell(b,{row:n-1,column:n-1},1);
    assert.equal(b.cells.at(-1),-1); assert.equal(c.cells.at(-1),1);
    assert.deepEqual(positionOf(n,indexOf(n,{row:1,column:2})),{row:1,column:2});
  }
  const b = createBoard(4,good); good[0]=1; assert.equal(b.cells[0],0); good[0]=0;
});
test('rejects malformed inputs', () => {
  for(const n of [0,2,3,5,18,NaN,Infinity,4.5]) assert.throws(()=>createBoard(n));
  for(const cells of [null,'',false,[],Array(16),Array(16).fill(2),Array(16).fill(null)]) assert.throws(()=>createBoard(4,cells));
  assert.throws(()=>validate(null));
  assert.throws(()=>setCell(createBoard(4),{row:4,column:0},0));
  assert.throws(()=>setCell(createBoard(4),{row:0,column:0},2));
  assert.throws(()=>lineIndices(4,'diagonal',0));
  assert.throws(()=>lineIndices(4,'row',-1));
  assert.throws(()=>positionOf(4,16));
  assert.throws(()=>validate(createBoard(4),'foo'));
});
test('valid complete board and partial duplicates allowed', () => {
  assert.deepEqual(validate(createBoard(4,good),'complete'),{valid:true,complete:true,violations:[]});
  assert.equal(validate(createBoard(4)).violations.length,0);
});
test('violations on both axes: triple, excess balance, complete duplicate', () => {
  for(const axis of ['row','column']) {
    let b=createBoard(4);
    for(const i of lineIndices(4,axis,0).slice(0,3)) b=setCell(b,positionOf(4,i),1);
    for(const code of ['balance','triple']) assert.ok(validate(b).violations.some(v=>v.code===code&&v.axis===axis));
    b=createBoard(4);
    for(const l of [0,1]) for(const [k,i] of lineIndices(4,axis,l).entries()) b=setCell(b,positionOf(4,i),[0,1,0,1][k]);
    assert.ok(validate(b).violations.some(v=>v.code==='duplicate'&&v.axis===axis));
  }
});
