import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { base44 } from "@/api/base44Client";
import PageHeader from "@/components/console/PageHeader";
import PhaseTimeline from "@/components/plan/PhaseTimeline";
import { BUILD_PHASES, PLAN_TASKS } from "@/lib/build-plan";

export const Route = createFileRoute("/_authed/plan")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Plan — XPS Operator" },
      { name: "description", content: "The end-to-end build plan: the factory first, then the product it builds, then the fleet that runs it." },
    ],
  }),
  component: PlanPage,
});

function PlanPage() {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const page = await base44.entities.BuildTask.filter({}, { sort: "order", limit: 400 });
    if ((page.items ?? []).length) {
      setTasks(page.items);
      return;
    }
    // First look at an empty board: write the plan once so it can be ticked off.
    await base44.entities.BuildTask.bulkCreate(PLAN_TASKS);
    const seeded = await base44.entities.BuildTask.filter({}, { sort: "order", limit: 400 });
    setTasks(seeded.items ?? []);
  }, []);

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, [load]);

  const toggle = async (task) => {
    const status = task.status === "done" ? "todo" : "done";
    setTasks((prev) => prev.map((entry) => (entry.id === task.id ? { ...entry, status } : entry)));
    await base44.entities.BuildTask.update(task.id, { status });
  };

  const grouped = useMemo(() => {
    const map = new Map();
    for (const task of tasks) {
      if (!map.has(task.phase)) map.set(task.phase, []);
      map.get(task.phase).push(task);
    }
    return map;
  }, [tasks]);

  const done = tasks.filter((task) => task.status === "done").length;
  const percent = tasks.length ? Math.round((done / tasks.length) * 100) : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Plan · end to end"
        title="Eight phases, in order."
        description="The factory first, then the product it builds, then the fleet that runs it. No phase starts until the one under it has cleared its gate."
      >
        <div className="panel px-4 py-2.5">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Landed</p>
          <p className="display text-[20px] text-foreground">
            {done}/{tasks.length} <span className="text-[13px] text-muted-foreground">{percent}%</span>
          </p>
        </div>
      </PageHeader>

      {loading ? (
        <p className="text-[13px] text-muted-foreground">Reading the plan…</p>
      ) : (
        <div className="space-y-4">
          {BUILD_PHASES.map((phase) => (
            <PhaseTimeline
              key={phase.key}
              phase={phase}
              tasks={grouped.get(phase.key) ?? []}
              onToggle={toggle}
            />
          ))}
        </div>
      )}
    </div>
  );
}