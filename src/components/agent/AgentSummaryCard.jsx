import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

const LEVELS = ["Suggest", "Act", "Full"];

export default function AgentSummaryCard({ agent }) {
  const level = Math.min(Math.max(agent.autonomyLevel ?? 1, 1), 3);

  return (
    <div className="p-5">
      <div className="flex items-center gap-3">
        <div className="grid h-11 w-11 place-items-center rounded-full bg-primary/15 font-display text-[17px] text-primary ring-1 ring-primary/30">
          {agent.initials}
        </div>
        <div className="min-w-0">
          <p className="truncate text-[14.5px] font-medium tracking-tight text-foreground">{agent.name}</p>
          <p className="truncate text-[12px] text-muted-foreground">{agent.role}</p>
        </div>
      </div>

      <div className="mt-5">
        <div className="flex items-center justify-between">
          <p className="eyebrow">Autonomy</p>
          <span className="text-[11px] text-foreground/80">{LEVELS[level - 1]}</span>
        </div>
        <div className="mt-2 flex gap-1.5">
          {[0, 1, 2].map((i) => (
            <span key={i} className={`h-1 flex-1 rounded-full ${i < level ? "bg-primary" : "bg-muted"}`} />
          ))}
        </div>
      </div>

      <div className="mt-5">
        <p className="eyebrow">Skills</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {(agent.skills ?? []).map((skill) => (
            <span key={skill} className="rounded-full border border-border/80 px-2 py-0.5 text-[10.5px] text-muted-foreground">
              {skill}
            </span>
          ))}
        </div>
      </div>

      <Button asChild variant="outline" size="sm" className="mt-5 w-full border-border/80">
        <Link to="/agent">Open her profile</Link>
      </Button>
    </div>
  );
}