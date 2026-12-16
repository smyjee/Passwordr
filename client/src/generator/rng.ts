/**
 * The only source of randomness for every generator in this app.
 *
 * It wraps the Web Crypto CSPRNG (crypto.getRandomValues), which is available
 * in all current browsers and in Node ≥ 19 as globalThis.crypto. Math.random
 * is never used. Tests can inject a fake source to check the sampling logic.
 */
export type RandomSource = (buf: Uint32Array) => Uint32Array;

export const cryptoSource: RandomSource = (buf) => {
  if (!globalThis.crypto?.getRandomValues) {
    throw new Error("Web Crypto (crypto.getRandomValues) is not available in this environment");
  }
  return globalThis.crypto.getRandomValues(buf);
};

const TWO_32 = 2 ** 32;

/**
 * Uniform integer in [0, n) without modulo bias.
 *
 * `x % n` on a 32-bit value is biased unless n divides 2^32: the lowest
 * (2^32 mod n) results would come up once more often. We discard any x at or
 * above the largest multiple of n that fits in 2^32 and draw again. At most half the
 * values are ever rejected, so the expected number of draws is under 2.
 */
export function randomInt(n: number, source: RandomSource = cryptoSource): number {
  if (!Number.isInteger(n) || n < 1 || n > TWO_32) {
    throw new RangeError(`randomInt: n must be an integer in [1, 2^32], got ${n}`);
  }
  if (n === 1) return 0;
  const limit = TWO_32 - (TWO_32 % n); // largest multiple of n ≤ 2^32
  const buf = new Uint32Array(1);
  for (;;) {
    source(buf);
    const x = buf[0];
    if (x < limit) return x % n;
  }
}

/** Uniformly random element of a non-empty array or string. */
export function pick<T>(items: ArrayLike<T>, source: RandomSource = cryptoSource): T {
  if (items.length === 0) throw new RangeError("pick: empty input");
  return items[randomInt(items.length, source)];
}
