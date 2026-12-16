import { analyze } from "@/strength/estimate";
import type { StrengthResult } from "@/strength/types";
import { DEFAULT_TARGET_BITS } from "@/strength/config";
import { buildCharset, type GeneratedSecret } from "./charset";
import { BITS_PER_WORD, EFF_WORDS } from "./passphrase";
import { cryptoSource, pick, type RandomSource } from "./rng";

export const STRENGTHEN_DISCLAIMER =
  "A fresh random password or passphrase is better than a modified memorable one. " +
  "These variants keep your original text, so if it was ever leaked or reused, " +
  "only the random part we added protects you.";

export interface StrengthenedVariant extends GeneratedSecret {
  kind: "strengthened";
  /** zxcvbn's estimate for the whole variant. */
  analysis: StrengthResult;
  /** Bits credited: min(zxcvbn estimate, zxcvbn(original) + random bits we added). */
  creditedBits: number;
}

type Strategy = "words" | "chars";

const MAX_ADDITIONS = 64;
const CHARSET = buildCharset();

/**
 * Propose variants of the user's password with CSPRNG-chosen words or
 * characters appended. Each candidate is scored with the same zxcvbn engine
 * and is returned only if it reaches `targetBits`.
 *
 * Credited bits are min(zxcvbn(variant), zxcvbn(original) + added bits), so we
 * never claim more than the randomness we actually put in, and never more than
 * zxcvbn thinks the result is worth.
 */
export async function strengthenPassword(
  original: string,
  opts: { targetBits?: number; count?: number } = {},
  source: RandomSource = cryptoSource,
): Promise<StrengthenedVariant[]> {
  const targetBits = opts.targetBits ?? DEFAULT_TARGET_BITS;
  const count = opts.count ?? 3;
  if (!original) return [];

  const base = await analyze(original);
  const strategies: Strategy[] = ["words", "chars", "words"].slice(0, count) as Strategy[];
  const out: StrengthenedVariant[] = [];

  for (const strategy of strategies) {
    let value = original;
    let added = 0;
    for (let n = 1; n <= MAX_ADDITIONS; n++) {
      if (strategy === "words") {
        value += "-" + pick(EFF_WORDS, source);
        added += BITS_PER_WORD;
      } else {
        value += pick(CHARSET, source);
        added += Math.log2(CHARSET.length);
      }
      // Skip zxcvbn until the randomness alone could possibly reach the target.
      if (base.bits + added < targetBits) continue;
      const analysis = await analyze(value);
      const creditedBits = Math.min(analysis.bits, base.bits + added);
      if (creditedBits >= targetBits) {
        out.push({
          value,
          bits: creditedBits,
          creditedBits,
          analysis,
          kind: "strengthened",
          breakdown:
            `your password (${base.bits.toFixed(1)} bits by zxcvbn) + ${n} random ` +
            `${strategy === "words" ? "EFF words" : "characters"} (${added.toFixed(1)} bits); ` +
            `zxcvbn rates the result ${analysis.bits.toFixed(1)} bits`,
        });
        break;
      }
    }
  }
  return out.filter((v) => v.creditedBits >= targetBits);
}
