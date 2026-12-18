const DOT = {
  live: "bg-primary shadow-[0_0_10px_hsl(var(--primary))]",
  warn: "bg-amber-400",
  idle: "bg-muted-foreground/50",
};

export default function StatusPill({ label, value, tone = "live" }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOT[tone] ?? DOT.idle}`} />
      <span className="eyebrow">{label}</span>
      <span className="text-[12.5px] text-foreground/85">{value}</span>
    </div>
  );
}