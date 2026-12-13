import { generatePuzzle, publishPuzzle, createBoard, nextHint, solve } from '../dist/index.js';

self.onmessage = ({ data }) => {
  const { id, type } = data;
  try {
    if (type === 'generate') {
      const puzzle = publishPuzzle(generatePuzzle(data.size, { seed: data.seed }));
      self.postMessage({ id, type, puzzle });
    } else if (type === 'hint') {
      const board = createBoard(data.size, data.cells);
      const checked = solve(board);
      const result = checked.status === 'none' ? { status: 'impossible' } : nextHint(board);
      self.postMessage({ id, type, result });
    } else throw Error('Unknown operation');
  } catch (error) {
    self.postMessage({ id, type, error: error.message });
  }
};
