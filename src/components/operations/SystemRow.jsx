export default function SystemRow({ entry, floor }) {
  return (
    <li className="px-5 py-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-[13px] font-medium text-foreground/90">{entry.system}</p>
        <span className="rounded-full border border-border/80 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground">
          {entry.channel}
        </span>
        <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground">
          owned by {entry.ownedBy}
        </span>
      </div>
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-foreground/70">{entry.healthy}</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[9.5px] uppercase tracking-[0.14em]">
        <span className="text-muted-foreground">{entry.metric}</span>
        <span className="text-primary/80">floor {floor}%</span>
      </div>
      <p className="mt-1.5 text-[11.5px] leading-relaxed text-foreground/60">
        <span className="text-primary/70">auto-fix — </span>
        {entry.autoFix}
      </p>
      <p className="mt-0.5 text-[11.5px] leading-relaxed text-destructive/70">
        <span className="uppercase tracking-[0.12em]">escalate — </span>
        {entry.escalate}
      </p>
    </li>
  );
}