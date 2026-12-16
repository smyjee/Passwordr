import { DEFAULT_TARGET_BITS } from "@/strength/config";
import { cryptoSource, pick, type RandomSource } from "./rng";

export const LOWER = "abcdefghijklmnopqrstuvwxyz";
export const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
export const DIGITS = "0123456789";
/** The 32 printable ASCII symbols (space left out on purpose). */
export const SYMBOLS = "!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~";
/** Characters that are easy to confuse with each other when read or typed by hand. */
export const AMBIGUOUS = "Il1|O0o`'\"";

export interface CharsetOptions {
  lower?: boolean;
  upper?: boolean;
  digits?: boolean;
  symbols?: boolean;
  excludeAmbiguous?: boolean;
}

export interface RandomPasswordOptions extends CharsetOptions {
  /** Entropy to reach, in bits. Default 128. */
  targetBits?: number;
}

export interface GeneratedSecret {
  value: string;
  /** Exact entropy of the generating process: log2(number of equally likely outputs). */
  bits: number;
  kind: "random" | "passphrase" | "strengthened";
  /** What the bits are made of, for display. */
  breakdown: string;
}

export function buildCharset(opts: CharsetOptions = {}): string {
  const { lower = true, upper = true, digits = true, symbols = true, excludeAmbiguous = false } = opts;
  let set = (lower ? LOWER : "") + (upper ? UPPER : "") + (digits ? DIGITS : "") + (symbols ? SYMBOLS : "");
  if (excludeAmbiguous) set = Array.from(set).filter((c) => !AMBIGUOUS.includes(c)).join("");
  return set;
}

/** Length needed for `targetBits` with an alphabet of `charsetSize` symbols. */
export function requiredLength(targetBits: number, charsetSize: number): number {
  if (charsetSize < 2) throw new RangeError("Charset needs at least 2 characters");
  return Math.max(1, Math.ceil(targetBits / Math.log2(charsetSize)));
}

/**
 * Every character is drawn independently and uniformly from the charset. We
 * deliberately do NOT force "at least one of each class": that rule removes
 * outputs, lowers the entropy and makes the arithmetic dishonest.
 */
export function generateRandomPassword(
  opts: RandomPasswordOptions = {},
  source: RandomSource = cryptoSource,
): GeneratedSecret {
  const targetBits = opts.targetBits ?? DEFAULT_TARGET_BITS;
  const charset = buildCharset(opts);
  const length = requiredLength(targetBits, charset.length);
  let value = "";
  for (let i = 0; i < length; i++) value += pick(charset, source);
  const perChar = Math.log2(charset.length);
  return {
    value,
    bits: length * perChar,
    kind: "random",
    breakdown: `${length} characters × log2(${charset.length}) = ${length} × ${perChar.toFixed(2)} bits`,
  };
}
