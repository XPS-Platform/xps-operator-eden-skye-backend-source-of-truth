import PlanTaskRow from "@/components/plan/PlanTaskRow";

const short = (value) => {
  const [year, month, day] = String(value ?? "").split("-").map(Number);
  if (!year || !month || !day) return "";
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
};

export default function PhaseTimeline({ phase, tasks, onToggle }) {
  const done = tasks.filter((task) => task.status === "done").length;

  return (
    <section className="panel overflow-hidden">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 px-5 py-4">
        <div className="min-w-0">
          <h2 className="display text-[17px] text-foreground">{phase.label}</h2>
          <p className="mt-1 max-w-xl text-[12.5px] leading-relaxed text-muted-foreground">{phase.goal}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="rounded-full border border-border/80 px-2.5 py-1 font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground">
            {short(phase.start)} – {short(phase.due)}
          </span>
          <span className="rounded-full border border-border/80 px-2.5 py-1 font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground">
            {done}/{tasks.length}
          </span>
        </div>
      </header>

      <ul className="divide-y divide-border/50">
        {tasks.map((task) => (
          <PlanTaskRow key={task.id} task={task} onToggle={onToggle} />
        ))}
      </ul>

      <footer className="border-t border-border/60 bg-white/[0.015] px-5 py-3">
        <p className="eyebrow">Gate</p>
        <p className="mt-1 text-[12.5px] leading-relaxed text-foreground/85">{phase.gate}</p>
      </footer>
    </section>
  );
}