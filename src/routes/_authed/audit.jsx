import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/console/PageHeader";
import Panel from "@/components/console/Panel";
import GapList from "@/components/audit/GapList";
import BenchmarkStatus from "@/components/audit/BenchmarkStatus";
import AuditRunSummary from "@/components/audit/AuditRunSummary";
import { Button } from "@/components/ui/button";
import { getAuditDashboard, runAuditNow } from "@/lib/audit-fns";

export const Route = createFileRoute("/_authed/audit")({
  head: () => ({ meta: [{ title: "Audit — Operator" }] }),
  component: AuditPage,
});

function AuditPage() {
  const load = useServerFn(getAuditDashboard);
  const run = useServerFn(runAuditNow);
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["audit-dashboard"],
    queryFn: () => load(),
    staleTime: 60 * 1000,
  });

  const mutation = useMutation({
    mutationFn: () => run(),
    onSuccess: (result) => {
      const created = result?.recommendations_created ?? 0;
      toast.success(created ? `${created} new gap${created === 1 ? "" : "s"} filed` : "Audit complete — nothing new");
      queryClient.invalidateQueries({ queryKey: ["audit-dashboard"] });
    },
    onError: () => toast.error("The audit could not finish"),
  });

  if (isLoading) {
    return <div className="panel h-72 animate-pulse bg-card/60" />;
  }

  const recommendations = data?.recommendations ?? [];
  const briefings = data?.briefings ?? [];
  const evals = data?.evals ?? [];

  const open = recommendations.filter((item) => item.status === "open");
  const website = open.filter((item) => item.area === "website");
  const security = open.filter((item) => item.area === "security");
  const high = open.filter((item) => item.severity === "high");

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Audit"
        title="What the last run actually found."
        description="The daily audit reads the workspace, states the gap as evidence, and files it. Website shortfalls and security exposure sit first, then the benchmarks she is scored against."
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-border/80 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            {open.length} open
          </span>
          <span className="rounded-full border border-destructive/40 bg-destructive/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-destructive">
            {high.length} high
          </span>
          <Button size="sm" variant="outline" onClick={() => mutation.mutate()} disabled={mutation.isPending}>
            <RefreshCw className={mutation.isPending ? "animate-spin" : ""} />
            {mutation.isPending ? "Running" : "Run now"}
          </Button>
        </div>
      </PageHeader>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Website inefficiencies" action={<span className="eyebrow">{website.length} open</span>}>
          <GapList items={website} empty="Nothing open on the websites — the last run found no shortfall it could evidence." />
        </Panel>

        <Panel title="Security gaps" action={<span className="eyebrow">{security.length} open</span>}>
          <GapList items={security} empty="No security exposure open — every check in the last run passed." />
        </Panel>
      </div>

      <Panel title="Optimization benchmarks" action={<span className="eyebrow">{evals.length} scored runs</span>}>
        <BenchmarkStatus evals={evals} />
      </Panel>

      <Panel title="Last audit run">
        <AuditRunSummary briefings={briefings} />
      </Panel>
    </div>
  );
}