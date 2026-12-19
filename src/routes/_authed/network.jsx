import { createFileRoute } from "@tanstack/react-router";
import PageHeader from "@/components/console/PageHeader";
import Panel from "@/components/console/Panel";
import NetworkBoard from "@/components/network/NetworkBoard";
import TrainingTrack from "@/components/network/TrainingTrack";
import { useTrainingModules, useWorkflowSteps } from "@/hooks/useWorkspace";

export const Route = createFileRoute("/_authed/network")({
  head: () => ({ meta: [{ title: "Network — Operator" }] }),
  component: NetworkPage,
});

function NetworkPage() {
  const { data: steps, isLoading: stepsLoading } = useWorkflowSteps();
  const { data: modules, isLoading: modulesLoading } = useTrainingModules();

  const all = steps ?? [];
  const live = all.filter((step) => step.status === "live").length;
  const agents = new Set(all.map((step) => step.agent_slug || step.agent_name)).size;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Network"
        title="One assistant per step."
        description="Every step of the company has its own assistant: one step, one owner, its own tools, its own pass bar. She directs them and carries their answers. The curriculum underneath is what keeps them sharp."
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-border/80 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            {all.length} steps
          </span>
          <span className="rounded-full border border-border/80 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            {agents} assistants
          </span>
          <span className="rounded-full border border-primary/40 bg-primary/12 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-primary">
            {live} live
          </span>
        </div>
      </PageHeader>

      {stepsLoading ? (
        <div className="panel h-64 animate-pulse bg-card/60" />
      ) : (
        <Panel title="The chain, step by step">
          <NetworkBoard steps={all} />
        </Panel>
      )}

      {modulesLoading ? (
        <div className="panel h-64 animate-pulse bg-card/60" />
      ) : (
        <Panel title={`Curriculum — ${(modules ?? []).length} modules, two a day (6am and 8pm)`}>
          <TrainingTrack modules={modules ?? []} />
        </Panel>
      )}
    </div>
  );
}