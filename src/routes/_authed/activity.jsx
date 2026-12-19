import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import PageHeader from "@/components/console/PageHeader";
import Panel from "@/components/console/Panel";
import ActivityFeed from "@/components/activity/ActivityFeed";
import { useActions } from "@/hooks/useWorkspace";
import { toFeedItem } from "@/lib/format";

export const Route = createFileRoute("/_authed/activity")({
  head: () => ({ meta: [{ title: "Activity — Operator" }] }),
  component: ActivityPage,
});

const STATUSES = ["all", "success", "running", "blocked", "failed"];
const SOURCES = ["all", "tavus", "mcp", "console"];

function ActivityPage() {
  const { data: actions, isLoading } = useActions(100);
  const [status, setStatus] = useState("all");
  const [source, setSource] = useState("all");

  const visible = (actions ?? [])
    .filter((action) => (status === "all" || action.status === status) && (source === "all" || action.source === source))
    .map(toFeedItem);

  const chip = (value, active, onClick) => (
    <button
      key={value}
      type="button"
      onClick={onClick}
      className={`rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors ${
        active ? "border-primary/40 bg-primary/12 text-primary" : "border-border/80 text-muted-foreground hover:text-foreground"
      }`}
    >
      {value}
    </button>
  );

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Log"
        title="Everything she did."
        description="Every bridge call is written here — what she asked for, what came back, and what was refused."
      />

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="eyebrow mr-1 w-14">status</span>
          {STATUSES.map((value) => chip(value, status === value, () => setStatus(value)))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="eyebrow mr-1 w-14">source</span>
          {SOURCES.map((value) => chip(value, source === value, () => setSource(value)))}
        </div>
      </div>

      {isLoading ? (
        <div className="panel h-64 animate-pulse bg-card/60" />
      ) : (
        <Panel title={`${visible.length} recorded action${visible.length === 1 ? "" : "s"}`}>
          <ActivityFeed items={visible} />
        </Panel>
      )}
    </div>
  );
}