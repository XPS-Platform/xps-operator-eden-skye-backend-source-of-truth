import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Check, Copy, Loader2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { listShaped, shapeRequest } from "@/lib/shape-fns";
import { CHAT_MODULE } from "@/lib/transformer/module-text";

const Chip = ({ children, tone = "muted" }) => (
  <span
    className={
      tone === "warn"
        ? "rounded-full border border-destructive/40 bg-destructive/10 px-2.5 py-1 text-[11px] text-destructive"
        : "rounded-full border border-border/70 bg-secondary/40 px-2.5 py-1 text-[11px] text-muted-foreground"
    }
  >
    {children}
  </span>
);

export default function ShapeRequest() {
  const [raw, setRaw] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [recent, setRecent] = useState([]);
  const [copied, setCopied] = useState(false);
  const shape = useServerFn(shapeRequest);
  const recentFn = useServerFn(listShaped);

  useEffect(() => {
    recentFn().then(setRecent).catch(() => setRecent([]));
  }, []);

  const run = async () => {
    if (raw.trim().length < 2) return;
    setBusy(true);
    try {
      const shaped = await shape({ data: { raw } });
      setResult(shaped);
      setRecent((prev) => [{ id: shaped.work_order_id, restated: shaped.restated }, ...prev].slice(0, 6));
    } catch (error) {
      toast.error(String(error?.message ?? "Could not shape that"));
    } finally {
      setBusy(false);
    }
  };

  const copyModule = async () => {
    await navigator.clipboard.writeText(CHAT_MODULE);
    setCopied(true);
    toast.success("Module copied — paste it into any chat's system instructions");
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section className="panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 px-5 py-4">
        <div>
          <h2 className="text-[13px] font-medium tracking-tight text-foreground">Shape a request</h2>
          <p className="mt-1 text-[12px] text-muted-foreground">
            Type it however it comes out. It comes back restated, bound, and sealed into a staged work order.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={copyModule}>
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          Chat module
        </Button>
      </div>

      <div className="space-y-4 p-5">
        <textarea
          value={raw}
          onChange={(event) => setRaw(event.target.value)}
          rows={3}
          placeholder="need the 561 store to stop losing calls when im on a job"
          className="w-full resize-y rounded-md border border-input bg-transparent px-3 py-2 text-[13px] text-foreground outline-none focus:border-primary/60"
        />
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={run} disabled={busy || raw.trim().length < 2}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
            Shape it
          </Button>
          {result ? (
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
              {result.work_order_id} · {result.valid ? "sealed" : "unverified"} · {result.stages.length} stages
            </span>
          ) : null}
        </div>

        {result ? (
          <div className="space-y-3 rounded-xl border border-border/70 bg-secondary/20 p-4">
            <p className="text-[14px] leading-relaxed text-foreground">{result.restated}</p>
            <div className="flex flex-wrap gap-1.5">
              <Chip>{result.intake_kind}</Chip>
              <Chip>{result.environment}</Chip>
              <Chip>{result.preferred_mode}</Chip>
              <Chip>{Math.round(result.confidence * 100)}% confidence</Chip>
            </div>
            {[
              ["Must be true", result.requirements],
              ["Must not touch", result.exclusions],
              ["Looks like", result.outcomes],
              ["Assumed", result.assumptions],
            ].map(([label, entries]) =>
              entries?.length ? (
                <div key={label}>
                  <p className="eyebrow">{label}</p>
                  <ul className="mt-1 space-y-0.5 text-[12.5px] text-muted-foreground">
                    {entries.map((entry) => (
                      <li key={entry}>· {entry}</li>
                    ))}
                  </ul>
                </div>
              ) : null,
            )}
            {result.open_questions?.length ? (
              <div className="flex flex-wrap gap-1.5">
                {result.open_questions.map((entry) => (
                  <Chip key={entry} tone="warn">
                    {entry}
                  </Chip>
                ))}
              </div>
            ) : null}
            <details className="text-[12px] text-muted-foreground">
              <summary className="cursor-pointer select-none">The seventeen stages</summary>
              <ol className="mt-2 space-y-1">
                {result.stages.map((stage) => (
                  <li key={stage.stage_id}>
                    <span className="font-mono text-[10px] text-primary">{stage.stage_id}</span> {stage.title}
                  </li>
                ))}
              </ol>
            </details>
          </div>
        ) : null}

        {recent.length ? (
          <div className="space-y-1 border-t border-border/60 pt-3">
            <p className="eyebrow">Recently shaped</p>
            {recent.slice(0, 4).map((entry, index) => (
              <p key={entry.id ?? index} className="truncate text-[12px] text-muted-foreground">
                · {entry.restated}
              </p>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}