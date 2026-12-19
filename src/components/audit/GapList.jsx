const SEVERITY_DOT = {
  high: "bg-destructive",
  medium: "bg-chart-3",
  low: "bg-muted-foreground",
};

const SEVERITY_TEXT = {
  high: "text-destructive",
  medium: "text-chart-3",
  low: "text-muted-foreground",
};

export default function GapList({ items, empty }) {
  if (!items.length) {
    return <p className="px-5 py-6 text-[12.5px] leading-relaxed text-muted-foreground">{empty}</p>;
  }

  return (
    <ul className="divide-y divide-border/60">
      {items.map((item) => (
        <li key={item.id} className="px-5 py-4">
          <div className="flex items-start gap-2.5">
            <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${SEVERITY_DOT[item.severity] ?? SEVERITY_DOT.low}`} />
            <div className="min-w-0">
              <p className="text-[13px] font-medium leading-snug text-foreground">{item.title}</p>
              {item.evidence ? (
                <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">{item.evidence}</p>
              ) : null}
              {item.proposal ? (
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-foreground/85">{item.proposal}</p>
              ) : null}
              <p
                className={`mt-1.5 font-mono text-[9.5px] uppercase tracking-[0.14em] ${
                  SEVERITY_TEXT[item.severity] ?? SEVERITY_TEXT.low
                }`}
              >
                {item.severity ?? "medium"} · {item.status ?? "open"}
                {item.source ? ` · ${item.source}` : ""}
              </p>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}