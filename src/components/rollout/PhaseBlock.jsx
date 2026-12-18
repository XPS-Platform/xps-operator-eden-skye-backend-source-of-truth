import TaskRow from "@/components/rollout/TaskRow";
import { PHASE_LABELS } from "@/lib/benchmark-plan";

export default function PhaseBlock({ phase, tasks, onToggle }) {
  const done = tasks.filter((task) => task.status === "done").length;

  return (
    <section className="panel overflow-hidden">
      <header className="flex items-center justify-between gap-3 border-b border-border/60 px-5 py-3">
        <h2 className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-foreground/85">
          {PHASE_LABELS[phase] ?? phase}
        </h2>
        <span className="font-mono text-[10px] text-muted-foreground">
          {done}/{tasks.length}
        </span>
      </header>
      <div>
        {tasks.length ? (
          tasks.map((task) => <TaskRow key={task.id} task={task} onToggle={onToggle} />)
        ) : (
          <p className="px-5 py-4 text-[12px] text-muted-foreground">Nothing in this phase yet.</p>
        )}
      </div>
    </section>
  );
}