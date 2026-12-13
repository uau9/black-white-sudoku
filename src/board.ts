export const SIZES = [4, 6, 8, 10, 12, 14, 16] as const;
export type Bit = 0 | 1;
export type Cell = -1 | Bit;
export type Axis = 'row' | 'column';
export interface Board { readonly size: number; readonly cells: readonly Cell[] }
export interface Position { readonly row: number; readonly column: number }

export function assertSize(size: number): void {
  if (!(SIZES as readonly number[]).includes(size)) throw new RangeError('Size must be even, from 4 to 16');
}
export function assertBoard(board: Board): void {
  if (!board || typeof board !== 'object') throw new TypeError('Invalid board');
  assertSize(board.size);
  if (!Array.isArray(board.cells) || board.cells.length !== board.size ** 2 ||
      Array.from(board.cells).some(v => v !== -1 && v !== 0 && v !== 1)) {
    throw new TypeError('Board cells must be a dense array of -1, 0, 1 with size² entries');
  }
}
export function createBoard(size: number, cells?: readonly Cell[]): Board {
  assertSize(size);
  if (cells !== undefined && !Array.isArray(cells)) throw new TypeError('Cells must be an array');
  const board: Board = { size, cells: cells === undefined ? Array<Cell>(size * size).fill(-1) : [...cells] };
  assertBoard(board);
  return board;
}
export function indexOf(size: number, p: Position): number {
  assertSize(size);
  if (!Number.isInteger(p.row) || !Number.isInteger(p.column) || p.row < 0 || p.column < 0 ||
      p.row >= size || p.column >= size) throw new RangeError('Position outside board');
  return p.row * size + p.column;
}
export function setCell(board: Board, p: Position, value: Cell): Board {
  assertBoard(board);
  if (value !== -1 && value !== 0 && value !== 1) throw new TypeError('Invalid cell');
  const cells = [...board.cells];
  cells[indexOf(board.size, p)] = value;
  return { size: board.size, cells };
}
export function lineIndices(size: number, axis: Axis, line: number): number[] {
  assertSize(size);
  if (axis !== 'row' && axis !== 'column') throw new TypeError('Invalid axis');
  if (!Number.isInteger(line) || line < 0 || line >= size) throw new RangeError('Invalid line');
  return Array.from({ length: size }, (_, k) => axis === 'row' ? line * size + k : k * size + line);
}
export function positionOf(size: number, index: number): Position {
  assertSize(size);
  if (!Number.isInteger(index) || index < 0 || index >= size * size) throw new RangeError('Invalid index');
  return { row: Math.floor(index / size), column: index % size };
}
