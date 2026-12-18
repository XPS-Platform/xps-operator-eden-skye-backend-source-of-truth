import { BENCHMARK_PHASES } from "@/lib/benchmark-plan";

export default function BenchmarkTable() {
  return (
    <div className="space-y-3">
      {BENCHMARK_PHASES.map((entry) => (
        <section key={entry.phase} className="panel overflow-hidden">
          <header className="border-b border-border/60 px-5 py-3">
            <h2 className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-foreground/85">{entry.phase}</h2>
            <p className="mt-1 text-[11.5px] text-muted-foreground">{entry.goal}</p>
          </header>
          <div className="divide-y divide-border/50">
            {entry.gates.map((gate) => (
              <div key={gate.name} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-5 py-2.5">
                <p className="w-full text-[12.5px] font-medium text-foreground sm:w-[38%]">{gate.name}</p>
                <p className="font-mono text-[10.5px] text-primary">{gate.bar}</p>
                <p className="text-[11px] text-muted-foreground">{gate.measures}</p>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}