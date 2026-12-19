import { AXES } from "@/lib/judges";

export default function AxisBars({ baseline, retest }) {
  return (
    <ul className="divide-y divide-border/50">
      {AXES.map((axis) => {
        const before = baseline.find((row) => row.key === axis.key)?.value;
        const after = retest.find((row) => row.key === axis.key)?.value;
        return (
          <li key={axis.key} className="px-5 py-3">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-[12px] font-medium text-foreground/85">{axis.label}</p>
              <p className="font-mono text-[10.5px] tabular-nums text-muted-foreground">
                {before ?? "–"} → {after ?? "–"}
              </p>
            </div>
            <p className="text-[10.5px] text-muted-foreground/70">{axis.hint}</p>
            <div className="mt-1.5 space-y-1">
              <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  className="h-full rounded-full bg-muted-foreground/50"
                  style={{ width: `${before ?? 0}%` }}
                />
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
                <div className="h-full rounded-full bg-primary" style={{ width: `${after ?? 0}%` }} />
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}