import { assertBoard, lineIndices } from './board.js';
import type { Axis, Board } from './board.js';

export interface Violation {
  readonly code: 'balance' | 'triple' | 'duplicate' | 'incomplete';
  readonly indices: readonly number[];
  readonly axis?: Axis;
  readonly line?: number;
  readonly otherLine?: number;
}
export interface Validation { readonly valid: boolean; readonly complete: boolean; readonly violations: readonly Violation[] }

export function validate(board: Board, mode: 'partial' | 'complete' = 'partial'): Validation {
  assertBoard(board);
  if (mode !== 'partial' && mode !== 'complete') throw new TypeError('Invalid validation mode');
  const violations: Violation[] = [];
  const n = board.size;
  const empty = board.cells.flatMap((v, i) => v === -1 ? [i] : []);
  if (mode === 'complete' && empty.length) violations.push({ code: 'incomplete', indices: empty });
  for (const axis of ['row', 'column'] as const) {
    const seen = new Map<string, number>();
    for (let line = 0; line < n; line++) {
      const indices = lineIndices(n, axis, line);
      const values = indices.map(i => board.cells[i]!);
      for (const bit of [0, 1]) {
        if (values.filter(v => v === bit).length > n / 2) {
          violations.push({ code: 'balance', axis, line, indices: indices.filter(i => board.cells[i] === bit) });
        }
      }
      for (let k = 0; k < n - 2; k++) {
        if (values[k] !== -1 && values[k] === values[k + 1] && values[k] === values[k + 2]) {
          violations.push({ code: 'triple', axis, line, indices: indices.slice(k, k + 3) });
        }
      }
      if (!values.includes(-1)) {
        const key = values.join('');
        const otherLine = seen.get(key);
        if (otherLine !== undefined) violations.push({ code: 'duplicate', axis, line, otherLine,
          indices: [...lineIndices(n, axis, otherLine), ...indices] });
        else seen.set(key, line);
      }
    }
  }
  return { valid: violations.length === 0, complete: empty.length === 0, violations };
}
