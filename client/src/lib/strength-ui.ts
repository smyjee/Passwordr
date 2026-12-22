import { Shield, ShieldAlert, ShieldCheck, ShieldPlus, ShieldX, type LucideIcon } from "lucide-react";
import type { QuantumRatingId, StrengthResult } from "@/strength/types";

type Tone = "very-weak" | "weak" | "moderate" | "strong" | "very-strong";

/** Each tone has an icon as well as a colour, so the rating never depends on colour alone. */
const TONE_CLASSES: Record<Tone, { text: string; bg: string; border: string; icon: LucideIcon }> = {
  "very-weak": { text: "text-strength-very-weak", bg: "bg-strength-very-weak", border: "border-strength-very-weak/30", icon: ShieldX },
  weak: { text: "text-strength-weak", bg: "bg-strength-weak", border: "border-strength-weak/30", icon: ShieldAlert },
  moderate: { text: "text-strength-moderate", bg: "bg-strength-moderate", border: "border-strength-moderate/30", icon: Shield },
  strong: { text: "text-strength-strong", bg: "bg-strength-strong", border: "border-strength-strong/30", icon: ShieldCheck },
  "very-strong": { text: "text-strength-very-strong", bg: "bg-strength-very-strong", border: "border-strength-very-strong/30", icon: ShieldPlus },
};

/**
 * Rating badges hold labels up to "Classically OK, marginal post-quantum". They must wrap
 * (never overflow, never truncate) inside narrow cards.
 */
export const RATING_BADGE_CLASSES =
  "whitespace-normal min-w-0 max-w-full gap-1 text-left leading-snug [overflow-wrap:anywhere] border-current";

const CLASSICAL_TONE: Record<StrengthResult["classicalRating"]["id"], Tone> = {
  veryWeak: "very-weak",
  weak: "weak",
  fair: "moderate",
  strong: "strong",
  veryStrong: "very-strong",
};

const QUANTUM_TONE: Record<QuantumRatingId, Tone> = {
  weak: "very-weak",
  classicalOnly: "moderate",
  strong: "strong",
  quantumResistant: "very-strong",
};

export const classicalTone = (id: StrengthResult["classicalRating"]["id"]) => TONE_CLASSES[CLASSICAL_TONE[id]];
export const quantumTone = (id: QuantumRatingId) => TONE_CLASSES[QUANTUM_TONE[id]];

export function formatBits(bits: number): string {
  return `${bits.toFixed(bits < 10 ? 1 : 0)} bits`;
}

export function formatRate(perSecond: number): string {
  if (perSecond < 1) return `${+(perSecond * 3600).toPrecision(2)}/hour`;
  const exp = Math.log10(perSecond);
  if (Number.isInteger(exp) && exp >= 3) return `10^${exp}/s`;
  return `${perSecond.toLocaleString("en-US")}/s`;
}
