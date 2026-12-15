import { createBoard, nextHint, solve } from '../dist/index.js';
import { generatePractice } from './practice.mjs';

self.onmessage = ({ data }) => {
  const { id, type } = data;
  try {
    if (type === 'generate') {
      const puzzle = generatePractice(data);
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
