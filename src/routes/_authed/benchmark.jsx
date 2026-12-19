import { createFileRoute } from "@tanstack/react-router";
import PageHeader from "@/components/console/PageHeader";
import Panel from "@/components/console/Panel";
import SourceCard from "@/components/benchmark/SourceCard";
import GapRow from "@/components/benchmark/GapRow";
import { CORRECTIONS, CROSSCHECK, SOURCES } from "@/lib/humanistic-benchmarks";

export const Route = createFileRoute("/_authed/benchmark")({
  head: () => ({ meta: [{ title: "Benchmark — Operator" }] }),
  component: BenchmarkPage,
});

const count = (verdict) => CROSSCHECK.filter((row) => row.verdict === verdict).length;

function BenchmarkPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Cross-check · published standards"
        title="Measured against the labs that publish."
        description="Six published standards from OpenAI, Anthropic, EQ-Bench, CharacterBench, the LLM-as-judge literature and the voice industry. Every axis we score is matched to the standard it is actually measured by, and every gap is named."
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-emerald-300">
            {count("aligned")} meet the bar
          </span>
          <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-amber-300">
            {count("partial")} partial
          </span>
          <span className="rounded-full border border-red-500/40 bg-red-500/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-red-300">
            {count("missing")} not measured
          </span>
        </div>
      </PageHeader>

      <div>
        <p className="eyebrow mb-3">The standards · with sources</p>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {SOURCES.map((source) => (
            <SourceCard key={source.key} source={source} />
          ))}
        </div>
      </div>

      <Panel
        title="Axis by axis"
        action={
          <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground">
            {CROSSCHECK.length} checked
          </span>
        }
      >
        <ul className="divide-y divide-border/50">
          {CROSSCHECK.map((row) => (
            <GapRow key={row.axis} row={row} />
          ))}
        </ul>
      </Panel>

      <Panel
        title="What the cross-check changed"
        action={
          <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground">
            {CORRECTIONS.filter((row) => row.status === "applied").length} applied ·{" "}
            {CORRECTIONS.filter((row) => row.status === "protocol").length} needs you
          </span>
        }
      >
        <ul className="divide-y divide-border/50">
          {CORRECTIONS.map((row) => (
            <li key={row.title} className="px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[13px] font-medium text-foreground/90">{row.title}</p>
                <span
                  className={`rounded-full border px-2.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] ${
                    row.status === "applied"
                      ? "border-primary/40 bg-primary/12 text-primary"
                      : "border-border/80 text-muted-foreground"
                  }`}
                >
                  {row.status === "applied" ? "applied" : "needs you"}
                </span>
              </div>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-foreground/60">
                <span className="font-mono text-[9.5px] uppercase tracking-[0.14em]">because — </span>
                {row.because}
              </p>
              <p className="mt-1 text-[12px] leading-relaxed text-foreground/80">{row.fix}</p>
            </li>
          ))}
        </ul>
      </Panel>

      <p className="max-w-3xl text-[11.5px] leading-relaxed text-muted-foreground">
        Two of the six sources are weaker than the rest. The latency figures are vendor-reported, not
        peer reviewed, and CharacterBench is a single paper whose own correlation with human judgement is
        73%, which means roughly a quarter of its verdicts disagree with a person. The Model Spec, the
        constitution, EQ-Bench and MT-Bench are the four worth trusting without qualification.
      </p>
    </div>
  );
}