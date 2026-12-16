// Repeatable random numbers: the same inputs always give the same number, so a field of
// flowers, a mountain range or a swarm of boxes looks the same on every frame and every
// export, without storing anything.
//
// Written for this app. Each input is rounded to a whole number (to 1/1024, so 2.25 and
// 2.5 still differ), then stirred: multiply by a large odd number, fold the high bits
// back down with xor, and repeat. Two rounds of that spread a change of 1 in any input
// across all 32 bits, so neighbours (item 7 and item 8) look unrelated. The multipliers
// are arbitrary odd numbers picked for this file.

const M1 = 0x2c1b3c6d
const M2 = 0x297a2d39
const M3 = 0x6b43a9b5

function stir(h: number): number {
  h = Math.imul(h ^ (h >>> 16), M1)
  h = Math.imul(h ^ (h >>> 13), M2)
  return h ^ (h >>> 16)
}

const whole = (x: number): number => Math.round(x * 1024) | 0

/** A repeatable random number in 0..1 (never 1) for up to three numbers. */
export function rand(a: number, b = 0, c = 0): number {
  let h = stir(whole(a) + M3)
  h = stir(h ^ whole(b))
  h = stir(h + whole(c))
  return (h >>> 0) / 4294967296
}

/**
 * A repeatable stream of random numbers in 0..1 for a seed: the same seed always gives the
 * same sequence (an antler's branches, a circuit board's traces). Each call stirs the seed
 * together with a counter, using the same steps as `rand`. Fractional seeds count too,
 * down to about one millionth.
 */
export function seeded(seed: number): () => number {
  const whole1 = Math.floor(seed)
  const part = Math.floor((seed - whole1) * 1048576)
  const base = stir(stir((whole1 | 0) + M3) ^ part)
  let count = 0
  return () => {
    count++
    return (stir(stir(base + Math.imul(count, M1)) ^ count) >>> 0) / 4294967296
  }
}
