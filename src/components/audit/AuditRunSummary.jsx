const formatWhen = (value) => {
  if (!value) return "";
  return new Date(value).toLocaleString("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
};

export default function AuditRunSummary({ briefings }) {
  if (!briefings.length) {
    return (
      <p className="px-5 py-6 text-[12.5px] leading-relaxed text-muted-foreground">
        No audit has run yet. Run it now, or wait for the 6am sync.
      </p>
    );
  }

  const latest = briefings[0];
  const gaps = latest.highlights ?? [];
  const owed = latest.open_items ?? [];

  return (
    <div className="space-y-4 px-5 py-4">
      <div>
        <p className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-muted-foreground">
          {formatWhen(latest.briefing_date)} Eastern
        </p>
        <p className="mt-1.5 text-[13px] leading-relaxed text-foreground/90">{latest.summary}</p>
      </div>

      {gaps.length ? (
        <div>
          <p className="eyebrow">Gaps it flagged</p>
          <ul className="mt-1.5 space-y-1">
            {gaps.map((gap) => (
              <li key={gap} className="text-[11.5px] leading-relaxed text-foreground/85">
                {gap}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-[11.5px] text-muted-foreground">No gaps flagged in this run.</p>
      )}

      {owed.length ? (
        <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground">
          {owed.length} item{owed.length === 1 ? "" : "s"} carried into her objectives
        </p>
      ) : null}

      {briefings.length > 1 ? (
        <div className="border-t border-border/60 pt-3">
          <p className="eyebrow">Earlier runs</p>
          <ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
            {briefings.slice(1).map((entry) => (
              <li key={entry.id} className="font-mono text-[10px] text-muted-foreground">
                {formatWhen(entry.briefing_date)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}