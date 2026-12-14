import test from 'node:test';
import assert from 'node:assert/strict';
import { generatePuzzle, publishPuzzle, solve } from '../dist/index.js';
import { newSession, play, undo, redo, restoreSession, recordCompletion, utcDate, dailyPuzzle } from '../web/session.mjs';

const puzzle = publishPuzzle(generatePuzzle(4, { seed: 42 }));
const solution = solve(puzzle.clues).solutions[0].cells;
const blanks = puzzle.clues.cells.flatMap((v, i) => v === -1 ? [i] : []);
test('givens locked, immutable edits, history/redo branching and restoration', () => {
  const initial = newSession(puzzle);
  const given = puzzle.clues.cells.findIndex(v => v !== -1), i = blanks[0], j = blanks[1];
  assert.equal(play(initial, puzzle, given, -1), initial);
  assert.equal(play(initial, puzzle, -1, 0), initial);
  assert.equal(play(initial, puzzle, i, 2), initial);
  const a = play(initial, puzzle, i, 0), b = play(a, puzzle, i, 1);
  assert.equal(initial.cells[i], -1); assert.equal(a.cells[i], 0);
  assert.equal(undo(b).cells[i], -1); assert.equal(redo(undo(b)).cells[i], 1);
  const c = play(undo(b), puzzle, j, 1); assert.equal(c.future.length, 0);
  for (const s of [initial, a, b, undo(b), c]) assert.deepEqual(restoreSession(JSON.parse(JSON.stringify(s)), puzzle), s);
});
test('return erases a whole piece across interleaved recolours and manual clears', () => {
  const [i, j] = blanks;
  let s = play(newSession(puzzle), puzzle, i, 0);
  s = play(s, puzzle, j, 1); s = play(s, puzzle, i, 1);
  const original = structuredClone(s);
  s = undo(s); assert.equal(s.cells[i], -1); assert.equal(s.cells[j], 1);
  s = undo(s); assert.equal(s.cells[j], -1); assert.equal(s.history.length, 0);
  s = redo(redo(s)); assert.deepEqual(s, original);
  s = play(s, puzzle, i, -1); assert.equal(s.history.some(c => c.index === i), false);
  s = undo(s); assert.equal(s.cells[j], -1); assert.equal(s.cells[i], -1);
  assert.deepEqual(restoreSession(s, puzzle), s);
});
test('legacy click histories migrate without losing the board, timer or hints', () => {
  const [i, j] = blanks;
  const raw = { ...newSession(puzzle), schemaVersion: 1, elapsedMs: 12345, hints: 3,
    history: [{ index: i, before: -1, after: 0 }, { index: j, before: -1, after: 1 }, { index: i, before: 0, after: 1 }],
    future: [] };
  raw.cells[i] = 1; raw.cells[j] = 1;
  const migrated = restoreSession(raw, puzzle);
  assert.equal(migrated.schemaVersion, 2); assert.deepEqual(migrated.cells, raw.cells);
  assert.equal(migrated.elapsedMs, 12345); assert.equal(migrated.hints, 3);
  assert.equal(undo(migrated).cells[i], -1); assert.equal(undo(undo(migrated)).cells[j], -1);
  assert.deepEqual(restoreSession(migrated, puzzle), migrated);
  const undone = { ...newSession(puzzle), schemaVersion: 1,
    future: [{ index: i, before: 0, after: 1 }, { index: i, before: -1, after: 0 }] };
  const future = restoreSession(undone, puzzle);
  assert.equal(future.future.length, 1); assert.equal(redo(future).cells[i], 1);
  const malformed = structuredClone(raw); malformed.history[2].before = -1;
  assert.throws(() => restoreSession(malformed, puzzle));
});
test('completion requires full legal board; counting is idempotent, redo works after win', () => {
  let s = newSession(puzzle);
  for (const i of blanks) s = play(s, puzzle, i, solution[i]);
  assert.equal(s.complete, true); assert.equal(play(s, puzzle, blanks[0], -1), s);
  const records = recordCompletion({}, s);
  assert.equal(Object.keys(records).length, 1); assert.equal(recordCompletion(records, s), records);
  const back = undo(s); assert.equal(back.complete, false); assert.equal(redo(back).complete, true);
  assert.deepEqual(restoreSession(s, puzzle), s);
  assert.deepEqual(restoreSession(back, puzzle), back);
  const d = { ...s, kind: 'daily', date: '2026-12-13' };
  assert.equal(Object.keys(recordCompletion(recordCompletion({}, d), d)).length, 1);
  assert.equal(recordCompletion(records, back), records);
  let wrong = newSession(puzzle);
  for (const i of blanks) wrong = play(wrong, puzzle, i, i === blanks.at(-1) ? 1 - solution[i] : solution[i]);
  assert.equal(wrong.complete, false); assert.deepEqual(recordCompletion({}, wrong), {});
});
test('reject corrupted, tampered or incompatible saved state', () => {
  const s = newSession(puzzle), i = blanks[0];
  const forged = structuredClone(s); forged.cells[puzzle.clues.cells.findIndex(v => v !== -1)] = -1;
  for (const bad of [null, { ...s, elapsedMs: -1 }, { ...s, puzzleId: 'wrong' }, { ...s, hints: NaN },
    { ...s, kind: 'unknown' }, { ...s, kind: 'daily', date: 'bad' }, { ...s, history: null }, forged,
    { ...s, future: [{ index: i, before: 1, after: 0 }] }, { ...s, cells: Array(16).fill(2) }]) assert.throws(() => restoreSession(bad, puzzle));
});
test('daily mapping fixed in UTC, cycles deliberately every bank length', () => {
  const bank = [1, 2, 3];
  assert.equal(utcDate(new Date('2026-12-13T23:30:00-05:00')), '2026-12-14');
  assert.equal(dailyPuzzle(bank, '2026-12-13'), dailyPuzzle(bank, '2026-12-13'));
  assert.equal(dailyPuzzle(bank, '2026-12-13'), dailyPuzzle(bank, '2026-12-16'));
  assert.throws(() => dailyPuzzle([], '2026-12-13'));
});
