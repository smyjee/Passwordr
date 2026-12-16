import type { AttackerScenario } from "./config";

export type ZxcvbnScore = 0 | 1 | 2 | 3 | 4;

/** One pattern zxcvbn found in the password (its "match sequence"). */
export interface PatternMatch {
  /** dictionary, spatial, repeat, sequence, date, regex, bruteforce, ... */
  pattern: string;
  /** The substring of the password this match covers. Never leaves the browser. */
  token: string;
  i: number;
  j: number;
  guessesLog10: number;
  /** Human-readable extra detail, e.g. "common password (rank 3)". */
  detail?: string;
}

export interface Range {
  min: number;
  max: number;
}

export interface CrackTimeEstimate {
  scenario: AttackerScenario["id"];
  label: string;
  description: string;
  guessesPerSecond: Range;
  /** Seconds to exhaust `guesses` at the scenario's rate. min uses the fastest rate. */
  seconds: Range;
}

export type QuantumRatingId = "weak" | "classicalOnly" | "strong" | "quantumResistant";

export interface QuantumEstimate {
  /** Effective security against Grover, in bits: classical bits / 2. */
  postQuantumBits: number;
  /** Expected sequential Grover iterations ≈ (π/4)·√guesses. */
  groverIterations: number;
  /** Hypothetical time range for the configured oracle rates and machine count. */
  seconds: Range;
  oracleCallsPerSecond: Range;
  parallelMachines: number;
  /** True when a classical GPU cluster would finish sooner than the hypothetical quantum machine. */
  classicalIsFaster: boolean;
  /** Shor's algorithm does not apply to passwords. No time is computed for it, on purpose. */
  shorNote: string;
}

export interface Rating<Id extends string> {
  id: Id;
  label: string;
  description: string;
}

export interface StrengthResult {
  /** zxcvbn score, 0 (too guessable) to 4 (very unguessable). */
  score: ZxcvbnScore;
  /** zxcvbn's estimate of the guesses an attacker with a good wordlist needs. */
  guesses: number;
  guessesLog10: number;
  /** Effective entropy in bits = log2(guesses). */
  bits: number;
  /**
   * charset^length in bits: what you'd get if every character were picked at
   * random from the character classes present. An UPPER BOUND, not a strength.
   */
  naiveUpperBoundBits: number;
  sequence: PatternMatch[];
  feedback: { warning: string | null; suggestions: string[] };
  crackTimes: CrackTimeEstimate[];
  quantum: QuantumEstimate;
  classicalRating: Rating<"veryWeak" | "weak" | "fair" | "strong" | "veryStrong">;
  quantumRating: Rating<QuantumRatingId>;
}
