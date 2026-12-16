import { ATTACKER_SCENARIOS, type AttackerScenario } from "./config";
import type { CrackTimeEstimate } from "./types";

/**
 * Time for each attacker scenario to make `guesses` guesses. zxcvbn's
 * `guesses` already estimates the attacker's position in a smart guessing
 * order, so time = guesses / rate (the same convention zxcvbn uses).
 */
export function estimateCrackTimes(
  guesses: number,
  scenarios: readonly AttackerScenario[] = ATTACKER_SCENARIOS,
): CrackTimeEstimate[] {
  return scenarios.map((s) => ({
    scenario: s.id,
    label: s.label,
    description: s.description,
    guessesPerSecond: { ...s.guessesPerSecond },
    seconds: {
      min: guesses / s.guessesPerSecond.max,
      max: guesses / s.guessesPerSecond.min,
    },
  }));
}

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const YEAR = 365.25 * DAY;
const AGE_OF_UNIVERSE_YEARS = 1.38e10;

function plural(n: number, unit: string): string {
  const r = Math.round(n);
  return `${r} ${unit}${r === 1 ? "" : "s"}`;
}

/** Human-readable duration. Very large values are shown in powers of ten. */
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds)) return "effectively forever";
  if (seconds < 1) return "less than a second";
  if (seconds < MINUTE) return plural(seconds, "second");
  if (seconds < HOUR) return plural(seconds / MINUTE, "minute");
  if (seconds < DAY) return plural(seconds / HOUR, "hour");
  if (seconds < YEAR) return plural(seconds / DAY, "day");
  const years = seconds / YEAR;
  if (years < 1000) return plural(years, "year");
  if (years < 1e6) return `${Math.round(years / 1000)} thousand years`;
  if (years < 1e9) return `${Math.round(years / 1e6)} million years`;
  if (years < AGE_OF_UNIVERSE_YEARS) return `${(years / 1e9).toFixed(1)} billion years`;
  return `~10^${Math.floor(Math.log10(years))} years (longer than the age of the universe)`;
}

/** "a – b", or just "a" when both ends format the same. */
export function formatRange(r: { min: number; max: number }): string {
  const a = formatDuration(r.min);
  const b = formatDuration(r.max);
  return a === b ? a : `${a} – ${b}`;
}
