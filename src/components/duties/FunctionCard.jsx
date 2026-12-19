export default function FunctionCard({ entry }) {
  return (
    <section className="panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 px-5 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[14px] font-medium tracking-tight text-foreground">{entry.name}</h2>
          <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground">
            {entry.who}
          </span>
        </div>
        <span className="rounded-full border border-border/80 px-2.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground">
          {entry.duties.length} duties
        </span>
      </div>

      <div className="grid gap-0 md:grid-cols-2">
        <div className="border-b border-border/60 px-5 py-4 md:border-b-0 md:border-r">
          <p className="eyebrow">Done by hand today</p>
          <ul className="mt-2 space-y-1.5">
            {entry.duties.map((duty) => (
              <li key={duty} className="flex gap-2 text-[12.5px] leading-relaxed text-foreground/70">
                <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-muted-foreground/60" />
                <span>{duty}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="px-5 py-4">
          <p className="eyebrow">Eden takes</p>
          <p className="mt-2 text-[12.5px] leading-relaxed text-foreground/80">{entry.absorbs}</p>
          <p className="mt-3 text-[11.5px] leading-relaxed text-foreground/55">
            <span className="font-mono text-[9.5px] uppercase tracking-[0.14em]">stays human — </span>
            {entry.keeps}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-border/60 bg-white/[0.02] px-5 py-3">
        <span className="text-[11.5px] text-primary/80">{entry.metric}</span>
        <span className="text-[11.5px] text-muted-foreground">{entry.waste}</span>
      </div>
    </section>
  );
}