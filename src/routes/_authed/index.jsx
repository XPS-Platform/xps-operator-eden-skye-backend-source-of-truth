import { Link, createFileRoute } from "@tanstack/react-router";
import { Activity as ActivityIcon, ArrowUpRight, Boxes, Layers, Plus, Plug } from "lucide-react";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/console/PageHeader";
import Panel from "@/components/console/Panel";
import StatTile from "@/components/console/StatTile";
import StatusPill from "@/components/console/StatusPill";
import ActivityFeed from "@/components/activity/ActivityFeed";
import AgentSummaryCard from "@/components/agent/AgentSummaryCard";
import TemplateCard from "@/components/templates/TemplateCard";
import AppCard from "@/components/apps/AppCard";
import {
  useActions,
  useAgentProfile,
  useApps,
  useMemories,
  useSkills,
  useTemplates,
  useWorkspaceStats,
} from "@/hooks/useWorkspace";
import { toFeedItem } from "@/lib/format";
import XtremePromptIntake from "@/components/prompts/XtremePromptIntake";

export const Route = createFileRoute("/_authed/")({
  head: () => ({ meta: [{ title: "Control room — Operator" }] }),
  component: ControlRoom,
});

const AUTONOMY_LABEL = { suggest: "Suggest", act: "Act", full: "Full" };
const AUTONOMY_LEVEL = { suggest: 1, act: 2, full: 3 };

function ControlRoom() {
  const { data: profile } = useAgentProfile();
  const { data: skills } = useSkills();
  const { data: templates } = useTemplates();
  const { data: apps } = useApps();
  const { data: actions } = useActions(6);
  const { data: stats } = useWorkspaceStats();
  const { data: memories } = useMemories();

  const agent = profile
    ? {
        name: profile.name || "Operator",
        initials: profile.initials || (profile.name || "OP").slice(0, 2).toUpperCase(),
        role: profile.role || "Tavus persona",
        autonomyLevel: AUTONOMY_LEVEL[profile.autonomy_level] ?? 2,
        skills: (skills ?? []).slice(0, 4).map((skill) => skill.name),
      }
    : null;

  const feed = (actions ?? []).map(toFeedItem);

  return (
    <div className="space-y-10">
      <XtremePromptIntake />
      <PageHeader
        eyebrow="Control room"
        title={agent ? `She works inside your Base44.` : "Give her a way in."}
        description="Ava reaches your templates and apps through a two-way bridge. Everything she reads or changes lands here, in one log you can audit."
      >
        <Button asChild className="bg-primary text-primary-foreground hover:bg-primary/90">
          <Link to="/connect">
            Open the bridge <ArrowUpRight className="ml-1.5 h-3.5 w-3.5" />
          </Link>
        </Button>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-x-8 gap-y-3 rounded-2xl border border-border/60 bg-card/40 px-5 py-3.5">
        <StatusPill
          label="Tavus"
          value={profile?.tavus_persona_id ? "Persona linked" : "Persona id needed"}
          tone={profile?.tavus_persona_id ? "live" : "warn"}
        />
        <StatusPill label="MCP" value="Two-way" />
        <StatusPill
          label="Autonomy"
          value={AUTONOMY_LABEL[profile?.autonomy_level] ?? "Act"}
          tone={profile?.autonomy_level === "suggest" ? "idle" : "warn"}
        />
        <span className="ml-auto font-mono text-[9.5px] uppercase tracking-[0.18em] text-muted-foreground">
          {stats ? `${stats.actions} actions logged` : "loading"}
        </span>
      </div>

      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatTile label="Templates" value={stats?.templates ?? "—"} hint="Retrievable by her" icon={Layers} />
        <StatTile label="Apps" value={stats?.apps ?? "—"} hint="In her registry" icon={Boxes} />
        <StatTile label="Actions" value={stats?.actions ?? "—"} hint="Across every source" icon={ActivityIcon} />
        <StatTile
          label="Success"
          value={stats ? `${stats.successRate}%` : "—"}
          hint={stats?.blocked ? `${stats.blocked} blocked by autonomy` : "Nothing blocked"}
          icon={Plug}
        />
      </section>

      <section className="grid gap-4 lg:grid-cols-[1.65fr_1fr]">
        <Panel
          title="Recent activity"
          action={
            <Link to="/activity" className="text-[11.5px] text-muted-foreground transition-colors hover:text-foreground">
              View all
            </Link>
          }
        >
          <ActivityFeed items={feed} />
        </Panel>

        <div className="space-y-4">
          <Panel title="Her profile" action={<span className="eyebrow">Tavus</span>}>
            {agent ? (
              <AgentSummaryCard agent={agent} />
            ) : (
              <div className="p-5">
                <p className="text-[13px] text-muted-foreground">She has no profile yet.</p>
                <Button asChild variant="outline" size="sm" className="mt-3 w-full border-border/80">
                  <Link to="/agent">
                    <Plus className="mr-1.5 h-3.5 w-3.5" /> Create her profile
                  </Link>
                </Button>
              </div>
            )}
          </Panel>

          <Panel
            title="Owners she knows"
            action={
              <Link to="/memory" className="text-[11.5px] text-muted-foreground transition-colors hover:text-foreground">
                Manage
              </Link>
            }
          >
            <ul className="divide-y divide-border/60">
              {(memories ?? []).map((memory) => {
                const reachable = (memory.emails ?? []).length > 0 || (memory.phones ?? []).length > 0;
                return (
                  <li key={memory.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] text-foreground">{memory.display_name}</p>
                      <p className="truncate text-[11px] text-muted-foreground">{memory.role || "Owner"}</p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] ${
                        reachable ? "border-primary/35 text-primary" : "border-amber-400/35 text-amber-300"
                      }`}
                    >
                      {reachable ? "recognised" : "name only"}
                    </span>
                  </li>
                );
              })}
              {!(memories ?? []).length ? (
                <li className="px-5 py-4 text-[12.5px] text-muted-foreground">No owners saved yet.</li>
              ) : null}
            </ul>
          </Panel>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Library</p>
            <h2 className="display mt-1.5 text-[24px] text-foreground">Templates she can reach</h2>
          </div>
          <Link to="/templates" className="text-[11.5px] text-muted-foreground transition-colors hover:text-foreground">
            All templates
          </Link>
        </div>
        {templates?.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {templates.slice(0, 3).map((template) => (
              <TemplateCard key={template.id} template={template} />
            ))}
          </div>
        ) : (
          <div className="panel px-5 py-8 text-center">
            <p className="text-[13px] text-muted-foreground">No templates yet.</p>
            <Button asChild variant="outline" size="sm" className="mt-3 border-border/80">
              <Link to="/templates">Add the first one</Link>
            </Button>
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Registry</p>
            <h2 className="display mt-1.5 text-[24px] text-foreground">Apps under her watch</h2>
          </div>
          <Link to="/apps" className="text-[11.5px] text-muted-foreground transition-colors hover:text-foreground">
            All apps
          </Link>
        </div>
        {apps?.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {apps.slice(0, 3).map((app) => (
              <AppCard key={app.id} app={app} />
            ))}
          </div>
        ) : (
          <div className="panel px-5 py-8 text-center">
            <p className="text-[13px] text-muted-foreground">No apps in the registry yet.</p>
            <Button asChild variant="outline" size="sm" className="mt-3 border-border/80">
              <Link to="/apps">Add an app</Link>
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}