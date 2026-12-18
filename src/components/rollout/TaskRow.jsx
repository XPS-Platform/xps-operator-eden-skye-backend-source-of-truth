import { Check, Circle, Loader, Ban } from "lucide-react";
import { cn } from "@/lib/utils";

const STATE = {
  done: { icon: Check, tone: "text-primary", ring: "border-primary/50 bg-primary/10" },
  in_progress: { icon: Loader, tone: "text-chart-4", ring: "border-chart-4/50 bg-chart-4/10" },
  blocked: { icon: Ban, tone: "text-destructive", ring: "border-destructive/50 bg-destructive/10" },
  todo: { icon: Circle, tone: "text-muted-foreground", ring: "border-border" },
};

export default function TaskRow({ task, onToggle }) {
  const state = STATE[task.status] ?? STATE.todo;
  const Icon = state.icon;

  return (
    <div className="flex items-start gap-3 border-b border-border/50 px-5 py-3 last:border-b-0">
      <button
        type="button"
        onClick={() => onToggle(task)}
        aria-label={task.status === "done" ? `Reopen ${task.title}` : `Mark ${task.title} done`}
        className={cn(
          "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors hover:border-primary/70",
          state.ring,
        )}
      >
        <Icon className={cn("h-3 w-3", state.tone)} strokeWidth={2.4} />
      </button>

      <div className="min-w-0 flex-1">
        <p
          className={cn(
            "text-[13px] font-medium leading-snug",
            task.status === "done" ? "text-muted-foreground line-through" : "text-foreground",
          )}
        >
          {task.title}
        </p>
        {task.detail ? (
          <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">{task.detail}</p>
        ) : null}
        {task.unblocks ? (
          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground/80">
            Unblocks: {task.unblocks}
          </p>
        ) : null}
      </div>

      <span className="shrink-0 font-mono text-[9.5px] uppercase tracking-[0.16em] text-muted-foreground">
        {task.who}
      </span>
    </div>
  );
}