import { useState } from "react";
import { Check, Copy } from "lucide-react";

export default function CopyField({ value, placeholder = "Loading…" }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="flex items-center gap-2 rounded-xl border border-border/80 bg-background/60 px-3 py-2">
      <code className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-foreground/90">{value || placeholder}</code>
      <button
        type="button"
        onClick={copy}
        disabled={!value}
        aria-label="Copy to clipboard"
        className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-white/5 hover:text-primary disabled:opacity-40"
      >
        {copied ? <Check className="h-3.5 w-3.5 text-primary" /> : <Copy className="h-3.5 w-3.5" />}
      </button>
    </div>
  );
}