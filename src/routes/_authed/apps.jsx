import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/console/PageHeader";
import AppCard from "@/components/apps/AppCard";
import AppDialog from "@/components/apps/AppDialog";
import { useApps } from "@/hooks/useWorkspace";

export const Route = createFileRoute("/_authed/apps")({
  head: () => ({ meta: [{ title: "Apps — Operator" }] }),
  component: AppsPage,
});

const FILTERS = ["all", "live", "building", "paused", "archived"];

function AppsPage() {
  const queryClient = useQueryClient();
  const { data: apps, isLoading } = useApps();
  const [filter, setFilter] = useState("all");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const visible = (apps ?? []).filter((app) => filter === "all" || app.status === filter);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["apps"] });

  const handleDelete = async (app) => {
    if (!window.confirm(`Remove “${app.name}” from the registry?`)) return;
    await base44.entities.AppCatalog.delete(app.id);
    toast.success("App removed");
    refresh();
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Registry"
        title="The apps she speaks for."
        description="A registry, not a link farm: what each app does, where it lives, and the notes she should have before she talks about it."
      >
        <Button
          onClick={() => {
            setEditing(null);
            setOpen(true);
          }}
          className="bg-primary text-primary-foreground hover:bg-primary/90"
        >
          <Plus className="mr-1.5 h-4 w-4" /> Add app
        </Button>
      </PageHeader>

      <div className="flex flex-wrap gap-1.5">
        {FILTERS.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setFilter(item)}
            className={`rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors ${
              filter === item
                ? "border-primary/40 bg-primary/12 text-primary"
                : "border-border/80 text-muted-foreground hover:text-foreground"
            }`}
          >
            {item}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((key) => (
            <div key={key} className="panel h-[170px] animate-pulse bg-card/60" />
          ))}
        </div>
      ) : visible.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((app) => (
            <AppCard
              key={app.id}
              app={app}
              onEdit={(item) => {
                setEditing(item);
                setOpen(true);
              }}
              onDelete={handleDelete}
            />
          ))}
        </div>
      ) : (
        <div className="panel flex flex-col items-center gap-3 px-6 py-16 text-center">
          <p className="display text-[22px] text-foreground">No apps in this view</p>
          <p className="max-w-sm text-[13px] text-muted-foreground">Add an app so she has something to answer from.</p>
          <Button variant="outline" className="mt-2 border-border/80" onClick={() => { setEditing(null); setOpen(true); }}>
            <Plus className="mr-1.5 h-4 w-4" /> Add app
          </Button>
        </div>
      )}

      <AppDialog open={open} onOpenChange={setOpen} app={editing} onSaved={refresh} />
    </div>
  );
}