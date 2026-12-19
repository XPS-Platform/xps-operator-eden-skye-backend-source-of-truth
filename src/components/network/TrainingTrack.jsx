const TRACKS = [
  { key: "sales", label: "Sales" },
  { key: "marketing", label: "Marketing" },
  { key: "chief_of_staff", label: "Chief of staff" },
  { key: "call_center", label: "Call centre" },
  { key: "support", label: "Customer support" },
  { key: "bidding", label: "Commercial bidding" },
  { key: "web", label: "Website design & build" },
  { key: "rnd", label: "Research & development" },
  { key: "security", label: "Security" },
  { key: "operations", label: "Operations" },
  { key: "humanistic", label: "Humanistic" },
];

export default function TrainingTrack({ modules }) {
  if (!modules?.length) {
    return <p className="px-5 py-10 text-center text-[13px] text-muted-foreground">No modules loaded yet.</p>;
  }

  return (
    <div className="panel overflow-hidden">
      {TRACKS.map((track) => {
        const rows = modules.filter((module) => module.track === track.key);
        if (!rows.length) return null;

        return (
          <div key={track.key} className="border-b border-border/60 last:border-0">
            <div className="flex items-center justify-between bg-white/[0.02] px-5 py-2.5">
              <span className="eyebrow">{track.label}</span>
              <span className="font-mono text-[10px] text-muted-foreground">{rows.length} modules</span>
            </div>
            <ul className="divide-y divide-border/50">
              {rows.map((row) => (
                <li key={row.id} className="px-5 py-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[13px] font-medium text-foreground/90">{row.title}</p>
                    {row.scheduled_for ? (
                      <span className="rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-primary">
                        {row.scheduled_for.slice(5)} · {row.slot ?? "morning"}
                      </span>
                    ) : null}
                  </div>
                  {row.source ? (
                    <p className="mt-0.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground">
                      {row.source}
                    </p>
                  ) : null}
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-foreground/70">{row.standard}</p>
                  {row.drill ? (
                    <p className="mt-1.5 text-[11.5px] leading-relaxed text-primary/70">drill — {row.drill}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}