import type { ZxcvbnFactory, MatchExtended, OptionsType } from "@zxcvbn-ts/core";
import { estimateCrackTimes } from "./crackTime";
import { estimateQuantum, type QuantumOptions } from "./quantum";
import { classicalRating, quantumRating } from "./rating";
import type { PatternMatch, StrengthResult, ZxcvbnScore } from "./types";

let factoryPromise: Promise<ZxcvbnFactory> | null = null;

/**
 * Loads zxcvbn and its dictionaries (≈1.5 MB) the first time it is needed.
 * The dynamic imports let Vite split them out of the main bundle.
 */
export function loadEstimator(): Promise<ZxcvbnFactory> {
  if (!factoryPromise) {
    factoryPromise = (async () => {
      const [core, common, en] = await Promise.all([
        import("@zxcvbn-ts/core"),
        import("@zxcvbn-ts/language-common"),
        import("@zxcvbn-ts/language-en"),
      ]);
      const options: OptionsType = {
        translations: en.translations,
        graphs: common.adjacencyGraphs,
        dictionary: { ...common.dictionary, ...en.dictionary },
        // Catches near-misses of whole dictionary entries ("passwrod", "p4ssw0rd1").
        useLevenshteinDistance: true,
      };
      return new core.ZxcvbnFactory(options);
    })();
    factoryPromise.catch(() => {
      factoryPromise = null; // allow a retry after a failed chunk load
    });
  }
  return factoryPromise;
}

/** Charset^length upper bound, from the character classes actually present. */
export function naiveUpperBoundBits(password: string): number {
  const chars = Array.from(password);
  if (chars.length === 0) return 0;
  let pool = 0;
  if (/[a-z]/.test(password)) pool += 26;
  if (/[A-Z]/.test(password)) pool += 26;
  if (/[0-9]/.test(password)) pool += 10;
  if (/[ -/:-@[-`{-~]/.test(password)) pool += 33; // printable ASCII symbols + space
  // eslint-disable-next-line no-control-regex
  if (/[^\x00-\x7f]/.test(password)) pool += 100; // rough allowance for non-ASCII
  return chars.length * Math.log2(Math.max(pool, 2));
}

function describeMatch(m: MatchExtended): string | undefined {
  switch (m.pattern) {
    case "dictionary": {
      const name = String(m.dictionaryName ?? "").replace(/-\w+$/, "");
      const parts = [`${name} word "${m.matchedWord}" (rank ${m.rank})`];
      if (m.l33t) parts.push("with l33t substitutions");
      if (m.reversed) parts.push("reversed");
      return parts.join(", ");
    }
    case "spatial":
      return `keyboard pattern on ${m.graph}, ${m.turns} turn(s)`;
    case "repeat":
      return `repeated ${m.repeatCount}×`;
    case "sequence":
      return `${m.ascending ? "ascending" : "descending"} ${m.sequenceName} sequence`;
    case "date":
      return `date ${m.year}-${String(m.month).padStart(2, "0")}-${String(m.day).padStart(2, "0")}`;
    case "regex":
      return m.regexName === "recentYear" ? "recent year" : String(m.regexName);
    case "wordSequence":
      return `${m.wordCount} words from ${m.dictionaryName}`;
    case "bruteforce":
      return "no pattern found (brute force)";
    default:
      return undefined;
  }
}

/** Combine a raw zxcvbn guess count into the full result. Exported for tests. */
export function buildResult(
  zx: {
    score: ZxcvbnScore;
    guesses: number;
    guessesLog10: number;
    sequence: MatchExtended[];
    feedback: { warning: string | null; suggestions: string[] };
  },
  password: string,
  quantumOptions?: QuantumOptions,
): StrengthResult {
  const bits = zx.guessesLog10 * Math.log2(10);
  const sequence: PatternMatch[] = zx.sequence.map((m) => ({
    pattern: m.pattern,
    token: m.token,
    i: m.i,
    j: m.j,
    guessesLog10: typeof m.guessesLog10 === "number" ? m.guessesLog10 : 0,
    detail: describeMatch(m),
  }));
  return {
    score: zx.score,
    guesses: zx.guesses,
    guessesLog10: zx.guessesLog10,
    bits,
    naiveUpperBoundBits: naiveUpperBoundBits(password),
    sequence,
    feedback: { warning: zx.feedback.warning || null, suggestions: [...zx.feedback.suggestions] },
    crackTimes: estimateCrackTimes(zx.guesses),
    quantum: estimateQuantum(zx.guesses, bits, quantumOptions),
    classicalRating: classicalRating(zx.score),
    quantumRating: quantumRating(bits),
  };
}

/**
 * Estimate a password's strength entirely in this process: nothing is sent
 * over the network, logged or stored.
 *
 * @param userInputs words specific to the user (name, email, site) that
 *   zxcvbn should treat as highly guessable.
 */
export async function analyze(
  password: string,
  userInputs: (string | number)[] = [],
  quantumOptions?: QuantumOptions,
): Promise<StrengthResult> {
  const zxcvbn = await loadEstimator();
  const zx = await zxcvbn.checkAsync(password, userInputs);
  return buildResult(zx as Parameters<typeof buildResult>[0], password, quantumOptions);
}
