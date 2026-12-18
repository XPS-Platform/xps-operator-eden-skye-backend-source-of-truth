import { Pencil, Trash2 } from "lucide-react";

export default function TemplateCard({ template, onEdit, onDelete }) {
  return (
    <article className="panel group flex flex-col p-5 transition-all duration-300 hover:-translate-y-0.5 hover:border-border">
      <div className="flex items-center justify-between gap-2">
        <span className="eyebrow truncate">{template.category || "Uncategorized"}</span>
        <div className="flex items-center gap-0.5">
          {onEdit ? (
            <button
              type="button"
              onClick={() => onEdit(template)}
              aria-label={`Edit ${template.name}`}
              className="rounded-md p-1 text-muted-foreground/60 transition-colors hover:bg-white/5 hover:text-primary"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          ) : null}
          {onDelete ? (
            <button
              type="button"
              onClick={() => onDelete(template)}
              aria-label={`Delete ${template.name}`}
              className="rounded-md p-1 text-muted-foreground/60 transition-colors hover:bg-white/5 hover:text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>
      <h3 className="mt-2 text-[15px] font-medium tracking-tight text-foreground">{template.name}</h3>
      <p className="mt-1.5 line-clamp-2 text-[12.5px] leading-relaxed text-muted-foreground">{template.description}</p>
      <div className="mt-4 flex flex-wrap gap-1.5">
        {(template.tags ?? []).slice(0, 3).map((tag) => (
          <span
            key={tag}
            className="rounded-full border border-border/80 px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.12em] text-muted-foreground"
          >
            {tag}
          </span>
        ))}
      </div>
      <p className="mt-4 text-[11px] text-muted-foreground">Used {template.uses ?? 0}×</p>
    </article>
  );
}