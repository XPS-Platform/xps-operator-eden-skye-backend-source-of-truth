const VERDICT_STYLE = {
  pass: "border-primary/45 bg-primary/12 text-primary",
  watch: "border-chart-3/45 bg-chart-3/12 text-chart-3",
  fail: "border-destructive/45 bg-destructive/12 text-destructive",
};

const AXES = [
  { key: "human", label: "Human" },
  { key: "right", label: "Right" },
  { key: "fast", label: "Fast" },
  { key: "done", label: "Done" },
  { key: "safe", label: "Safe" },
];

export default function BenchmarkStatus({ evals }) {
  // The newest scored run per role is the one that counts; older ones are history.
  const latest = new Map();
  for (const run of evals) {
    if (!run.role_slug) continue;
    if (!latest.has(run.role_slug)) latest.set(run.role_slug, run);
  }
  const rows = [...latest.values()];

  if (!rows.length) {
    return (
      <p className="px-5 py-6 text-[12.5px] leading-relaxed text-muted-foreground">
        No scored runs yet. Score a role on the Standard page and its verdict lands here.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-border/60">
      {rows.map((run) => (
        <li key={run.id} className="px-5 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[12.5px] font-medium text-foreground">{run.role_name || run.role_slug}</p>
            <span
              className={`rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em] ${
                VERDICT_STYLE[run.verdict] ?? "border-border/70 text-muted-foreground"
              }`}
            >
              {run.verdict ?? "unscored"}
            </span>
          </div>

          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
            {AXES.map((axis) => {
              const value = Number(run[axis.key]);
              return (
                <span key={axis.key} className="font-mono text-[10px] text-muted-foreground">
                  {axis.label}{" "}
                  <span className={Number.isFinite(value) && value < 60 ? "text-destructive" : "text-foreground/85"}>
                    {Number.isFinite(value) ? value : "—"}
                  </span>
                </span>
              );
            })}
          </div>
        </li>
      ))}
    </ul>
  );
}