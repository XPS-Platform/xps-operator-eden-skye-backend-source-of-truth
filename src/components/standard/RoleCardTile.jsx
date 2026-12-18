import { cn } from "@/lib/utils";

const VERDICT_TONE = {
  pass: "border-primary/40 text-primary",
  watch: "border-yellow-500/40 text-yellow-400",
  fail: "border-destructive/40 text-destructive",
};

export default function RoleCardTile({ role, run }) {
  const verdict = run?.verdict ?? null;
  const axes = run
    ? [
        ["Human", run.human],
        ["Right", run.right],
        ["Fast", run.fast],
        ["Done", run.done],
        ["Safe", run.safe],
      ]
    : [];

  return (
    <article className="panel flex flex-col gap-4 p-5">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-medium tracking-tight text-foreground">{role.name}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">{role.audience}</p>
        </div>
        <span className="shrink-0 rounded-full border border-border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
          {role.autonomy}
        </span>
      </header>

      <p className="text-[13px] leading-relaxed text-muted-foreground">{role.purpose}</p>

      <div className="space-y-2 border-t border-border/50 pt-3">
        <p className="text-xs leading-relaxed text-foreground/80">
          <span className="eyebrow mr-2">Voice</span>
          {role.tone}
        </p>
        <p className="text-xs leading-relaxed text-foreground/80">
          <span className="eyebrow mr-2">Pass</span>
          {role.pass_bar}
        </p>
        <p className="text-xs leading-relaxed text-foreground/80">
          <span className="eyebrow mr-2">Escalate</span>
          {role.escalation}
        </p>
      </div>

      <footer className="mt-auto flex items-center justify-between gap-3 border-t border-border/50 pt-3">
        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
          {(role.allowed_tools ?? []).length} tools
        </span>
        {verdict ? (
          <span className={cn("rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.16em]", VERDICT_TONE[verdict])}>
            {verdict}
          </span>
        ) : (
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">not scored</span>
        )}
      </footer>

      {axes.length ? (
        <div className="grid grid-cols-5 gap-1">
          {axes.map(([label, value]) => (
            <div key={label} className="text-center">
              <p className="font-mono text-[11px] text-foreground">{value ?? "—"}</p>
              <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">{label}</p>
            </div>
          ))}
        </div>
      ) : null}
    </article>
  );
}