import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import PageHeader from "@/components/console/PageHeader";
import Panel from "@/components/console/Panel";
import AccessManifest from "@/components/briefing/AccessManifest";
import { getBriefing } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/briefing")({
  head: () => ({ meta: [{ title: "Briefing — Operator" }] }),
  component: BriefingPage,
});

function BriefingPage() {
  const fn = useServerFn(getBriefing);
  const { data, isLoading } = useQuery({ queryKey: ["briefing"], queryFn: () => fn(), staleTime: 60 * 1000 });

  if (isLoading) {
    return <div className="panel h-72 animate-pulse bg-card/60" />;
  }

  const you = data?.you ?? {};
  const playbooks = data?.playbooks ?? [];
  const standards = data?.standards ?? [];
  const companies = data?.companies ?? [];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Briefing"
        title={`${you.name ?? "She"} knows exactly what she can reach.`}
        description={you.instructions || "The first thing she reads in a session: who she is, what she is allowed to do, and the workflows she already knows."}
      >
        <div className="rounded-xl border border-border/70 bg-card/60 px-4 py-2.5 text-right">
          <p className="eyebrow">Autonomy</p>
          <p className="mt-0.5 font-mono text-[12px] uppercase tracking-[0.14em] text-primary">{you.autonomy ?? "act"}</p>
        </div>
      </PageHeader>

      <AccessManifest access={data?.access} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Workflows she knows" action={<span className="eyebrow">{playbooks.length}</span>}>
          <ul className="divide-y divide-border/60">
            {playbooks.map((playbook) => (
              <li key={playbook.name} className="px-5 py-2.5">
                <p className="text-[12.5px] text-foreground">{playbook.name}</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">{playbook.trigger}</p>
              </li>
            ))}
            {!playbooks.length ? <li className="px-5 py-3 text-[12px] text-muted-foreground">No playbooks yet.</li> : null}
          </ul>
        </Panel>

        <div className="space-y-4">
          <Panel title="Standards" action={<span className="eyebrow">{standards.length}</span>}>
            <ul className="divide-y divide-border/60">
              {standards.map((entry) => (
                <li key={entry.title} className="flex items-center justify-between gap-3 px-5 py-2.5">
                  <span className="truncate text-[12.5px] text-foreground">{entry.title}</span>
                  <span className="shrink-0 font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground">
                    {entry.section}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title="Companies" action={<span className="eyebrow">{companies.length}</span>}>
            <ul className="divide-y divide-border/60">
              {companies.map((company) => (
                <li key={company.name} className="px-5 py-2.5">
                  <p className="text-[12.5px] text-foreground">{company.name}</p>
                  <p className="truncate text-[11px] text-muted-foreground">{company.url}</p>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}