import { useState } from "react";
import { Dices, Key, Loader2, RefreshCw, Wand2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  buildCharset,
  generatePassphrase,
  generateRandomPassword,
  requiredLength,
  requiredWords,
  strengthenPassword,
  STRENGTHEN_DISCLAIMER,
  type GeneratedSecret,
  type PassphraseOptions,
  type Separator,
} from "@/generator";
import { analyze } from "@/strength/estimate";
import { quantumRating } from "@/strength/rating";
import { DEFAULT_TARGET_BITS } from "@/strength/config";
import type { StrengthResult } from "@/strength/types";
import { classicalTone, formatBits, quantumTone, RATING_BADGE_CLASSES } from "@/lib/strength-ui";
import { CopyButton } from "./copy-button";

type Mode = "random" | "passphrase" | "strengthen";

interface Suggestion extends GeneratedSecret {
  analysis: StrengthResult;
}

const COUNT = 3;

async function withAnalysis(secrets: GeneratedSecret[]): Promise<Suggestion[]> {
  return Promise.all(secrets.map(async (s) => ({ ...s, analysis: await analyze(s.value) })));
}

function SuggestionCard({ s, index }: { s: Suggestion; index: number }) {
  const ct = classicalTone(s.analysis.classicalRating.id);
  const qr = quantumRating(s.bits);
  const qt = quantumTone(qr.id);
  return (
    <div className="rounded-md border p-3 bg-muted/30 space-y-2" data-testid={`suggestion-${index}`}>
      <div className="flex items-start justify-between gap-3">
        <code className="font-mono text-sm break-all pt-2" data-testid={`text-suggestion-${index}`}>
          {s.value}
        </code>
        <CopyButton value={s.value} testId={`button-copy-${index}`} />
      </div>
      <div className="flex flex-wrap gap-2 text-xs">
        <Badge variant="secondary" title={s.breakdown}>
          {formatBits(s.bits)} entropy
        </Badge>
        <Badge variant="outline" className={`${ct.text} ${RATING_BADGE_CLASSES}`}>
          <ct.icon className="h-3 w-3 shrink-0" aria-hidden="true" />
          Classical: {s.analysis.classicalRating.label}
        </Badge>
        <Badge variant="outline" className={`${qt.text} ${RATING_BADGE_CLASSES}`}>
          <qt.icon className="h-3 w-3 shrink-0" aria-hidden="true" />
          Post-quantum: {formatBits(s.bits / 2)} · {qr.label}
        </Badge>
      </div>
      <p className="text-xs text-muted-foreground">
        {s.breakdown}. zxcvbn estimate: {formatBits(s.analysis.bits)} (score {s.analysis.score}/4).
      </p>
    </div>
  );
}

function OptionSwitch({
  id,
  label,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <Switch id={id} checked={checked} onCheckedChange={onChange} data-testid={`switch-${id}`} />
      <Label htmlFor={id} className="text-sm font-normal">
        {label}
      </Label>
    </div>
  );
}

export function GeneratorPanel({ currentPassword }: { currentPassword: string }) {
  const [mode, setMode] = useState<Mode>("random");
  const [targetBits, setTargetBits] = useState(DEFAULT_TARGET_BITS);
  const [busy, setBusy] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  // random-character options
  const [symbols, setSymbols] = useState(true);
  const [excludeAmbiguous, setExcludeAmbiguous] = useState(false);
  const charsetSize = buildCharset({ symbols, excludeAmbiguous }).length;

  // passphrase options
  const [separator, setSeparator] = useState<Separator>("-");
  const [capitalize, setCapitalize] = useState<NonNullable<PassphraseOptions["capitalize"]>>("none");
  const [includeDigit, setIncludeDigit] = useState(false);
  const ppOpts: PassphraseOptions = { targetBits, separator, capitalize, includeDigit };

  async function generate(which: Mode = mode) {
    setBusy(true);
    setMessage(null);
    try {
      if (which === "random") {
        const out = Array.from({ length: COUNT }, () => generateRandomPassword({ targetBits, symbols, excludeAmbiguous }));
        setSuggestions(await withAnalysis(out));
      } else if (which === "passphrase") {
        setSuggestions(await withAnalysis(Array.from({ length: COUNT }, () => generatePassphrase(ppOpts))));
      } else {
        const variants = await strengthenPassword(currentPassword, { targetBits, count: COUNT });
        setSuggestions(variants);
        if (variants.length === 0) setMessage("No variant reached the target. Generate a fresh password instead.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-6 md:p-8 shadow-lg space-y-6" data-testid="card-generator">
      <h2 className="text-xl md:text-2xl font-semibold">Generate a strong password</h2>

      <div className="space-y-2">
        <div className="flex justify-between text-sm">
          <Label htmlFor="target-bits">Target entropy</Label>
          <span className="tabular-nums font-medium" data-testid="text-target-bits">
            {targetBits} bits{targetBits >= 128 ? " · quantum-resistant" : ""}
          </span>
        </div>
        <Slider
          id="target-bits"
          min={40}
          max={256}
          step={4}
          value={[targetBits]}
          onValueChange={([v]) => setTargetBits(v)}
          data-testid="slider-target-bits"
        />
      </div>

      <Tabs
        value={mode}
        onValueChange={(v) => {
          setMode(v as Mode);
          setSuggestions([]);
          setMessage(null);
        }}
      >
        <TabsList className="grid grid-cols-3 w-full">
          <TabsTrigger value="random" data-testid="tab-random">
            <Key className="h-4 w-4 mr-1.5" /> Characters
          </TabsTrigger>
          <TabsTrigger value="passphrase" data-testid="tab-passphrase">
            <Dices className="h-4 w-4 mr-1.5" /> Passphrase
          </TabsTrigger>
          <TabsTrigger value="strengthen" data-testid="tab-strengthen">
            <Wand2 className="h-4 w-4 mr-1.5" /> Strengthen mine
          </TabsTrigger>
        </TabsList>

        <TabsContent value="random" className="space-y-3 pt-2">
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <OptionSwitch id="symbols" label="Include symbols" checked={symbols} onChange={setSymbols} />
            <OptionSwitch id="ambiguous" label="Exclude look-alikes (Il1O0…)" checked={excludeAmbiguous} onChange={setExcludeAmbiguous} />
          </div>
          <p className="text-xs text-muted-foreground">
            {charsetSize} possible characters → {requiredLength(targetBits, charsetSize)} characters needed.
          </p>
        </TabsContent>

        <TabsContent value="passphrase" className="space-y-3 pt-2">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <div className="flex items-center gap-2">
              <Label className="text-sm font-normal">Separator</Label>
              <Select value={separator} onValueChange={(v) => setSeparator(v as Separator)}>
                <SelectTrigger className="w-28 h-8" data-testid="select-separator">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="-">hyphen -</SelectItem>
                  <SelectItem value=" ">space</SelectItem>
                  <SelectItem value=".">dot .</SelectItem>
                  <SelectItem value="_">underscore _</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Label className="text-sm font-normal">Capitals</Label>
              <Select value={capitalize} onValueChange={(v) => setCapitalize(v as typeof capitalize)}>
                <SelectTrigger className="w-36 h-8" data-testid="select-capitalize">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">none</SelectItem>
                  <SelectItem value="first">Every Word (+0 bits)</SelectItem>
                  <SelectItem value="random">random (+1 bit/word)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <OptionSwitch id="digit" label="Add a random digit" checked={includeDigit} onChange={setIncludeDigit} />
          </div>
          <p className="text-xs text-muted-foreground">
            {requiredWords(targetBits, ppOpts)} words from the EFF large wordlist (7,776 words, ≈12.9 bits each).
          </p>
        </TabsContent>

        <TabsContent value="strengthen" className="space-y-3 pt-2">
          <p className="text-sm text-muted-foreground" data-testid="text-strengthen-disclaimer">
            <strong className="text-foreground">Honest advice:</strong> {STRENGTHEN_DISCLAIMER}
          </p>
          <p className="text-xs text-muted-foreground">
            We append random EFF words or characters to the password typed above. Each variant is scored with the same
            engine and shown only if it reaches the target.
          </p>
        </TabsContent>
      </Tabs>

      <Button
        onClick={() => generate()}
        disabled={busy || (mode === "strengthen" && !currentPassword)}
        className="w-full gap-2"
        size="lg"
        data-testid="button-generate"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : suggestions.length ? <RefreshCw className="h-4 w-4" /> : <Dices className="h-4 w-4" />}
        {mode === "strengthen" && !currentPassword
          ? "Type a password above first"
          : suggestions.length
            ? "Generate again"
            : "Generate"}
      </Button>

      {message && <p className="text-sm text-muted-foreground">{message}</p>}
      {suggestions.length > 0 && (
        <div className="space-y-3" data-testid="list-suggestions">
          {suggestions.map((s, i) => (
            <SuggestionCard key={s.value} s={s} index={i} />
          ))}
        </div>
      )}
    </Card>
  );
}
