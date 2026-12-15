import { generatePuzzle, publishPuzzle } from '../dist/index.js';

export const levels = { easy: '简单', medium: '中等', hard: '困难' };
export const instructions = {
  easy: '根据黑白各半和不能三连两条规则就能解出。',
  medium: '还需要对比行列，或排除不合规则的填法。',
  hard: '先假设一种填法，再根据推理中的矛盾排除它。'
};

// Rotate through reviewed, unfinished puzzles before replaying an older one.
export function practiceChoice(bank, { size, level }, excludeId, records) {
  const pool = bank.practice[size].filter(p => p.difficulty.level === level);
  const index = pool.findIndex(p => p.id === excludeId);
  const choices = pool.slice(index + 1).concat(pool.slice(0, Math.max(0, index)));
  return choices.find(p => !records[p.id]) ?? choices[0];
}

export function generatePractice({ size, seed, level, excludeId }) {
  // Adjust the removal budget to help find a match. The actual rating always
  // comes from the logic trace, rechecked together with uniqueness on publication.
  const fraction = {
    easy: Math.max(.23, .52 - .022 * (size - 4)),
    medium: size < 10 ? .79 : .56,
    hard: size < 10 ? 1 : size <= 12 ? .85 : .72
  }[level];
  const attempts = size >= 10 ? 1 : 3;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const authored = generatePuzzle(size, { seed: (seed + attempt) >>> 0, maxRemovals: Math.floor(size * size * fraction) });
    if (authored.difficulty.level !== level) continue;
    const puzzle = publishPuzzle(authored);
    if (puzzle.id !== excludeId && puzzle.difficulty.level === level) return puzzle;
  }
  return null;
}
