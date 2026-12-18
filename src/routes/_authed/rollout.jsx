import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { base44 } from "@/api/base44Client";
import PageHeader from "@/components/console/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PhaseBlock from "@/components/rollout/PhaseBlock";
import BenchmarkTable from "@/components/rollout/BenchmarkTable";
import { PHASE_ORDER, PHASE_LABELS } from "@/lib/benchmark-plan";

export const Route = createFileRoute("/_authed/rollout")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Rollout — XPS Operator" },
      { name: "description", content: "The installation checklist and the benchmark gates for the operator platform." },
    ],
  }),
  component: RolloutPage,
});

function RolloutPage() {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState({ title: "", phase: "foundation" });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const page = await base44.entities.SetupTask.filter({}, { sort: "order", limit: 300 });
    setTasks(page.items ?? []);
  }, []);

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, [load]);

  const toggle = async (task) => {
    const status = task.status === "done" ? "todo" : "done";
    setTasks((prev) => prev.map((entry) => (entry.id === task.id ? { ...entry, status } : entry)));
    await base44.entities.SetupTask.update(task.id, { status });
  };

  const add = async () => {
    const title = draft.title.trim();
    if (!title) return;
    setSaving(true);
    try {
      await base44.entities.SetupTask.create({
        title,
        phase: draft.phase,
        status: "todo",
        who: "you",
        order: tasks.length + 1,
      });
      setDraft((prev) => ({ ...prev, title: "" }));
      await load();
    } finally {
      setSaving(false);
    }
  };

  const grouped = useMemo(() => {
    const map = new Map();
    for (const task of tasks) {
      const phase = task.phase ?? "foundation";
      if (!map.has(phase)) map.set(phase, []);
      map.get(phase).push(task);
    }
    return map;
  }, [tasks]);

  const done = tasks.filter((task) => task.status === "done").length;
  const percent = tasks.length ? Math.round((done / tasks.length) * 100) : 0;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Rollout"
        title="Installation and benchmarks"
        description="Every step to stand the platform up, in the order it has to happen — then the gates each layer has to clear before the next one is built on it."
      >
        <div className="panel px-4 py-2.5">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Installed</p>
          <p className="display text-[20px] text-foreground">
            {done}/{tasks.length} <span className="text-[13px] text-muted-foreground">{percent}%</span>
          </p>
        </div>
      </PageHeader>

      <section className="panel flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
        <Input
          value={draft.title}
          onChange={(event) => setDraft((prev) => ({ ...prev, title: event.target.value }))}
          onKeyDown={(event) => {
            if (event.key === "Enter") add();
          }}
          placeholder="Add a step…"
          className="flex-1"
        />
        <Select value={draft.phase} onValueChange={(value) => setDraft((prev) => ({ ...prev, phase: value }))}>
          <SelectTrigger className="h-9 w-full sm:w-[180px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PHASE_ORDER.map((phase) => (
              <SelectItem key={phase} value={phase}>
                {PHASE_LABELS[phase]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button onClick={add} disabled={saving || !draft.title.trim()} className="shrink-0">
          <Plus className="h-4 w-4" /> Add
        </Button>
      </section>

      {loading ? (
        <p className="text-[13px] text-muted-foreground">Reading the checklist…</p>
      ) : (
        <div className="space-y-4">
          {PHASE_ORDER.map((phase) => (
            <PhaseBlock key={phase} phase={phase} tasks={grouped.get(phase) ?? []} onToggle={toggle} />
          ))}
        </div>
      )}

      <div className="space-y-4">
        <div>
          <p className="eyebrow">Benchmarks</p>
          <h2 className="display mt-2 text-[24px] text-foreground">The bar for each layer</h2>
          <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-muted-foreground">
            No new system is stacked on a layer that has not cleared its gates. These are measured, not judged.
          </p>
        </div>
        <BenchmarkTable />
      </div>
    </div>
  );
}