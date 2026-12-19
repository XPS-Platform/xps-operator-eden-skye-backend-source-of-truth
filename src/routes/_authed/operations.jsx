import { createFileRoute } from "@tanstack/react-router";
import PageHeader from "@/components/console/PageHeader";
import Panel from "@/components/console/Panel";
import SystemRow from "@/components/operations/SystemRow";
import SopSection from "@/components/operations/SopSection";
import { HEALTH_FLOOR, SOP, SYSTEMS } from "@/lib/operations-map";

export const Route = createFileRoute("/_authed/operations")({
  head: () => ({ meta: [{ title: "Operations — Operator" }] }),
  component: OperationsPage,
});

function OperationsPage() {
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Operations"
        title="Nobody fumbles."
        description="Every system, who owns it, what healthy looks like, and what she does on her own before anyone is woken up. The standard is written down first, so the work starts from a map instead of a memory."
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-border/80 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            {SYSTEMS.length} systems
          </span>
          <span className="rounded-full border border-border/80 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            {SOP.length} procedures
          </span>
          <span className="rounded-full border border-primary/40 bg-primary/12 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-primary">
            {HEALTH_FLOOR}% floor
          </span>
        </div>
      </PageHeader>

      <Panel title="Systems map">
        <ul className="divide-y divide-border/50">
          {SYSTEMS.map((entry) => (
            <SystemRow key={entry.system} entry={entry} floor={HEALTH_FLOOR} />
          ))}
        </ul>
      </Panel>

      <Panel title="Standing procedure">
        <ul className="divide-y divide-border/50">
          {SOP.map((entry) => (
            <SopSection key={entry.id} entry={entry} />
          ))}
        </ul>
      </Panel>
    </div>
  );
}