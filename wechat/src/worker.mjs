import './compat.mjs';
import { createBoard, generatePuzzle, publishPuzzle, nextHint, solve } from '../../dist/index.js';

worker.onMessage(data => {
  try {
    if (data.type === 'generate') {
      for (let attempt = 0; attempt < 4; attempt++) {
        const puzzle = publishPuzzle(generatePuzzle(data.size, { seed: (data.seed + attempt) >>> 0 }));
        if (puzzle.id !== data.excludeId) { worker.postMessage({ id: data.id, puzzle }); return; }
      }
      throw Error('No fresh puzzle within attempt budget');
    }
    if (data.type === 'hint') {
      const board = createBoard(data.size, data.cells);
      const result = solve(board).status === 'none' ? { status: 'impossible' } : nextHint(board);
      worker.postMessage({ id: data.id, result }); return;
    }
    throw Error('Unknown worker request');
  } catch (error) { worker.postMessage({ id: data.id, error: error.message }); }
});
