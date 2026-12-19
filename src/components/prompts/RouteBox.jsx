import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, Loader2, Route as RouteIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { routeTask } from "@/lib/prompt-fns";

export default function RouteBox({ onOpen }) {
  const [task, setTask] = useState("");
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const route = useServerFn(routeTask);

  const run = async () => {
    setBusy(true);
    setResult(null);
    try {
      setResult(await route({ data: { task } }));
    } catch (error) {
      setResult({ found: false, why: String(error?.message ?? "Routing failed") });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel p-5">
      <div className="flex items-center gap-2">
        <RouteIcon className="h-4 w-4 text-primary" strokeWidth={1.9} />
        <p className="eyebrow">Route a task to the narrowest brief</p>
      </div>
      <textarea
        value={task}
        onChange={(event) => setTask(event.target.value)}
        rows={3}
        placeholder="Describe the job in plain words. Example: write a win-loss review of last quarter's bids for the Florida stores."
        className="mt-3 w-full resize-none rounded-xl border border-input bg-transparent p-3 text-[13px] leading-relaxed text-foreground outline-none focus:border-primary/60"
      />
      <div className="mt-3 flex items-center gap-2">
        <Button onClick={run} disabled={busy || task.trim().length < 8}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
          {busy ? "Routing…" : "Route it"}
        </Button>
        {result && !result.found ? <p className="text-[12px] text-muted-foreground">{result.why}</p> : null}
      </div>

      {result?.found ? (
        <div className="mt-4 rounded-xl border border-primary/30 bg-primary/[0.06] p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-primary">{result.record.prompt_id}</p>
          <p className="display mt-1 text-[17px] text-foreground">{result.record.title}</p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">{result.why}</p>
          {result.missing_inputs?.length ? (
            <p className="mt-2 text-[12px] text-foreground/80">
              <span className="text-muted-foreground">You still need to supply:</span> {result.missing_inputs.join(", ")}
            </p>
          ) : null}
          {result.secondary ? (
            <p className="mt-1 text-[12px] text-muted-foreground">Then: {result.secondary.prompt_id} — {result.secondary.title}</p>
          ) : null}
          <Button variant="outline" className="mt-3" onClick={() => onOpen(result.record)}>
            Open the brief
          </Button>
        </div>
      ) : null}
    </section>
  );
}