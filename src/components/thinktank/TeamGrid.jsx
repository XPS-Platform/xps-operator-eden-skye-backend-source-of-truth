import MemberCard from "@/components/thinktank/MemberCard";

export default function TeamGrid({ members, briefs }) {
  const core = members.filter((member) => member.bench !== "vision");
  const bench = members.filter((member) => member.bench === "vision");
  return (
    <div className="space-y-8">
      <section>
        <p className="eyebrow mb-3">Core bench · {core.length}</p>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {core.map((member) => (
            <MemberCard key={member.id} member={member} briefs={briefs} />
          ))}
        </div>
      </section>
      {bench.length ? (
        <section>
          <p className="eyebrow mb-1">Vision Cortex bench · {bench.length}</p>
          <p className="mb-3 text-[12px] text-muted-foreground">
            Harvested from the Vision Cortex archive. Roles and remits carried over; its own wiring did not.
          </p>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {bench.map((member) => (
              <MemberCard key={member.id} member={member} briefs={briefs} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}