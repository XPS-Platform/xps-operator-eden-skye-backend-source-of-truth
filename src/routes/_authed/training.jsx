import { createFileRoute } from "@tanstack/react-router";
import PageHeader from "@/components/console/PageHeader";
import DayCard from "@/components/training/DayCard";
import { TRAINING_PLAN } from "@/lib/training-plan";
import { useTrainingModules } from "@/hooks/useWorkspace";

export const Route = createFileRoute("/_authed/training")({
  head: () => ({ meta: [{ title: "Training — Operator" }] }),
  component: TrainingPage,
});

function TrainingPage() {
  const { data: modules } = useTrainingModules();
  const rows = modules ?? [];
  const seeded = rows.filter((row) => row.scheduled_for);
  const days = TRAINING_PLAN.length;
  const gates = TRAINING_PLAN.reduce((count, day) => count + day.modules.length, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Training · seven days"
        title="Seven days to autopilot."
        description="Each day names the benchmark she is measured against, the drill that proves it landed, and the gate that closes the day. Free models carry the early days; cost climbs only as the drills get harder."
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-border/80 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            {days} days
          </span>
          <span className="rounded-full border border-border/80 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            {gates} modules
          </span>
          <span className="rounded-full border border-primary/40 bg-primary/12 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-primary">
            {seeded.length} loaded
          </span>
        </div>
      </PageHeader>

      {TRAINING_PLAN.map((day) => (
        <DayCard
          key={day.day}
          day={day}
          seeded={rows.filter((row) => row.scheduled_for === day.date)}
        />
      ))}
    </div>
  );
}