import { DEFAULT_TARGET_BITS } from "@/strength/config";
import { cryptoSource, pick, randomInt, type RandomSource } from "./rng";
import type { GeneratedSecret } from "./charset";
import wordlistRaw from "./eff_large_wordlist.txt?raw";

/** EFF large wordlist (CC BY 3.0 US, see WORDLIST_LICENSE.md). */
export const EFF_WORDS: readonly string[] = wordlistRaw.trim().split(/\r?\n/);
if (EFF_WORDS.length !== 7776) {
  throw new Error(`EFF wordlist should have 7776 words, found ${EFF_WORDS.length}`);
}
/** log2(7776) ≈ 12.925 bits per word. */
export const BITS_PER_WORD = Math.log2(EFF_WORDS.length);

export const SEPARATORS = ["-", " ", ".", "_"] as const;
export type Separator = (typeof SEPARATORS)[number];

export interface PassphraseOptions {
  targetBits?: number;
  separator?: Separator;
  /**
   * none: all lowercase. first: capitalise every word (fixed rule, +0 bits).
   * random: each word capitalised with probability 1/2 by the CSPRNG (+1 bit per word).
   */
  capitalize?: "none" | "first" | "random";
  /** Append one random digit to one random word (+log2(10) bits, position not counted). */
  includeDigit?: boolean;
}

function extraBits(words: number, opts: PassphraseOptions): number {
  return (opts.capitalize === "random" ? words : 0) + (opts.includeDigit ? Math.log2(10) : 0);
}

/** Fewest words whose entropy, plus any random options, reaches the target. */
export function requiredWords(targetBits: number, opts: PassphraseOptions = {}): number {
  let n = 1;
  while (n * BITS_PER_WORD + extraBits(n, opts) < targetBits) n++;
  return n;
}

const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);

export function generatePassphrase(
  opts: PassphraseOptions = {},
  source: RandomSource = cryptoSource,
): GeneratedSecret {
  const targetBits = opts.targetBits ?? DEFAULT_TARGET_BITS;
  const separator = opts.separator ?? "-";
  const n = requiredWords(targetBits, opts);

  const words = Array.from({ length: n }, () => {
    const w = pick(EFF_WORDS, source);
    if (opts.capitalize === "first") return cap(w);
    if (opts.capitalize === "random") return randomInt(2, source) ? cap(w) : w;
    return w;
  });
  if (opts.includeDigit) {
    const i = randomInt(n, source);
    words[i] += String(randomInt(10, source));
  }

  const bits = n * BITS_PER_WORD + extraBits(n, opts);
  const parts = [`${n} words × ${BITS_PER_WORD.toFixed(2)} bits`];
  if (opts.capitalize === "random") parts.push(`${n} random capitalisations × 1 bit`);
  if (opts.includeDigit) parts.push(`1 random digit × ${Math.log2(10).toFixed(2)} bits`);
  return { value: words.join(separator), bits, kind: "passphrase", breakdown: parts.join(" + ") };
}
