import { AlertTriangle, Atom, Cpu, Lightbulb, ListTree } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { formatDuration, formatRange } from "@/strength/crackTime";
import type { StrengthResult as Result } from "@/strength/types";
import { classicalTone, formatBits, formatRate, quantumTone, RATING_BADGE_CLASSES } from "@/lib/strength-ui";
import { Methodology } from "./methodology";

function ScoreMeter({ score, label }: { score: Result["score"]; label: string }) {
  const tone = classicalTone(
    (["veryWeak", "weak", "fair", "strong", "veryStrong"] as const)[score],
  );
  return (
    <div
      className="flex gap-1.5"
      role="meter"
      aria-valuemin={0}
      aria-valuemax={4}
      aria-valuenow={score}
      aria-valuetext={`${score} of 4, ${label}`}
      aria-label="zxcvbn score"
    >
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className={`h-2 flex-1 rounded-full ${i <= score ? tone.bg : "bg-muted"}`} />
      ))}
    </div>
  );
}

function ClassicalCard({ result }: { result: Result }) {
  const tone = classicalTone(result.classicalRating.id);
  return (
    <Card className={`p-4 space-y-3 border min-w-0 ${tone.border}`} data-testid="card-classical">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="font-semibold text-sm flex items-center gap-2 shrink-0 py-0.5">
          <Cpu className="h-4 w-4" /> Classical
        </h3>
        <Badge variant="outline" className={`${tone.text} ${RATING_BADGE_CLASSES}`} data-testid="badge-classical-rating">
          <tone.icon className="h-3 w-3 shrink-0" aria-hidden="true" />
          {result.classicalRating.label}
        </Badge>
      </div>
      <div>
        <div className={`text-3xl font-bold tabular-nums dark:font-mono ${tone.text}`} data-testid="text-classical-bits">
          {formatBits(result.bits)}
        </div>
        <p className="text-xs text-muted-foreground">
          effective entropy, log₂(guesses) · zxcvbn score {result.score}/4 · naive upper bound{" "}
          {formatBits(result.naiveUpperBoundBits)}
        </p>
      </div>
      <table className="w-full text-xs" data-testid="table-crack-times">
        <tbody>
          {result.crackTimes.map((t) => (
            <tr key={t.scenario} className="border-t first:border-t-0" title={t.description}>
              <td className="py-1.5 pr-2">
                <div className="font-medium text-foreground">{t.label}</div>
                <div className="text-muted-foreground">
                  {t.guessesPerSecond.min === t.guessesPerSecond.max
                    ? formatRate(t.guessesPerSecond.min)
                    : `${formatRate(t.guessesPerSecond.min)}–${formatRate(t.guessesPerSecond.max)}`}
                </div>
              </td>
              <td className="py-1.5 text-right tabular-nums">{formatRange(t.seconds)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function QuantumCard({ result }: { result: Result }) {
  const q = result.quantum;
  const tone = quantumTone(result.quantumRating.id);
  return (
    <Card className={`p-4 space-y-3 border min-w-0 ${tone.border}`} data-testid="card-quantum">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="font-semibold text-sm flex items-center gap-2 shrink-0 py-0.5">
          <Atom className="h-4 w-4" /> Post-quantum
        </h3>
        <Badge variant="outline" className={`${tone.text} ${RATING_BADGE_CLASSES}`} data-testid="badge-quantum-rating">
          <tone.icon className="h-3 w-3 shrink-0" aria-hidden="true" />
          {result.quantumRating.label}
        </Badge>
      </div>
      <div>
        <div className={`text-3xl font-bold tabular-nums dark:font-mono ${tone.text}`} data-testid="text-pq-bits">
          {formatBits(q.postQuantumBits)}
        </div>
        <p className="text-xs text-muted-foreground">Effective bits per Grover's Algorithm (hypothetical)</p>
      </div>
      <div className="text-xs space-y-1">
        <div className="flex justify-between gap-2">
          <span className="font-medium text-foreground">Grover, hypothetical machine</span>
          <span className="tabular-nums text-right">{formatRange(q.seconds)}</span>
        </div>
        <p className="text-muted-foreground">
          ≈10^{Math.max(0, Math.log10(q.groverIterations)).toFixed(1)} sequential iterations at{" "}
          {formatRate(q.oracleCallsPerSecond.min)}–{formatRate(q.oracleCallsPerSecond.max)}
          {q.parallelMachines > 1 ? `, ${q.parallelMachines} machines (√M speed-up)` : ""}.
        </p>
        {q.classicalIsFaster && (
          <p className="text-muted-foreground">
            For this password a classical GPU cluster is faster than the quantum machine (
            {formatDuration(result.crackTimes.find((t) => t.scenario === "offlineFastHash")!.seconds.min)}).
          </p>
        )}
      </div>
    </Card>
  );
}

export function StrengthResult({ result }: { result: Result }) {
  const { warning, suggestions } = result.feedback;
  const patterns = result.sequence.filter((m) => m.pattern !== "bruteforce" || result.sequence.length === 1);
  return (
    <div className="space-y-5" data-testid="strength-result">
      <ScoreMeter score={result.score} label={result.classicalRating.label} />

      <div className="grid gap-4 md:grid-cols-2">
        <ClassicalCard result={result} />
        <QuantumCard result={result} />
      </div>

      {(warning || suggestions.length > 0) && (
        <div className="space-y-2 p-4 rounded-lg border bg-muted/30" data-testid="panel-feedback">
          {warning && (
            <p className="text-sm flex items-start gap-2 text-strength-weak">
              <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" /> {warning}
            </p>
          )}
          {suggestions.map((s) => (
            <p key={s} className="text-sm flex items-start gap-2 text-muted-foreground">
              <Lightbulb className="h-4 w-4 mt-0.5 shrink-0" /> {s}
            </p>
          ))}
        </div>
      )}

      {patterns.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-sm font-medium flex items-center gap-2">
            <ListTree className="h-4 w-4" /> Password strength estimator analysis
          </h4>
          <ul className="space-y-1" data-testid="list-patterns">
            {patterns.map((m) => (
              <li key={`${m.i}-${m.j}`} className="text-xs flex flex-wrap items-baseline gap-2">
                <code className="font-mono bg-muted rounded px-1.5 py-0.5 break-all">{m.token}</code>
                <span className="text-muted-foreground">{m.detail ?? m.pattern}</span>
                <span className="text-muted-foreground tabular-nums">· 10^{m.guessesLog10.toFixed(1)} guesses</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Methodology />
    </div>
  );
}
