import { RATING_THRESHOLDS } from "./config";
import type { QuantumRatingId, Rating, StrengthResult, ZxcvbnScore } from "./types";

type ClassicalRating = StrengthResult["classicalRating"];

const CLASSICAL: Record<ZxcvbnScore, ClassicalRating> = {
  0: { id: "veryWeak", label: "Very weak", description: "Too guessable: under ~10^3 guesses." },
  1: { id: "weak", label: "Weak", description: "Very guessable: under ~10^6 guesses. Fine only against heavily throttled online attacks." },
  2: { id: "fair", label: "Fair", description: "Somewhat guessable: under ~10^8 guesses. Some protection against unthrottled online attacks." },
  3: { id: "strong", label: "Strong", description: "Safely unguessable: under ~10^10 guesses. Moderate protection if a slow-hashed database leaks." },
  4: { id: "veryStrong", label: "Very strong", description: "Very unguessable: 10^10 guesses or more. Strong protection if a slow-hashed database leaks." },
};

/** Classical rating straight from zxcvbn's 0–4 score. */
export function classicalRating(score: ZxcvbnScore): ClassicalRating {
  return CLASSICAL[score];
}

/** Rating that also considers a quantum attacker, using the bit thresholds in config.ts. */
export function quantumRating(bits: number): Rating<QuantumRatingId> {
  const t = RATING_THRESHOLDS;
  if (bits < t.classicalOk) {
    return {
      id: "weak",
      label: "Weak even classically",
      description: `Under ${t.classicalOk} bits: a classical attacker is already the main threat.`,
    };
  }
  if (bits < t.strong) {
    return {
      id: "classicalOnly",
      label: "Classically OK, marginal post-quantum",
      description: `${t.classicalOk}–${t.strong} bits: Grover would leave only ${t.classicalOk / 2}–${t.strong / 2} bits.`,
    };
  }
  if (bits < t.quantumResistant) {
    return {
      id: "strong",
      label: "Strong",
      description: `${t.strong}–${t.quantumResistant} bits: strong classically, still ${t.strong / 2}+ bits after Grover.`,
    };
  }
  return {
    id: "quantumResistant",
    label: "Quantum-resistant",
    description: `${t.quantumResistant}+ bits: at least ${t.quantumResistant / 2} bits remain even after Grover.`,
  };
}
