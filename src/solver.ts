import { assertBoard, createBoard, lineIndices } from './board.js';
import type { Board, Cell } from './board.js';
import { validate } from './rules.js';
import { linePatterns } from './patterns.js';
import { positiveInteger, random, shuffle } from './random.js';

export interface SearchOptions { readonly maxNodes?: number; readonly maxWork?: number; readonly seed?: number }
export interface SearchResult {
  readonly status: 'none' | 'unique' | 'multiple' | 'unknown';
  /** Saturated at 2. unknown may have 0 or 1 solutions. */
  readonly count: number;
  readonly solutions: readonly Board[];
  readonly exhaustive: boolean;
  readonly nodes: number;
  readonly work: number;
}
type Domains = number[][];

/** Exact line-domain CSP, stops at 2 solutions; never claims uniqueness on budget exhaustion. */
export function solve(board: Board, options: SearchOptions = {}): SearchResult {
  assertBoard(board);
  const maxNodes = positiveInteger(options.maxNodes ?? 100_000, 'maxNodes');
  const maxWork = positiveInteger(options.maxWork ?? 20_000_000, 'maxWork');
  const rng = options.seed === undefined ? undefined : random(options.seed);
  let nodes = 0, work = 0, exhausted = false;
  const solutions: Board[] = [];
  function result(): SearchResult {
    return { status: solutions.length >= 2 ? 'multiple' : exhausted ? 'unknown' : solutions.length === 1 ? 'unique' : 'none',
      count: solutions.length, solutions, exhaustive: !exhausted && solutions.length < 2, nodes, work };
  }
  if (!validate(board).valid) return result();
  const n = board.size, all = (1 << n) - 1;
  const patterns = linePatterns(n);
  const domains: Domains = [];
  for (const axis of ['row', 'column'] as const) for (let l = 0; l < n; l++) {
    let ones = 0, zeros = 0;
    lineIndices(n, axis, l).forEach((index, k) => {
      if (board.cells[index] === 1) ones |= 1 << k;
      if (board.cells[index] === 0) zeros |= 1 << k;
    });
    domains.push(patterns.filter(p => (p & ones) === ones && (p & zeros) === 0));
  }
  function spend(amount: number): boolean {
    if (work + amount > maxWork) { exhausted = true; return false; }
    work += amount; return true;
  }
  function propagate(d: Domains): boolean {
    let changed = true;
    while (changed) {
      changed = false;
      // All-different singleton elimination, independently for rows and columns.
      for (const start of [0, n]) {
        const fixed = new Set<number>();
        for (let l = start; l < start + n; l++) {
          const domain = d[l]!;
          if (!domain.length) return false;
          if (domain.length === 1) {
            if (fixed.has(domain[0]!)) return false;
            fixed.add(domain[0]!);
          }
        }
        for (let l = start; l < start + n; l++) if (d[l]!.length > 1) {
          if (!spend(d[l]!.length)) return false;
          const next = d[l]!.filter(p => !fixed.has(p));
          if (next.length !== d[l]!.length) { d[l] = next; changed = true; }
          if (!next.length) return false;
        }
      }
      // Cell support: consensus bits of one axis constrain the other axis.
      const ones: number[] = [], zeros: number[] = [];
      for (const domain of d) {
        if (!spend(domain.length)) return false;
        let and = all, or = 0;
        for (const p of domain) { and &= p; or |= p; }
        ones.push(and); zeros.push(all ^ or);
      }
      for (let l = 0; l < 2 * n; l++) {
        const offset = l < n ? n : 0, bit = l % n;
        let mustOne = 0, mustZero = 0;
        for (let k = 0; k < n; k++) {
          if ((ones[offset + k]! >> bit) & 1) mustOne |= 1 << k;
          if ((zeros[offset + k]! >> bit) & 1) mustZero |= 1 << k;
        }
        if (!spend(d[l]!.length)) return false;
        const next = d[l]!.filter(p => (p & mustOne) === mustOne && (p & mustZero) === 0);
        if (!next.length) return false;
        if (next.length !== d[l]!.length) { d[l] = next; changed = true; }
      }
    }
    return true;
  }
  function search(d: Domains): void {
    if (exhausted || solutions.length >= 2) return;
    if (nodes >= maxNodes) { exhausted = true; return; }
    nodes++;
    if (!propagate(d)) return;
    let best = -1;
    for (let l = 0; l < d.length; l++) if (d[l]!.length > 1 && (best < 0 || d[l]!.length < d[best]!.length)) best = l;
    if (best < 0) {
      const cells = Array.from({ length: n * n }, (_, i) => ((d[Math.floor(i / n)]![0]! >> (i % n)) & 1) as Cell);
      const candidate = createBoard(n, cells);
      if (!validate(candidate, 'complete').valid) throw new Error('Solver invariant violated');
      solutions.push(candidate); return;
    }
    const choices = rng ? shuffle(d[best]!, rng) : d[best]!;
    for (const p of choices) {
      const child = d.map(domain => [...domain]); child[best] = [p];
      search(child);
      if (exhausted || solutions.length >= 2) break;
    }
  }
  search(domains);
  return result();
}
