import { assertSize, createBoard } from './board.js';
import type { Board } from './board.js';
import { solve } from './solver.js';
import type { SearchOptions } from './solver.js';
import { solveLogic } from './logic.js';
import { rateDifficulty } from './difficulty.js';
import type { Difficulty } from './difficulty.js';
import { random, shuffle, positiveInteger, RANDOM_VERSION } from './random.js';
import { validate } from './rules.js';

export const GENERATOR_VERSION = 'carve-csp-v1';
export interface GenerateOptions extends SearchOptions {
  readonly seed: number;
  /** Default true. false is for research; publication still requires a logical solution. */
  readonly requireLogic?: boolean;
  /** Maximum attempted removals, default size²; not a clue count or difficulty target. */
  readonly maxRemovals?: number;
}
export interface GeneratedPuzzle {
  readonly generatorVersion: string;
  readonly randomVersion: string;
  readonly seed: number;
  readonly clues: Board;
  /** Authoring-only; do not send to the game client. */
  readonly solution: Board;
  readonly difficulty: Difficulty;
  readonly stats: { readonly attempted: number; readonly removed: number; readonly nonUnique: number;
    readonly budgetRejected: number; readonly logicRejected: number };
}
export function generatePuzzle(size: number, options: GenerateOptions): GeneratedPuzzle {
  assertSize(size);
  const rng = random(options.seed);
  const maxRemovals = positiveInteger(options.maxRemovals ?? size * size,'maxRemovals');
  if (maxRemovals > size * size) throw new RangeError('maxRemovals exceeds cell count');
  const searchOptions: SearchOptions = {
    ...(options.maxNodes === undefined ? {} : {maxNodes:options.maxNodes}),
    ...(options.maxWork === undefined ? {} : {maxWork:options.maxWork})
  };
  const full = solve(createBoard(size),{...searchOptions,seed:Math.floor(rng()*4294967296)}).solutions[0];
  if (!full) throw new Error('Generation budget exhausted before finding a full board');
  if (!validate(full,'complete').valid) throw new Error('Generated full board is invalid');
  let clues = createBoard(size,full.cells);
  const stats = {attempted:0,removed:0,nonUnique:0,budgetRejected:0,logicRejected:0};
  const order = shuffle(Array.from({length:size*size},(_,i)=>i),rng).slice(0,maxRemovals);
  for (const index of order) {
    stats.attempted++;
    const cells = [...clues.cells]; cells[index] = -1;
    const candidate = createBoard(size,cells);
    const check = solve(candidate,searchOptions);
    if (check.status === 'unknown') { stats.budgetRejected++; continue; }
    if (check.status !== 'unique') { stats.nonUnique++; continue; }
    if (options.requireLogic !== false && solveLogic(candidate).status !== 'solved') { stats.logicRejected++; continue; }
    clues = candidate; stats.removed++;
  }
  // Independent final gate, even if no deletion succeeded.
  const final = solve(clues,searchOptions);
  if (final.status !== 'unique') throw new Error(`Final uniqueness verification failed: ${final.status}`);
  const logical = solveLogic(clues);
  if (options.requireLogic !== false && logical.status !== 'solved') throw new Error('Final logical verification failed');
  return {generatorVersion:GENERATOR_VERSION,randomVersion:RANDOM_VERSION,seed:options.seed,
    clues,solution:createBoard(size,full.cells),difficulty:rateDifficulty(logical),stats};
}
