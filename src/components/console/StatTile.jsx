export default function StatTile({ label, value, hint, icon: Icon }) {
  return (
    <div className="panel group relative overflow-hidden p-5 transition-colors duration-300 hover:border-border">
      <div className="flex items-start justify-between gap-3">
        <p className="eyebrow">{label}</p>
        {Icon ? <Icon className="h-3.5 w-3.5 text-muted-foreground/70" strokeWidth={1.8} /> : null}
      </div>
      <p className="display mt-4 text-[34px] leading-none text-foreground">{value}</p>
      {hint ? <p className="mt-2 text-[12px] text-muted-foreground">{hint}</p> : null}
      <span className="absolute inset-x-5 bottom-0 h-px bg-gradient-to-r from-primary/0 via-primary/40 to-primary/0 opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
    </div>
  );
}