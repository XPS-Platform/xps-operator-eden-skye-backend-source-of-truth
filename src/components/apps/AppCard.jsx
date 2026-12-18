import { Pencil, Terminal, Trash2 } from "lucide-react";

const TONE = {
  live: "border-primary/35 bg-primary/12 text-primary",
  building: "border-amber-400/35 bg-amber-400/10 text-amber-300",
  paused: "border-border bg-muted text-muted-foreground",
  archived: "border-destructive/30 bg-destructive/10 text-destructive",
};

export default function AppCard({ app, onEdit, onDelete }) {
  return (
    <article className="panel group flex flex-col p-5 transition-all duration-300 hover:-translate-y-0.5 hover:border-border">
      <div className="flex items-center justify-between gap-2">
        <span
          className={`rounded-full border px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.14em] ${
            TONE[app.status] ?? TONE.paused
          }`}
        >
          {app.status ?? "draft"}
        </span>
        <div className="flex items-center gap-0.5">
          {onEdit ? (
            <button
              type="button"
              onClick={() => onEdit(app)}
              aria-label={`Edit ${app.name}`}
              className="rounded-md p-1 text-muted-foreground/60 transition-colors hover:bg-white/5 hover:text-primary"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          ) : null}
          {onDelete ? (
            <button
              type="button"
              onClick={() => onDelete(app)}
              aria-label={`Delete ${app.name}`}
              className="rounded-md p-1 text-muted-foreground/60 transition-colors hover:bg-white/5 hover:text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>
      <h3 className="mt-2 text-[15px] font-medium tracking-tight text-foreground">{app.name}</h3>
      <p className="mt-1.5 line-clamp-2 text-[12.5px] leading-relaxed text-muted-foreground">{app.description}</p>
      <p className="mt-4 flex items-center gap-1.5 truncate font-mono text-[10px] text-muted-foreground/80">
        <Terminal className="h-3 w-3 shrink-0" strokeWidth={1.8} />
        {app.url || app.mcp_path || "/api/mcp"}
      </p>
    </article>
  );
}