const STAGES = [
  { key: "demand", label: "Demand" },
  { key: "qualify", label: "Qualify" },
  { key: "bid", label: "Bid" },
  { key: "deliver", label: "Deliver" },
  { key: "collect", label: "Collect" },
  { key: "support", label: "Support" },
  { key: "retain", label: "Retain" },
  { key: "admin", label: "Admin" },
  { key: "governance", label: "Governance" },
];

const TONE = {
  live: "text-primary",
  staffed: "text-foreground",
  paused: "text-amber-400",
  planned: "text-muted-foreground",
};

export default function NetworkBoard({ steps }) {
  if (!steps?.length) {
    return <p className="px-5 py-10 text-center text-[13px] text-muted-foreground">No steps mapped yet.</p>;
  }

  return (
    <div className="panel overflow-hidden">
      {STAGES.map((stage) => {
        const rows = steps.filter((step) => (step.stage || "admin") === stage.key);
        if (!rows.length) return null;
        const live = rows.filter((row) => row.status === "live").length;

        return (
          <div key={stage.key} className="border-b border-border/60 last:border-0">
            <div className="flex items-center justify-between bg-white/[0.02] px-5 py-2.5">
              <span className="eyebrow">{stage.label}</span>
              <span className="font-mono text-[10px] text-muted-foreground">
                {live}/{rows.length} live
              </span>
            </div>
            <ul className="divide-y divide-border/50">
              {rows.map((row) => (
                <li key={row.id} className="px-5 py-3.5">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className={`text-[13.5px] font-medium ${TONE[row.status] ?? TONE.planned}`}>
                      {row.agent_name}
                    </span>
                    <span className="text-[13px] text-foreground/70">{row.step}</span>
                    <span className="ml-auto font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground">
                      {row.autonomy || "suggest"} · {row.status || "planned"}
                    </span>
                  </div>
                  {row.detail ? (
                    <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">{row.detail}</p>
                  ) : null}
                  {row.pass_bar ? (
                    <p className="mt-1.5 text-[11.5px] leading-relaxed text-foreground/50">pass bar — {row.pass_bar}</p>
                  ) : null}
                  {(row.tools ?? []).length ? (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {row.tools.map((tool) => (
                        <span
                          key={tool}
                          className="rounded-full border border-border/70 px-2 py-0.5 font-mono text-[9.5px] text-muted-foreground"
                        >
                          {tool}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}