import { useState } from "react";
import { ChevronDown, ChevronUp, Info } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ATTACKER_SCENARIOS, QUANTUM, RATING_THRESHOLDS } from "@/strength/config";
import { SHOR_NOTE } from "@/strength/quantum";
import { formatRate } from "@/lib/strength-ui";

export function Methodology() {
  const [open, setOpen] = useState(false);
  const t = RATING_THRESHOLDS;
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger asChild>
        <button
          className="w-full flex items-center justify-between gap-4 p-3 rounded-lg border hover-elevate hover:border-highlight text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          data-testid="button-methodology"
        >
          <span className="flex items-center gap-2 font-medium text-sm">
            <Info className="h-4 w-4" /> How we calculate this
          </span>
          {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="prose prose-sm dark:prose-invert max-w-none prose-a:text-primary prose-strong:text-foreground px-1 pt-4 text-muted-foreground space-y-3" data-testid="text-methodology">
          <p>
            <strong>Guesses.</strong> We use{" "}
            <a href="https://github.com/zxcvbn-ts/zxcvbn" target="_blank" rel="noopener noreferrer">zxcvbn-ts</a>, a
            version of Dropbox&rsquo;s password strength estimator (MIT-licensed), which estimates how many guesses
            a smart attacker needs. It checks common-password lists, English words, names, keyboard patterns, l33t
            substitutions, dates, repeats and sequences.{" "}
            <strong>Effective entropy = log₂(guesses).</strong> The &ldquo;naive upper bound&rdquo; (character set ^ length)
            is what the password would be worth if every character were random. It is shown only for comparison.
          </p>
          <p>
            <strong>Classical attackers.</strong> Time = guesses ÷ rate, for{" "}
            {ATTACKER_SCENARIOS.map((s, i) => (
              <span key={s.id}>
                {i > 0 && (i === ATTACKER_SCENARIOS.length - 1 ? " and " : ", ")}
                {s.label.toLowerCase()} (
                {s.guessesPerSecond.min === s.guessesPerSecond.max
                  ? formatRate(s.guessesPerSecond.min)
                  : `${formatRate(s.guessesPerSecond.min)}–${formatRate(s.guessesPerSecond.max)}`}
                )
              </span>
            ))}
            . These are order-of-magnitude assumptions; real hardware and hash settings vary widely.
          </p>
          <p>
            <strong>Quantum attackers (Grover).</strong> Grover&rsquo;s algorithm searches N candidates in about
            (π/4)·√N steps, so a password worth <em>b</em> bits classically is worth about <em>b</em>/2 bits against it.
            We show a time <em>range</em> for a <strong>hypothetical</strong> machine doing{" "}
            {formatRate(QUANTUM.oracleCallsPerSecond.min)}–{formatRate(QUANTUM.oracleCallsPerSecond.max)} Grover
            iterations. No such machine exists. Each iteration has to run the whole hash function inside an
            error-corrected quantum circuit, so it is far slower than a GPU guess. The iterations also have to run in
            sequence: spreading the search over M machines only speeds it up by √M, not M. For weak passwords, ordinary
            GPUs are simply faster.
          </p>
          <p>
            <strong>Shor&rsquo;s algorithm.</strong> {SHOR_NOTE}
          </p>
          <p>
            <strong>Ratings.</strong> Under {t.classicalOk} bits: weak even classically. {t.classicalOk}–{t.strong}:
            classically OK, marginal post-quantum. {t.strong}–{t.quantumResistant}: strong.{" "}
            {t.quantumResistant}+ bits: quantum-resistant (at least {t.quantumResistant / 2} bits remain after Grover).
          </p>
          <p>
            <strong>Generated passwords</strong> are rated by the exact entropy of the generating process, because we
            know it. zxcvbn cannot tell that a string is random, and it under-rates random characters. Its estimate is
            shown next to ours.
          </p>
          <p>
            <strong>Limits.</strong> These are estimates, not guarantees. A password that has leaked in a breach, been
            reused, or been phished is weak no matter what it scores here.
          </p>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
