import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import PageHeader from "@/components/console/PageHeader";
import Panel from "@/components/console/Panel";
import DayCard from "@/components/training/DayCard";
import JudgeCard from "@/components/training/JudgeCard";
import ScoreTrend from "@/components/training/ScoreTrend";
import AxisBars from "@/components/training/AxisBars";
import { base44 } from "@/api/base44Client";
import { TRAINING_PLAN, TOTAL_MODULES } from "@/lib/training-plan";
import { JUDGES } from "@/lib/judges";
import { runDayTest } from "@/lib/training-fns";
import { axisAverages, roundsOf, trendSeries, verdictCounts } from "@/lib/training-scores";

export const Route = createFileRoute("/_authed/training")({
  head: () => ({ meta: [{ title: "Training — Operator" }] }),
  component: TrainingPage,
});

function TrainingPage() {
  const [runs, setRuns] = useState([]);
  const [latest, setLatest] = useState(null);
  const [busy, setBusy] = useState(null);
  const runTest = useServerFn(runDayTest);

  const load = useCallback(async () => {
    const page = await base44.entities.EvalRun.filter(
      { role_slug: "training" },
      { sort: "-ran_at", limit: 200 },
    );
    setRuns(page?.items ?? []);
  }, []);

  useEffect(() => {
    load().catch(() => setRuns([]));
  }, [load]);

  const onRun = async (day, phase) => {
    setBusy({ day, phase });
    try {
      const result = await runTest({ data: { day, phase } });
      setLatest(result);
      await load();
      toast(`${result.phase === "retest" ? "Re-test" : "Test"} scored on day ${result.day}`);
    } catch (error) {
      toast.error(error?.message ?? "That round did not finish");
    } finally {
      setBusy(null);
    }
  };

  const rounds = roundsOf(runs);
  const series = trendSeries(rounds, TRAINING_PLAN.length);
  const baselineAxes = axisAverages(runs, "baseline");
  const retestAxes = axisAverages(runs, "retest");
  const verdicts = verdictCounts(runs);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Training · seven days"
        title="Fundamentals first, then judged."
        description="Half the day she drills alone and two picky judges score her. Half the day a person teaches her and corrects her. Every day opens with a test and closes with the same test again — the delta is the only thing that counts."
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-border/80 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            {TRAINING_PLAN.length} days
          </span>
          <span className="rounded-full border border-border/80 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            {TOTAL_MODULES} modules
          </span>
          <span className="rounded-full border border-border/80 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            {JUDGES.length} judges
          </span>
          <span className="rounded-full border border-primary/40 bg-primary/12 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-primary">
            {rounds.length} rounds
          </span>
        </div>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Panel
          title="Score by day"
          action={
            <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground">
              {verdicts.pass} pass · {verdicts.watch} watch · {verdicts.fail} fail
            </span>
          }
        >
          <ScoreTrend series={series} />
        </Panel>

        <Panel title="The five axes">
          <AxisBars baseline={baselineAxes} retest={retestAxes} />
        </Panel>
      </div>

      {latest ? (
        <Panel
          title={`Last round — day ${latest.day}, ${latest.phase}`}
          action={
            <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground">
              {latest.scores.map((score) => `${score.verdict}`).join(" · ")}
            </span>
          }
        >
          <div className="space-y-4 px-5 py-4">
            <div>
              <p className="eyebrow">Asked</p>
              <p className="mt-1 text-[12.5px] leading-relaxed text-foreground/80">{latest.task}</p>
            </div>
            <div>
              <p className="eyebrow">She said</p>
              <p className="mt-1 whitespace-pre-wrap text-[12.5px] leading-relaxed text-foreground">{latest.answer}</p>
            </div>
            <ul className="divide-y divide-border/50 border-t border-border/60">
              {latest.scores.map((score) => (
                <li key={score.judge_key} className="py-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-[12px] font-medium text-foreground/90">{score.judge_name}</p>
                    <p className="font-mono text-[10.5px] tabular-nums text-muted-foreground">
                      H{score.human} · R{score.right} · F{score.fast} · D{score.done} · S{score.safe} · M
                      {score.memory} · P{score.persona}
                    </p>
                  </div>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-foreground/70">{score.critique}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-primary/75">hard ball — {score.hard_ball}</p>
                </li>
              ))}
            </ul>
          </div>
        </Panel>
      ) : null}

      <div>
        <p className="eyebrow mb-3">The judges · picky on purpose</p>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {JUDGES.map((judge) => (
            <JudgeCard key={judge.key} judge={judge} />
          ))}
        </div>
      </div>

      {TRAINING_PLAN.map((day) => (
        <DayCard
          key={day.day}
          day={day}
          baseline={rounds.find((round) => round.day === day.day && round.phase === "baseline")}
          retest={rounds.find((round) => round.day === day.day && round.phase === "retest")}
          onRun={onRun}
          busyPhase={busy?.day === day.day ? busy.phase : null}
        />
      ))}
    </div>
  );
}