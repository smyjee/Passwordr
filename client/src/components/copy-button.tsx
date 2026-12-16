import { useCallback, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

export function CopyButton({ value, testId }: { value: string; testId?: string }) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast({ title: "Copied to clipboard", description: "Paste it into your password manager." });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ title: "Copy failed", description: "Your browser blocked clipboard access.", variant: "destructive" });
    }
  }, [value, toast]);

  return (
    <Button variant="ghost" size="icon" onClick={handleCopy} aria-label="Copy to clipboard" data-testid={testId}>
      {copied ? <Check className="h-4 w-4 text-strength-strong" /> : <Copy className="h-4 w-4" />}
    </Button>
  );
}
