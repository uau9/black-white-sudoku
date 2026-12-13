/** Mulberry32, fixed unsigned 32-bit seed; versioned for reproducibility. */
export const RANDOM_VERSION = 'mulberry32-v1';
export function random(seed: number): () => number {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('Seed must be uint32');
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle<T>(input: readonly T[], rng: () => number): T[] {
  const result = [...input];
  for (let k = result.length - 1; k > 0; k--) {
    const j = Math.floor(rng() * (k + 1));
    [result[k], result[j]] = [result[j]!, result[k]!];
  }
  return result;
}
export function positiveInteger(value: number, name: string): number {
  if (!Number.isSafeInteger(value) || value < 1) throw new RangeError(`${name} must be a positive safe integer`);
  return value;
}
