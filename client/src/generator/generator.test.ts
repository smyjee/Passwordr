import { afterEach, describe, expect, it, vi } from "vitest";
import { randomInt, pick, type RandomSource } from "./rng";
import { buildCharset, generateRandomPassword, requiredLength, AMBIGUOUS, SYMBOLS } from "./charset";
import { generatePassphrase, requiredWords, EFF_WORDS, BITS_PER_WORD } from "./passphrase";
import { strengthenPassword } from "./strengthen";
import { analyze } from "@/strength/estimate";

/** A source that replays a fixed list of 32-bit values, then fails loudly. */
function replay(values: number[]): RandomSource & { calls: number } {
  let i = 0;
  const fn = ((buf: Uint32Array) => {
    fn.calls++;
    if (i >= values.length) throw new Error("replay source exhausted");
    for (let k = 0; k < buf.length; k++) buf[k] = values[i++];
    return buf;
  }) as RandomSource & { calls: number };
  fn.calls = 0;
  return fn;
}

/** Wraps the real CSPRNG and counts calls. */
function countingCrypto(): RandomSource & { calls: number } {
  const fn = ((buf: Uint32Array) => {
    fn.calls++;
    return globalThis.crypto.getRandomValues(buf);
  }) as RandomSource & { calls: number };
  fn.calls = 0;
  return fn;
}

afterEach(() => vi.restoreAllMocks());

describe("randomInt (rejection sampling)", () => {
  it("rejects values at or above the largest multiple of n", () => {
    // n = 3: 2^32 mod 3 = 1, so limit = 2^32 - 1 and 0xFFFFFFFF must be redrawn.
    const src = replay([0xffffffff, 0xffffffff, 7]);
    expect(randomInt(3, src)).toBe(7 % 3);
    expect(src.calls).toBe(3);
  });

  it("accepts the value just below the limit", () => {
    const src = replay([0xfffffffe]);
    expect(randomInt(3, src)).toBe(0xfffffffe % 3);
    expect(src.calls).toBe(1);
  });

  it("never rejects when n divides 2^32", () => {
    const src = replay([0xffffffff]);
    expect(randomInt(256, src)).toBe(255);
  });

  it("maps an evenly spread input onto exactly equal bucket counts", () => {
    // Feed every accepted residue class an equal number of times: the result
    // must be perfectly flat. Plain `x % n` over the full range would not be.
    const n = 94;
    const limit = 2 ** 32 - (2 ** 32 % n);
    const step = limit / (n * 1000);
    const values = Array.from({ length: n * 1000 }, (_, i) => Math.floor(i * step));
    const src = replay(values);
    const counts = new Array(n).fill(0);
    for (let i = 0; i < values.length; i++) counts[randomInt(n, src)]++;
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
  });

  it("is close to uniform with the real CSPRNG (chi-square, p > 0.0001)", () => {
    const n = 7;
    const draws = 70_000;
    const counts = new Array(n).fill(0);
    for (let i = 0; i < draws; i++) counts[randomInt(n)]++;
    const expected = draws / n;
    const chi2 = counts.reduce((s, c) => s + (c - expected) ** 2 / expected, 0);
    expect(chi2).toBeLessThan(27.86); // critical value for 6 d.o.f. at p = 0.0001
  });

  it("validates n", () => {
    expect(() => randomInt(0)).toThrow(RangeError);
    expect(() => randomInt(1.5)).toThrow(RangeError);
    expect(randomInt(1)).toBe(0);
    expect(() => pick([])).toThrow(RangeError);
  });
});

describe("only the CSPRNG is used", () => {
  it("never calls Math.random", async () => {
    const spy = vi.spyOn(Math, "random");
    generateRandomPassword();
    generatePassphrase({ capitalize: "random", includeDigit: true });
    await strengthenPassword("tr0ub4dor", { count: 2 });
    expect(spy).not.toHaveBeenCalled();
  });

  it("draws from crypto.getRandomValues by default", () => {
    const spy = vi.spyOn(globalThis.crypto, "getRandomValues");
    generateRandomPassword({ targetBits: 64 });
    expect(spy).toHaveBeenCalled();
  });

  it("uses the injected source for every draw", () => {
    const src = countingCrypto();
    const spy = vi.spyOn(globalThis.crypto, "getRandomValues");
    const p = generateRandomPassword({ targetBits: 128 }, src);
    expect(src.calls).toBeGreaterThanOrEqual(p.value.length);
    // the wrapper itself calls getRandomValues, once per draw, nothing else does
    expect(spy).toHaveBeenCalledTimes(src.calls);
  });
});

describe("random-character generator", () => {
  it("full printable set: 94 chars, 20 characters ≥ 128 bits", () => {
    expect(buildCharset().length).toBe(94);
    const p = generateRandomPassword();
    expect(p.value).toHaveLength(20);
    expect(p.bits).toBeGreaterThanOrEqual(128);
    expect(p.bits).toBeCloseTo(20 * Math.log2(94));
  });

  it.each([64, 80, 100, 128, 160, 256])("reaches a %i-bit target", (target) => {
    const p = generateRandomPassword({ targetBits: target });
    expect(p.bits).toBeGreaterThanOrEqual(target);
    expect(p.value.length).toBe(requiredLength(target, 94));
    // and is not longer than needed
    expect((p.value.length - 1) * Math.log2(94)).toBeLessThan(target);
  });

  it("excluding ambiguous characters and symbols shrinks the set and lengthens the password", () => {
    const set = buildCharset({ symbols: false, excludeAmbiguous: true });
    for (const c of AMBIGUOUS) expect(set).not.toContain(c);
    for (const c of SYMBOLS) expect(set).not.toContain(c);
    const p = generateRandomPassword({ symbols: false, excludeAmbiguous: true });
    expect(p.value.length).toBe(Math.ceil(128 / Math.log2(set.length)));
    expect(p.value.length).toBeGreaterThan(20);
    for (const c of p.value) expect(set).toContain(c);
    expect(p.bits).toBeGreaterThanOrEqual(128);
  });

  it("zxcvbn also rates it highly", async () => {
    const p = generateRandomPassword();
    expect((await analyze(p.value)).score).toBe(4);
  });
});

describe("passphrase generator", () => {
  it("uses the full EFF large wordlist", () => {
    expect(EFF_WORDS).toHaveLength(7776);
    expect(new Set(EFF_WORDS).size).toBe(7776);
    expect(BITS_PER_WORD).toBeCloseTo(12.925, 3);
  });

  it("10 words ≈ 129 bits for the default 128-bit target", () => {
    const p = generatePassphrase();
    const words = p.value.split("-");
    expect(words).toHaveLength(10);
    for (const w of words) expect(EFF_WORDS).toContain(w);
    expect(p.bits).toBeCloseTo(129.25, 1);
  });

  it.each([40, 64, 100, 128, 200])("reaches a %i-bit target with the fewest words", (target) => {
    const p = generatePassphrase({ targetBits: target, separator: " " });
    const n = p.value.split(" ").length;
    expect(p.bits).toBeGreaterThanOrEqual(target);
    expect((n - 1) * BITS_PER_WORD).toBeLessThan(target);
  });

  it("counts only random options as extra entropy", () => {
    expect(requiredWords(128, { capitalize: "first" })).toBe(10);
    // 9 words × 12.925 + 9 random capitalisation bits + 3.32 digit bits = 128.7
    expect(requiredWords(128, { capitalize: "random", includeDigit: true })).toBe(9);
    const p = generatePassphrase({ capitalize: "random", includeDigit: true, separator: "." });
    expect(p.bits).toBeGreaterThanOrEqual(128);
    expect(p.value).toMatch(/\d/);
  });

  it("zxcvbn rates it highly", async () => {
    expect((await analyze(generatePassphrase().value)).score).toBe(4);
  });
});

describe("strengthen my password", () => {
  it("only returns variants that reach the target", async () => {
    const variants = await strengthenPassword("Summer2024!", { targetBits: 128 });
    expect(variants.length).toBeGreaterThan(0);
    for (const v of variants) {
      expect(v.value.startsWith("Summer2024!")).toBe(true);
      expect(v.creditedBits).toBeGreaterThanOrEqual(128);
      expect(v.analysis.bits).toBeGreaterThanOrEqual(128);
    }
  });

  it("returns nothing for an empty input", async () => {
    expect(await strengthenPassword("")).toEqual([]);
  });
});
