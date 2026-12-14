import { createBoard, validate } from '../dist/index.js';

export function newSession(puzzle, kind = 'practice', date = null) {
  createBoard(puzzle.clues.size, puzzle.clues.cells);
  return { schemaVersion: 2, puzzleId: puzzle.id, size: puzzle.clues.size,
    cells: [...puzzle.clues.cells], history: [], future: [], elapsedMs: 0, hints: 0,
    complete: false, kind, date };
}
function editable(session, puzzle, index) {
  return Number.isInteger(index) && index >= 0 && index < session.cells.length && puzzle.clues.cells[index] === -1;
}
function completed(session) {
  return validate(createBoard(session.size, session.cells), 'complete').valid;
}
export function play(session, puzzle, index, value) {
  if (!editable(session, puzzle, index) || session.complete || ![-1, 0, 1].includes(value) || session.cells[index] === value) return session;
  // A placement is one whole piece. Recolouring moves that piece to the top
  // of the stack; erasing it removes its placement rather than a colour step.
  const history = session.history.filter(c => c.index !== index);
  if (value !== -1) history.push({ index, before: -1, after: value });
  const next = { ...session, cells: [...session.cells], history, future: [] };
  next.cells[index] = value; next.complete = completed(next);
  return next;
}
export function undo(session) {
  const command = session.history.at(-1);
  if (!command) return session;
  const next = { ...session, cells: [...session.cells], history: session.history.slice(0, -1),
    future: [...session.future, command], complete: false };
  next.cells[command.index] = -1;
  return next;
}
export function redo(session) {
  const command = session.future.at(-1);
  if (!command) return session;
  const next = { ...session, cells: [...session.cells], history: [...session.history, command], future: session.future.slice(0, -1) };
  next.cells[command.index] = command.after; next.complete = completed(next);
  return next;
}
export function restoreSession(raw, puzzle) {
  if (!raw || ![1, 2].includes(raw.schemaVersion) || raw.puzzleId !== puzzle.id || raw.size !== puzzle.clues.size ||
      !['practice', 'daily'].includes(raw.kind) || (raw.kind === 'daily' && !/^\d{4}-\d{2}-\d{2}$/.test(raw.date)) ||
      !Number.isFinite(raw.elapsedMs) || raw.elapsedMs < 0 || raw.elapsedMs > 31_536_000_000 ||
      !Number.isSafeInteger(raw.hints) || raw.hints < 0 ||
      !Array.isArray(raw.history) || !Array.isArray(raw.future) || raw.history.length + raw.future.length > 10000) throw Error('Invalid saved session');
  createBoard(raw.size, raw.cells);
  let s = newSession(puzzle, raw.kind, raw.date);
  // Validate the original chronological chain before migrating old click-by-click saves.
  // Replaying through play() would silently normalize malformed legacy histories.
  const replay = command => {
    if (!command || s.complete || !editable(s, puzzle, command.index) || s.cells[command.index] !== command.before ||
        ![-1, 0, 1].includes(command.after) || command.before === command.after ||
        raw.schemaVersion === 2 && (command.before !== -1 || command.after === -1)) throw Error('Invalid saved history');
    s = { ...s, cells: [...s.cells] }; s.cells[command.index] = command.after;
    s.complete = completed(s);
  };
  for (const c of raw.history) replay(c);
  if (s.cells.some((v, i) => v !== raw.cells[i])) throw Error('History and board disagree');
  const active = s;
  for (const c of [...raw.future].reverse()) replay(c);
  const placements = new Map();
  for (const c of raw.history) {
    placements.delete(c.index);
    if (c.after !== -1) placements.set(c.index, { index: c.index, before: -1, after: c.after });
  }
  const future = new Map();
  for (const c of [...raw.future].reverse()) if (active.cells[c.index] === -1) {
    if (c.after === -1) future.delete(c.index);
    else future.set(c.index, { index: c.index, before: -1, after: c.after });
  }
  return { ...active, history: [...placements.values()], future: [...future.values()].reverse(), elapsedMs: raw.elapsedMs, hints: raw.hints };
}
export function utcDate(now = new Date()) { return now.toISOString().slice(0, 10); }
export function dailyPuzzle(bank, date = utcDate()) {
  const day = Date.parse(`${date}T00:00:00Z`) / 86400000;
  if (!bank.length || !Number.isInteger(day)) throw Error('Invalid daily bank/date');
  return bank[((day % bank.length) + bank.length) % bank.length];
}
export function recordCompletion(records, session) {
  if (!session.complete) return records;
  const key = session.kind === 'daily' ? `daily:${session.date}` : session.puzzleId;
  if (records[key]) return records;
  return { ...records, [key]: { elapsedMs: session.elapsedMs, hints: session.hints, size: session.size, kind: session.kind } };
}
