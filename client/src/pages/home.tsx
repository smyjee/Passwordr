import { useCallback, useRef, useState } from "react";
import { Eye, EyeOff, Lightbulb, Loader2, Lock, Search, Shield, ShieldAlert, ShieldCheck, Sparkles } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { checkPwned, HIBP_AVAILABLE } from "@/lib/hibp";
import { ThemeToggle } from "@/components/theme-toggle";
import { StrengthResult } from "@/components/strength-result";
import { GeneratorPanel } from "@/components/generator-panel";
import { analyze, loadEstimator } from "@/strength/estimate";
import type { StrengthResult as Result } from "@/strength/types";

function Header() {
  return (
    <header className="border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container mx-auto px-4 py-6 md:py-8">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary">
              <Lock className="h-5 w-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-bold tracking-tight" data-testid="text-app-title">
                Passwordr
              </h1>
              <p className="text-xs md:text-sm text-muted-foreground">
                Password strength, classical and post-quantum
              </p>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

function PasswordChecker({ password, onPasswordChange }: { password: string; onPasswordChange: (p: string) => void }) {
  const [showPassword, setShowPassword] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hibpEnabled, setHibpEnabled] = useState(false); // off by default, opt-in only
  const [pwned, setPwned] = useState<{ count: number } | { error: string } | null>(null);
  const requestId = useRef(0);

  const hasPassword = password.length > 0;

  const evaluate = useCallback(async () => {
    if (!password) return;
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const r = await analyze(password);
      if (id === requestId.current) setResult(r);
      if (hibpEnabled) {
        try {
          const p = await checkPwned(password);
          if (id === requestId.current) setPwned(p);
        } catch {
          if (id === requestId.current) setPwned({ error: "The breach check failed (network or service error)." });
        }
      }
    } catch {
      if (id === requestId.current) setError("Could not load the strength estimator. Check your connection and try again.");
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [password, hibpEnabled]);

  const handleChange = (value: string) => {
    onPasswordChange(value);
    requestId.current++; // drop any result for the previous text
    setResult(null);
    setPwned(null);
    setLoading(false);
  };

  return (
    <Card className="p-6 md:p-8 shadow-lg space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <h2 className="text-xl md:text-2xl font-semibold">Check your password</h2>
        <Badge variant="secondary" className="gap-1.5 text-xs" title="Nothing you type is sent over the network">
          <Shield className="h-3 w-3" />
          Stays in your browser
        </Badge>
      </div>

      {/* Not a <form>: there is nothing to submit, and no form means no accidental GET with the password in the URL. */}
      <div className="space-y-2">
        <Label htmlFor="password-input" className="text-sm font-medium">
          Password
        </Label>
        <div className="relative">
          <Input
            id="password-input"
            name="password-strength-check"
            type={showPassword ? "text" : "password"}
            placeholder="Type a password to check…"
            value={password}
            onChange={(e) => handleChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && hasPassword && !loading) void evaluate();
            }}
            onFocus={() => void loadEstimator().catch(() => {})}
            className="h-11 pr-10 font-mono"
            data-testid="input-password"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            data-1p-ignore=""
            data-lpignore="true"
            data-bwignore=""
            data-form-type="other"
          />
          {/* Wrapper carries the positioning: the themed Button's hover-elevate sets position: relative. */}
          <div className="absolute inset-y-0 right-0 flex items-center">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-11 w-10"
              onClick={() => setShowPassword(!showPassword)}
              data-testid="button-toggle-password-visibility"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      </div>

      {HIBP_AVAILABLE && (
        <div className="flex items-start gap-3 rounded-lg border p-3" data-testid="panel-hibp">
          <Switch
            id="hibp"
            checked={hibpEnabled}
            onCheckedChange={(v) => {
              setHibpEnabled(v);
              setPwned(null);
            }}
            data-testid="switch-hibp"
          />
          <Label htmlFor="hibp" className="text-sm font-normal leading-snug">
            <span className="font-medium">Also check known breaches (optional, off by default)</span>
            <span className="block text-xs text-muted-foreground mt-0.5">
              Uses Have I Been Pwned&rsquo;s k-anonymity API: only the first 5 characters of your password&rsquo;s
              SHA-1 hash are sent to api.pwnedpasswords.com. Your password and its full hash never leave this page.
            </span>
          </Label>
        </div>
      )}

      <Button
        onClick={() => void evaluate()}
        disabled={!hasPassword || loading}
        className="w-full gap-2"
        size="lg"
        data-testid="button-check-password"
      >
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
        {loading ? "Checking…" : "Check password strength"}
      </Button>

      {error && <p className="text-sm text-destructive">{error}</p>}

      {pwned && (
        <div
          className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${
            "count" in pwned && pwned.count > 0 ? "border-strength-very-weak/40 text-strength-very-weak" : ""
          }`}
          data-testid="text-hibp-result"
        >
          {"error" in pwned ? (
            <span className="text-muted-foreground">{pwned.error}</span>
          ) : pwned.count > 0 ? (
            <>
              <ShieldAlert className="h-4 w-4 mt-0.5 shrink-0" />
              <span>
                Found in known breaches {pwned.count.toLocaleString("en-US")} times. Attackers try these first, so do not
                use this password, whatever the estimate below says.
              </span>
            </>
          ) : (
            <>
              <ShieldCheck className="h-4 w-4 mt-0.5 shrink-0 text-strength-strong" />
              <span className="text-muted-foreground">Not found in Have I Been Pwned&rsquo;s breach corpus.</span>
            </>
          )}
        </div>
      )}

      <AnimatePresence>
        {result && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
            <StrengthResult result={result} />
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
}

function InfoCard({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) {
  return (
    <Card className="p-6 space-y-4">
      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">{icon}</div>
      <h3 className="font-semibold">{title}</h3>
      <p className="text-sm text-muted-foreground leading-relaxed">{description}</p>
    </Card>
  );
}

function EducationalSection() {
  return (
    <section className="py-8 md:py-12">
      <div className="container mx-auto px-4 max-w-4xl">
        <div className="grid gap-6 md:grid-cols-3">
          <InfoCard
            icon={<Sparkles className="h-5 w-5" />}
            title="How it works"
            description="The password strength estimator models how real attackers guess: common-password lists, dictionary words, names, keyboard walks, l33t, dates and repeats. It doesn't just count character types."
          />
          <InfoCard
            icon={<Shield className="h-5 w-5" />}
            title="Privacy"
            description="All checking and generation runs in your browser. Your password is never sent anywhere, logged, stored, or put in a URL."
          />
          <InfoCard
            icon={<Lightbulb className="h-5 w-5" />}
            title="Best practice"
            description="Use a password manager with a unique random password for each site. For the few you must remember, use a random passphrase of 6–10 words."
          />
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t py-6">
      <div className="container mx-auto px-4 text-center space-y-2 text-sm text-muted-foreground">
        <p>Runs entirely in your browser. No passwords are sent, logged or stored.</p>
        <p className="text-xs">
          Strength estimates by{" "}
          <a className="underline hover:text-foreground" href="https://github.com/zxcvbn-ts/zxcvbn" target="_blank" rel="noreferrer noopener">
            zxcvbn-ts
          </a>{" "}
          (MIT). Passphrases use the{" "}
          <a
            className="underline hover:text-foreground"
            href="https://www.eff.org/deeplinks/2016/07/new-wordlists-random-passphrases"
            target="_blank"
            rel="noreferrer noopener"
          >
            EFF large wordlist
          </a>{" "}
          (
          <a className="underline hover:text-foreground" href="https://creativecommons.org/licenses/by/3.0/us/" target="_blank" rel="noreferrer noopener">
            CC BY 3.0 US
          </a>
          ).
        </p>
      </div>
    </footer>
  );
}

export default function Home() {
  const [password, setPassword] = useState("");
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <main className="flex-1 py-8 md:py-12">
        <div className="container mx-auto px-4 max-w-3xl space-y-8">
          <PasswordChecker password={password} onPasswordChange={setPassword} />
          <GeneratorPanel currentPassword={password} />
        </div>
      </main>
      <EducationalSection />
      <Footer />
    </div>
  );
}
