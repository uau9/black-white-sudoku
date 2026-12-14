import test from 'node:test';
import assert from 'node:assert/strict';
import { createBoard, setCell, solveLogic } from '../dist/index.js';
import { explainHint, colourName, cellName } from '../web/hint-view.mjs';

test('five real strategies produce matching diagrams, three reasoning steps and full proofs', () => {
  const fixtures = [
    [-1,-1,-1,0,-1,0,0,1,-1,-1,-1,-1,-1,-1,-1,0],
    [-1,-1,1,-1,-1,-1,-1,1,-1,-1,-1,1,-1,1,1,-1],
    [-1,-1,-1,0,1,0,-1,-1,-1,-1,0,1,-1,-1,1,-1]
  ];
  const seen = new Set();
  for (const cells of fixtures) {
    let board = createBoard(4, cells);
    for (const hint of solveLogic(board).steps) {
      const before = JSON.stringify(board), model = explainHint(board, hint);
      seen.add(hint.rule);
      assert.equal(model.steps.length, 3); assert.ok(model.steps[2].includes(colourName(hint.value)));
      assert.ok(model.steps[2].includes(cellName(hint.target)));
      assert.ok(model.diagrams.length >= 2);
      const last = model.diagrams.at(-1).cells.find(c => c.target);
      assert.equal(last.index, hint.target.row * 4 + hint.target.column); assert.equal(last.value, hint.value);
      const current = model.diagrams.find(d => d.label.endsWith('当前')).cells.find(c => c.target);
      assert.equal(current.value, -1);
      if (hint.proof) {
        assert.equal(model.proof.length, hint.proof.steps.length + 2);
        assert.ok(model.proof.at(-1).includes(hint.proof.contradiction.explanation));
        assert.ok(model.diagrams.some(d => d.cells.some(c => c.assumed)));
      }
      assert.equal(JSON.stringify(board), before);
      board = setCell(board, hint.target, hint.value);
    }
  }
  assert.equal(seen.size, 5);
});
