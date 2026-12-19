import Panel from "@/components/console/Panel";
import { SOURCES } from "@/lib/think-tank-seeds";

const STATUS = {
  wired: { label: "Wired", className: "bg-primary/15 text-primary" },
  needs_key: { label: "Needs access", className: "bg-destructive/15 text-destructive" },
  licensed: { label: "Licensed", className: "bg-chart-3/15 text-chart-3" },
  manual: { label: "Manual", className: "bg-muted text-muted-foreground" },
  restricted: { label: "Restricted", className: "border border-destructive/40 text-destructive" },
};

export default function SourceTable() {
  return (
    <Panel title={`Source register (${SOURCES.length})`}>
      <ul className="divide-y divide-border/50">
        {SOURCES.map((source) => {
          const status = STATUS[source.status];
          return (
            <li key={source.name} className="flex flex-col gap-2 px-5 py-3 md:flex-row md:items-start md:justify-between">
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-foreground">{source.name}</p>
                <p className="mt-0.5 text-[12px] text-muted-foreground">{source.use}</p>
                <p className="mt-0.5 text-[11.5px] text-muted-foreground/80">Rule: {source.rule}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">{source.kind}</span>
                <span className={`rounded-full px-2.5 py-1 text-[10.5px] ${status.className}`}>{status.label}</span>
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}