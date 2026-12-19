import { ArrowRight, Check, Undo2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import Panel from "@/components/console/Panel";

export default function ChangeReview({ pending, history, onApply, onDiscard, onRevert }) {
  const last = history[history.length - 1] ?? null;

  return (
    <Panel
      title="Change review"
      action={
        <Button variant="ghost" size="sm" disabled={!last} onClick={() => onRevert(history.length - 1)}>
          <Undo2 className="h-3.5 w-3.5" />
          Undo
        </Button>
      }
    >
      <div className="space-y-3 px-4 py-3.5">
        {pending ? (
          <div className="rounded-lg border border-primary/40 bg-primary/[0.055] p-3">
            <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted-foreground">{pending.meta.label}</p>
            <p className="mt-1 text-[12.5px] font-medium text-foreground">{pending.meta.target}</p>
            <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[12px] text-muted-foreground">
              <span className="rounded border border-border/60 px-1.5 py-0.5 capitalize">{pending.meta.before}</span>
              <ArrowRight className="h-3 w-3" />
              <span className="rounded border border-primary/45 bg-primary/10 px-1.5 py-0.5 capitalize text-foreground">
                {pending.meta.after}
              </span>
            </p>
            <div className="mt-3 flex items-center gap-2">
              <Button size="sm" onClick={onApply}>
                <Check className="h-3.5 w-3.5" />
                Apply
              </Button>
              <Button size="sm" variant="ghost" onClick={onDiscard}>
                <X className="h-3.5 w-3.5" />
                Discard
              </Button>
              <span className="ml-auto font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">previewing</span>
            </div>
          </div>
        ) : (
          <p className="text-[12px] text-muted-foreground">
            {last ? "No pending change. The last applied change is below." : "No pending change. Send a command or edit the canvas."}
          </p>
        )}

        {history.length ? (
          <ol className="space-y-1">
            {history
              .map((entry, index) => ({ entry, index }))
              .reverse()
              .slice(0, 5)
              .map(({ entry, index }) => (
                <li key={entry.id} className="flex items-center justify-between gap-3 rounded-md border border-border/50 px-2.5 py-1.5">
                  <span className="min-w-0 truncate text-[11.5px] text-foreground/85">
                    <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">{index + 1}</span>
                    {" · "}
                    {entry.meta.label} · {entry.meta.target}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRevert(index)}
                    className="shrink-0 font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground transition-colors hover:text-foreground"
                  >
                    revert
                  </button>
                </li>
              ))}
          </ol>
        ) : null}
      </div>
    </Panel>
  );
}