import { TEN_SKILLS } from "@/lib/think-tank-team";
import { cn } from "@/lib/utils";

const notes = Object.fromEntries(TEN_SKILLS.map((skill) => [skill.name, skill.note]));

export default function MemberCard({ member }) {
  const lead = new Set(member.lead_skills ?? []);
  return (
    <article className="panel flex flex-col gap-4 p-5">
      <div>
        <p className="eyebrow">{member.role}</p>
        <h3 className="display mt-1.5 text-[20px] text-foreground">{member.name}</h3>
        <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">{member.mission}</p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {(member.skills ?? []).map((skill) => (
          <span
            key={skill}
            title={notes[skill]}
            className={cn(
              "rounded-full border px-2.5 py-1 text-[11px]",
              lead.has(skill)
                ? "border-primary/50 bg-primary/10 text-primary"
                : "border-border/70 text-muted-foreground",
            )}
          >
            {skill}
          </span>
        ))}
      </div>
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground/80">
        {member.reports_to ? `Reports to ${member.reports_to}` : "Chairs the table"} · {member.status}
      </p>
    </article>
  );
}