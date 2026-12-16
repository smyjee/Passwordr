import { ATTACKER_SCENARIOS, QUANTUM } from "./config";
import type { QuantumEstimate } from "./types";

export const SHOR_NOTE =
  "Shor's algorithm breaks public-key cryptography (RSA, elliptic curves) by factoring " +
  "or computing discrete logarithms. It does not attack password hashes or other " +
  "symmetric secrets, so it does not make a password any weaker. We give no Shor " +
  "crack time on purpose.";

export interface QuantumOptions {
  oracleCallsPerSecond?: { min: number; max: number };
  parallelMachines?: number;
}

/**
 * Grover's algorithm finds one marked item among N in about (π/4)·√N oracle
 * calls, so a secret worth `bits` classically is worth about `bits / 2` against
 * a quantum attacker. Here N is zxcvbn's guess count: the attacker runs Grover
 * over the first `guesses` candidates of their wordlist ordering.
 *
 * Splitting the work over M machines only gives a √M speed-up, because each
 * machine still needs √(N/M) sequential iterations (Zalka 1999).
 */
export function estimateQuantum(
  guesses: number,
  bits: number,
  opts: QuantumOptions = {},
): QuantumEstimate {
  const rate = opts.oracleCallsPerSecond ?? QUANTUM.oracleCallsPerSecond;
  const machines = Math.max(1, opts.parallelMachines ?? QUANTUM.parallelMachines);

  const groverIterations = QUANTUM.groverConstant * Math.sqrt(Math.max(guesses, 1));
  // M machines each search N/M items: (π/4)·√(N/M) = iterations / √M.
  const perMachineIterations = groverIterations / Math.sqrt(machines);

  const seconds = {
    min: perMachineIterations / rate.max,
    max: perMachineIterations / rate.min,
  };

  const fastHash = ATTACKER_SCENARIOS.find((s) => s.id === "offlineFastHash")!;
  const classicalFastest = guesses / fastHash.guessesPerSecond.max;

  return {
    postQuantumBits: bits / 2,
    groverIterations,
    seconds,
    oracleCallsPerSecond: { ...rate },
    parallelMachines: machines,
    classicalIsFaster: classicalFastest < seconds.min,
    shorNote: SHOR_NOTE,
  };
}
