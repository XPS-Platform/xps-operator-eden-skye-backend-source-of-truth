import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

const short = (value) => {
  const [year, month, day] = String(value ?? "").split("-").map(Number);
  if (!year || !month || !day) return "";
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
};

export default function PlanTaskRow({ task, onToggle }) {
  const done = task.status === "done";

  return (
    <li className="flex items-start gap-3 px-5 py-3">
      <button
        type="button"
        onClick={() => onToggle(task)}
        aria-label={done ? `Reopen ${task.title}` : `Mark ${task.title} done`}
        className={cn(
          "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors",
          done ? "border-primary bg-primary text-primary-foreground" : "border-border/80 hover:border-primary/60",
        )}
      >
        {done ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
      </button>
      <div className="min-w-0">
        <p
          className={cn(
            "text-[13.5px] font-medium leading-snug",
            done ? "text-muted-foreground line-through" : "text-foreground",
          )}
        >
          {task.title}
        </p>
        {task.detail ? (
          <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">{task.detail}</p>
        ) : null}
        {task.start ? (
          <p className="mt-1.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground/80">
            {short(task.start)} – {short(task.due)}
          </p>
        ) : null}
      </div>
    </li>
  );
}