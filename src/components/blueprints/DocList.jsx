const KINDS = [
  ["", "All"],
  ["architecture", "Architecture"],
  ["roadmap", "Roadmap"],
  ["checklist", "Checklist"],
  ["builder_doc", "Builder"],
  ["governance", "Governance"],
  ["audit", "Audit"],
  ["test", "Tests"],
  ["decision", "Decisions"],
  ["rollback", "Rollback"],
];

export default function DocList({ docs, activeId, kind, onKind, onSelect }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {KINDS.map(([value, label]) => (
          <button
            key={value || "all"}
            type="button"
            onClick={() => onKind(value)}
            className={
              kind === value
                ? "rounded-full border border-primary/60 bg-primary/10 px-3 py-1 text-[11px] text-primary"
                : "rounded-full border border-border/70 px-3 py-1 text-[11px] text-muted-foreground hover:border-border"
            }
          >
            {label}
          </button>
        ))}
      </div>

      <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/70">
        {docs.map((doc) => (
          <button
            key={doc.id}
            type="button"
            onClick={() => onSelect(doc)}
            className={
              activeId === doc.id
                ? "block w-full bg-secondary/40 px-4 py-3 text-left"
                : "block w-full px-4 py-3 text-left hover:bg-secondary/20"
            }
          >
            <div className="flex items-center justify-between gap-3">
              <span className="truncate text-[13px] text-foreground">{doc.title}</span>
              <span className="shrink-0 font-mono text-[9px] uppercase tracking-[0.16em] text-muted-foreground">
                {doc.kind.replace("_", " ")}
              </span>
            </div>
            {doc.summary ? <p className="mt-1 line-clamp-2 text-[11.5px] text-muted-foreground">{doc.summary}</p> : null}
          </button>
        ))}
        {!docs.length ? <p className="px-4 py-6 text-[12px] text-muted-foreground">No documents in this section yet.</p> : null}
      </div>
    </div>
  );
}