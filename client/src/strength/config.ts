/**
 * Every number the strength engine uses to turn a guess count into a time or
 * a rating lives in this file. Change them here and nowhere else.
 *
 * The guess count itself comes from zxcvbn (see estimate.ts). Everything below
 * is an assumption about the attacker. These are order-of-magnitude figures,
 * not measurements of any particular system.
 */

export interface AttackerScenario {
  id: "onlineThrottled" | "onlineUnthrottled" | "offlineSlowHash" | "offlineFastHash";
  label: string;
  description: string;
  /** Guesses per second. `min === max` for single-figure scenarios. */
  guessesPerSecond: { min: number; max: number };
  source: string;
}

export const ATTACKER_SCENARIOS: readonly AttackerScenario[] = [
  {
    id: "onlineThrottled",
    label: "Online, throttled",
    description: "Guessing through a login form that rate-limits or locks out.",
    // 10 guesses per hour. NIST SP 800-63B §5.2.2 requires verifiers to limit
    // failed attempts (at most 100 consecutive failures per account). zxcvbn's
    // own default is 100/hour; we use the stricter 10/hour of a well-run service.
    guessesPerSecond: { min: 10 / 3600, max: 10 / 3600 },
    source: "NIST SP 800-63B §5.2.2 (rate limiting); zxcvbn uses 100/h",
  },
  {
    id: "onlineUnthrottled",
    label: "Online, unthrottled",
    description: "Guessing through a login endpoint with no rate limiting.",
    // 10 guesses per second: a network round-trip bound, also from zxcvbn.
    guessesPerSecond: { min: 10, max: 10 },
    source: "zxcvbn (Wheeler 2016)",
  },
  {
    id: "offlineSlowHash",
    label: "Offline, slow hash",
    description: "Stolen database hashed with bcrypt, scrypt or Argon2 at sensible cost settings.",
    // 10^4 guesses per second. A single high-end GPU manages roughly 10^4-10^5
    // bcrypt (cost 10-12) hashes/s in public hashcat benchmarks, and Argon2id with
    // OWASP-recommended memory settings is slower still. 10^4 is the zxcvbn figure.
    guessesPerSecond: { min: 1e4, max: 1e4 },
    source: "hashcat bcrypt benchmarks; OWASP Password Storage Cheat Sheet; zxcvbn",
  },
  {
    id: "offlineFastHash",
    label: "Offline, fast hash",
    description: "Stolen database hashed with unsalted MD5, SHA-1 or NTLM, attacked with a GPU cluster.",
    // 10^11-10^12 guesses per second. One current high-end GPU does on the order of
    // 10^11 MD5 hashes/s in hashcat benchmarks; a rack of ~10 GPUs reaches ~10^12.
    guessesPerSecond: { min: 1e11, max: 1e12 },
    source: "hashcat MD5/SHA-1 benchmarks on current GPUs, x1-10 GPU cluster",
  },
] as const;

/**
 * Grover's algorithm on a hypothetical fault-tolerant quantum computer.
 *
 * NOTHING HERE DESCRIBES A REAL MACHINE. No quantum computer today can run
 * Grover against a real hash function. The rates are deliberately generous
 * placeholders so that the "post-quantum" figure errs on the side of caution.
 *
 * Why the rates are so much lower than a GPU's:
 *  - Each Grover iteration must evaluate the whole hash function reversibly
 *    inside a quantum circuit (millions of logical gates for SHA-256, far more
 *    for bcrypt/Argon2), and with error correction each logical gate costs many
 *    physical operations.
 *  - The ~sqrt(N) iterations must run one after another; they cannot be split up
 *    the way classical guessing can.
 */
export const QUANTUM = {
  /** Expected Grover iterations to find one marked item among N ≈ (π/4)·√N. */
  groverConstant: Math.PI / 4,
  /**
   * Hypothetical Grover oracle evaluations (iterations) per second, for one
   * machine. A low and a high guess; the UI shows the resulting time as a range.
   * 1e3 to 1e6 per second is an optimistic assumption for an error-corrected machine
   * running a fast hash such as SHA-1. A slow hash would be orders of magnitude lower still.
   */
  oracleCallsPerSecond: { min: 1e3, max: 1e6 },
  /**
   * Number of quantum machines working in parallel. Splitting the search space
   * over M machines only shortens the time by a factor of √M (Zalka 1999), not M.
   */
  parallelMachines: 1,
  source:
    "Grover 1996; Zalka 1999 (optimal parallel Grover = √M speed-up); NIST IR 8105 and NIST PQC FAQ",
} as const;

/**
 * Rating thresholds, in bits of effective (classical) entropy = log2(guesses).
 * The quantum column relies on Grover roughly halving the bits.
 */
export const RATING_THRESHOLDS = {
  /** Below this a password is weak even against a classical attacker. */
  classicalOk: 64,
  /** Classically strong; post-quantum it still leaves 50+ bits. */
  strong: 100,
  /** At least 64 bits remain after Grover halves the bits: "quantum-resistant". */
  quantumResistant: 128,
} as const;

/** Default target for the generators (bits). */
export const DEFAULT_TARGET_BITS = 128;
