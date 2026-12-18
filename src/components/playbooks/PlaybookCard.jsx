import { Pencil, Trash2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";

export default function PlaybookCard({ playbook, onEdit, onDelete, onToggle, toggling }) {
  return (
    <article className="panel p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">{playbook.category || "Workflow"}</p>
          <h3 className="mt-1.5 text-[15px] font-medium tracking-tight text-foreground">{playbook.name}</h3>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Switch
            checked={playbook.enabled !== false}
            onCheckedChange={(next) => onToggle(playbook, next)}
            disabled={toggling}
            aria-label={`Enable ${playbook.name}`}
          />
          <button
            type="button"
            onClick={() => onEdit(playbook)}
            aria-label={`Edit ${playbook.name}`}
            className="rounded-md p-1 text-muted-foreground/60 transition-colors hover:bg-white/5 hover:text-primary"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(playbook)}
            aria-label={`Delete ${playbook.name}`}
            className="rounded-md p-1 text-muted-foreground/60 transition-colors hover:bg-white/5 hover:text-destructive"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">{playbook.trigger}</p>

      <details className="group mt-3">
        <summary className="cursor-pointer list-none font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground transition-colors hover:text-foreground">
          {playbook.steps ? `${playbook.steps.split("\n").filter(Boolean).length} steps` : "No steps"} · run {playbook.runs ?? 0}×
        </summary>
        <pre className="mt-2 whitespace-pre-wrap rounded-xl border border-border/70 bg-background/50 p-3 font-mono text-[11px] leading-relaxed text-foreground/80">
          {playbook.steps || "—"}
        </pre>
      </details>
    </article>
  );
}