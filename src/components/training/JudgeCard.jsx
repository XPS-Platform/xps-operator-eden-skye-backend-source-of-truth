export default function JudgeCard({ judge }) {
  return (
    <section className="panel px-5 py-4">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-[13px] font-medium text-foreground/90">{judge.name}</h3>
        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">
          {judge.hardBalls.length} balls
        </span>
      </div>
      <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">{judge.bias}</p>
      <p className="mt-2 text-[11px] leading-relaxed text-foreground/55">
        <span className="font-mono text-[9px] uppercase tracking-[0.14em]">punishes — </span>
        {judge.punishes.join(", ")}
      </p>
      <p className="mt-1 text-[11px] leading-relaxed text-primary/70">“{judge.hardBalls[0]}”</p>
    </section>
  );
}