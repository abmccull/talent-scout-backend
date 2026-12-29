import type { Rng } from "./types.ts";

export const defaultRng: Rng = () => Math.random();

export function randomInt(rng: Rng, min: number, max: number): number {
  if (max < min) {
    return min;
  }
  return Math.floor(rng() * (max - min + 1)) + min;
}

export function pickOne<T>(rng: Rng, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)] ?? items[0];
}

/** Deterministic RNG for tests. */
export function mulberry32(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state += 0x6D2B79F5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
