import { assertSize } from './board.js';

const cache = new Map<number, readonly number[]>();
/** Bit k corresponds to position k; cached arrays cannot be mutated. */
export function linePatterns(size: number): readonly number[] {
  assertSize(size);
  const known = cache.get(size);
  if (known) return known;
  const result: number[] = [];
  function visit(k: number, ones: number, mask: number): void {
    if (ones > size / 2 || k - ones > size / 2) return;
    if (k === size) { result.push(mask); return; }
    for (const bit of [0, 1]) {
      if (k >= 2 && ((mask >> (k - 1)) & 1) === bit && ((mask >> (k - 2)) & 1) === bit) continue;
      visit(k + 1, ones + bit, mask | (bit << k));
    }
  }
  visit(0, 0, 0);
  const frozen = Object.freeze(result);
  cache.set(size, frozen);
  return frozen;
}
