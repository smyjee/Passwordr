import { ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react";

export type HibpState = { count: number } | { error: true };

/** The service name is always bold, and is rendered as real markup, never as an HTML string. */
const HIBP = () => <strong className="font-semibold">Have I Been Pwned&rsquo;s</strong>;

/** Result of the optional breach check. Covers found (singular and plural), not found, and error. */
export function HibpMessage({ pwned }: { pwned: HibpState }) {
  const found = "count" in pwned && pwned.count > 0;
  return (
    <div
      className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${
        found ? "border-strength-very-weak/40 text-strength-very-weak" : ""
      }`}
      data-testid="text-hibp-result"
      role="status"
    >
      {"error" in pwned ? (
        <>
          <ShieldQuestion className="h-4 w-4 mt-0.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="text-muted-foreground">
            <HIBP /> breach check failed (network or service error).
          </span>
        </>
      ) : found ? (
        <>
          <ShieldAlert className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            Found {pwned.count === 1 ? "once" : `${pwned.count.toLocaleString("en-US")} times`} in <HIBP /> breach
            corpus. Attackers try these first, so do not use this password, whatever the estimate below says.
          </span>
        </>
      ) : (
        <>
          <ShieldCheck className="h-4 w-4 mt-0.5 shrink-0 text-strength-strong" aria-hidden="true" />
          <span className="text-muted-foreground">
            Not found in <HIBP /> breach corpus.
          </span>
        </>
      )}
    </div>
  );
}
