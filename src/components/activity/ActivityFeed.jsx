const STATUS = {
  success: "bg-primary shadow-[0_0_8px_hsl(var(--primary)/0.7)]",
  running: "bg-sky-400 animate-pulse",
  blocked: "bg-amber-400",
  failed: "bg-destructive",
};

export default function ActivityFeed({ items }) {
  if (!items?.length) {
    return <p className="px-5 py-10 text-center text-[13px] text-muted-foreground">No actions recorded yet.</p>;
  }

  return (
    <ul className="divide-y divide-border/60">
      {items.map((item) => (
        <li key={item.id} className="flex items-start gap-3 px-5 py-3.5">
          <span className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${STATUS[item.status] ?? "bg-muted-foreground"}`} />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] leading-snug text-foreground/90">{item.summary}</p>
            <p className="mt-1.5 flex items-center gap-2 font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground">
              <span className="truncate">{item.tool}</span>
              <span className="opacity-40">·</span>
              <span>{item.source}</span>
            </p>
          </div>
          <span className="shrink-0 pt-0.5 text-[11px] text-muted-foreground">{item.time}</span>
        </li>
      ))}
    </ul>
  );
}