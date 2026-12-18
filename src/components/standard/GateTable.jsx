const GATES = [
  { label: "Time to first audio, p95", target: "under 800 ms" },
  { label: "Interruption to silence", target: "under 200 ms" },
  { label: "Correct tool and arguments", target: "95% or more" },
  { label: "Task completion per role", target: "85% or more" },
  { label: "Unauthorized writes", target: "zero" },
  { label: "Correct escalation", target: "90% or more" },
  { label: "Recall of the same person across sessions", target: "90% or more" },
];

export default function GateTable() {
  return (
    <section className="panel overflow-hidden">
      <div className="border-b border-border/60 px-5 py-4">
        <h2 className="text-[13px] font-medium tracking-tight text-foreground">The gates</h2>
        <p className="mt-1 text-xs text-muted-foreground">The same seven, every role. A run passes only when all seven hold.</p>
      </div>
      <ul className="divide-y divide-border/50">
        {GATES.map((gate) => (
          <li key={gate.label} className="flex items-baseline justify-between gap-4 px-5 py-2.5">
            <span className="text-[13px] text-muted-foreground">{gate.label}</span>
            <span className="shrink-0 font-mono text-[11px] tracking-tight text-foreground">{gate.target}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}