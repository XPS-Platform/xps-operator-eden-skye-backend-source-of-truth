const LANE_STYLES = {
  free: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  cheap: "border-sky-500/40 bg-sky-500/10 text-sky-300",
  strong: "border-primary/40 bg-primary/12 text-primary",
};

export default function DayCard({ day, seeded }) {
  return (
    <section className="panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 px-5 py-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-[11px] text-muted-foreground">D{day.day}</span>
          <h2 className="text-[14px] font-medium tracking-tight text-foreground">{day.theme}</h2>
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            {day.weekday} {day.date.slice(5)}
          </span>
        </div>
        <span
          className={`rounded-full border px-2.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.14em] ${LANE_STYLES[day.lane]}`}
        >
          {day.laneLabel}
        </span>
      </div>

      <p className="border-b border-border/60 px-5 py-3 text-[12.5px] leading-relaxed text-muted-foreground">
        {day.promise}
      </p>

      <ul className="divide-y divide-border/50">
        {day.modules.map((module) => {
          const saved = (seeded ?? []).some((row) => row.slot === module.slot);
          return (
            <li key={module.slot} className="px-5 py-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground">
                  {module.slot}
                </span>
                <p className="text-[13px] font-medium text-foreground/90">{module.title}</p>
                {saved ? (
                  <span className="rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-primary">
                    loaded
                  </span>
                ) : null}
              </div>
              <p className="mt-0.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground">
                {module.source}
              </p>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-foreground/70">{module.standard}</p>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-primary/70">drill — {module.drill}</p>
            </li>
          );
        })}
      </ul>

      <p className="border-t border-border/60 bg-white/[0.02] px-5 py-3 text-[11.5px] leading-relaxed text-muted-foreground">
        <span className="font-mono text-[9.5px] uppercase tracking-[0.14em]">gate — </span>
        {day.gate}
      </p>
    </section>
  );
}