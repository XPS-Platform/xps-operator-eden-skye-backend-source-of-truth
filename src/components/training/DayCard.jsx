import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";

const LANE_STYLES = {
  free: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  cheap: "border-sky-500/40 bg-sky-500/10 text-sky-300",
  strong: "border-primary/40 bg-primary/12 text-primary",
};

function Round({ label, round, score, onRun, busy }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-t border-border/50 px-5 py-3">
      <div className="max-w-2xl">
        <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
        <p className="mt-1 text-[12.5px] leading-relaxed text-foreground/80">{round.prompt}</p>
        <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">passes when — {round.pass}</p>
      </div>
      <div className="flex items-center gap-2">
        {score !== null && score !== undefined ? (
          <span className="font-mono text-[13px] tabular-nums text-foreground/80">{score}</span>
        ) : null}
        <Button size="sm" variant="outline" disabled={busy} onClick={onRun}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
          {busy ? "Judging" : label.startsWith("Re") ? "Re-test" : "Test"}
        </Button>
      </div>
    </div>
  );
}

export default function DayCard({ day, baseline, retest, onRun, busyPhase }) {
  return (
    <section className="panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 px-5 py-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-[11px] text-muted-foreground">D{day.day}</span>
          <h2 className="text-[14px] font-medium tracking-tight text-foreground">{day.theme}</h2>
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            {day.weekday} {day.date.slice(5)}
          </span>
        </div>
        <span
          className={`rounded-full border px-2.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.14em] ${LANE_STYLES[day.lane]}`}
        >
          {day.laneLabel}
        </span>
      </div>

      <p className="border-b border-border/60 px-5 py-3 text-[12.5px] leading-relaxed text-muted-foreground">
        {day.promise}
      </p>

      <div className="grid gap-0 md:grid-cols-2">
        <div className="border-b border-border/60 px-5 py-4 md:border-b-0 md:border-r">
          <div className="flex items-center justify-between">
            <p className="eyebrow">AI half</p>
            <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground">
              {day.ai.hours}
            </span>
          </div>
          <ul className="mt-2 space-y-2.5">
            {day.ai.modules.map((module) => (
              <li key={module.key}>
                <p className="text-[12.5px] font-medium text-foreground/90">{module.title}</p>
                <p className="mt-0.5 text-[11.5px] leading-relaxed text-foreground/65">{module.standard}</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-primary/70">drill — {module.drill}</p>
              </li>
            ))}
          </ul>
        </div>

        <div className="px-5 py-4">
          <div className="flex items-center justify-between">
            <p className="eyebrow">Human half</p>
            <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground">
              {day.human.hours}
            </span>
          </div>
          <p className="mt-2 text-[12px] font-medium text-foreground/90">{day.human.coach}</p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-foreground/70">{day.human.teaches}</p>
          <p className="mt-2 text-[11.5px] leading-relaxed text-foreground/55">
            <span className="font-mono text-[9.5px] uppercase tracking-[0.14em]">corrects — </span>
            {day.human.corrects}
          </p>
        </div>
      </div>

      <Round
        label="Test"
        round={day.test}
        score={baseline?.avg ?? null}
        onRun={() => onRun(day.day, "baseline")}
        busy={busyPhase === "baseline"}
      />
      <Round
        label="Re-test"
        round={day.retest}
        score={retest?.avg ?? null}
        onRun={() => onRun(day.day, "retest")}
        busy={busyPhase === "retest"}
      />

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-border/60 bg-white/[0.02] px-5 py-3">
        <span className="text-[11.5px] text-primary/80">hard ball — {day.hardBall}</span>
        <span className="text-[11.5px] text-muted-foreground">{day.gate}</span>
      </div>
    </section>
  );
}