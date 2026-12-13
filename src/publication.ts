import { assertBoard, createBoard } from './board.js';
import type { Board } from './board.js';
import { solve } from './solver.js';
import type { SearchOptions } from './solver.js';
import { solveLogic } from './logic.js';
import { rateDifficulty, DIFFICULTY_VERSION } from './difficulty.js';
import type { Difficulty } from './difficulty.js';
import type { GeneratedPuzzle } from './generator.js';
import { GENERATOR_VERSION } from './generator.js';
import { RANDOM_VERSION, random } from './random.js';
import { validate } from './rules.js';

export class PuzzleRejectedError extends Error {
  constructor(readonly code: string) { super(`Puzzle rejected: ${code}`); this.name='PuzzleRejectedError'; }
}
export interface PublishedPuzzle {
  readonly schemaVersion: 1;
  readonly id: string;
  readonly clues: Board;
  readonly difficulty: Difficulty;
  readonly provenance: { readonly generatorVersion: string; readonly randomVersion: string; readonly seed: number };
  readonly verification: { readonly solverVersion: 'line-csp-v1'; readonly logicVersion: string };
}
/** Exact content identity, without hashing collisions; symmetry-equivalent puzzles remain distinct. */
export function puzzleId(board: Board): string {
  assertBoard(board);
  return `t1-${board.size}-${board.cells.map(v=>v===-1?'.':String(v)).join('')}`;
}
export function auditPuzzle(clues: Board, options: SearchOptions = {}): { solution: Board; difficulty: Difficulty } {
  assertBoard(clues);
  if (!validate(clues).valid) throw new PuzzleRejectedError('invalid-clues');
  const exact = solve(clues,options);
  if (exact.status !== 'unique') throw new PuzzleRejectedError(exact.status);
  const logical = solveLogic(clues);
  if (logical.status !== 'solved') throw new PuzzleRejectedError(`logic-${logical.status}`);
  if (!validate(logical.board,'complete').valid || logical.board.cells.some((v,i)=>v!==exact.solutions[0]!.cells[i])) {
    throw new PuzzleRejectedError('logic-solution-mismatch');
  }
  return { solution:exact.solutions[0]!, difficulty:rateDifficulty(logical) };
}
export function publishPuzzle(puzzle: GeneratedPuzzle, options: SearchOptions = {}): PublishedPuzzle {
  assertBoard(puzzle.solution); assertBoard(puzzle.clues); random(puzzle.seed);
  if (puzzle.generatorVersion !== GENERATOR_VERSION || puzzle.randomVersion !== RANDOM_VERSION) throw new PuzzleRejectedError('generator-version');
  if (puzzle.solution.size !== puzzle.clues.size || !validate(puzzle.solution,'complete').valid ||
      puzzle.clues.cells.some((v,i)=>v!==-1&&v!==puzzle.solution.cells[i])) throw new PuzzleRejectedError('invalid-solution');
  const audited = auditPuzzle(puzzle.clues,options);
  if (audited.solution.cells.some((v,i)=>v!==puzzle.solution.cells[i])) throw new PuzzleRejectedError('solution-mismatch');
  return { schemaVersion:1,id:puzzleId(puzzle.clues),clues:createBoard(puzzle.clues.size,puzzle.clues.cells),
    difficulty:audited.difficulty,
    provenance:{generatorVersion:GENERATOR_VERSION,randomVersion:RANDOM_VERSION,seed:puzzle.seed},
    verification:{solverVersion:'line-csp-v1',logicVersion:DIFFICULTY_VERSION} };
}
/** Recompute rather than trust imported difficulty or verification metadata. Throws on rejection. */
export function verifyPublished(puzzle: PublishedPuzzle, options: SearchOptions = {}): void {
  if (!puzzle || puzzle.schemaVersion !== 1) throw new PuzzleRejectedError('schema-version');
  if (puzzle.id !== puzzleId(puzzle.clues)) throw new PuzzleRejectedError('id');
  if (puzzle.provenance?.generatorVersion !== GENERATOR_VERSION || puzzle.provenance?.randomVersion !== RANDOM_VERSION ||
      puzzle.verification?.solverVersion !== 'line-csp-v1' || puzzle.verification?.logicVersion !== DIFFICULTY_VERSION) throw new PuzzleRejectedError('version');
  random(puzzle.provenance.seed);
  const actual = auditPuzzle(puzzle.clues,options).difficulty;
  const d = puzzle.difficulty;
  if (!d || (Object.keys(actual) as (keyof Difficulty)[]).some(key=>key==='rules'
    ? !d.rules || Object.keys(actual.rules).some(rule=>actual.rules[rule as keyof typeof actual.rules] !== d.rules[rule as keyof typeof d.rules])
    : actual[key] !== d[key])) throw new PuzzleRejectedError('difficulty');
}
