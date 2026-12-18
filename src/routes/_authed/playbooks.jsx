import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/console/PageHeader";
import PlaybookCard from "@/components/playbooks/PlaybookCard";
import PlaybookDialog from "@/components/playbooks/PlaybookDialog";
import { usePlaybooks } from "@/hooks/useWorkspace";

export const Route = createFileRoute("/_authed/playbooks")({
  head: () => ({ meta: [{ title: "Playbooks — Operator" }] }),
  component: PlaybooksPage,
});

function PlaybooksPage() {
  const queryClient = useQueryClient();
  const { data: playbooks, isLoading } = usePlaybooks();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["playbooks"] });

  const toggle = useMutation({
    mutationFn: ({ id, enabled }) => base44.entities.Playbook.update(id, { enabled }),
    onSuccess: refresh,
    onError: () => toast.error("Could not change that playbook"),
  });

  const handleDelete = async (playbook) => {
    if (!window.confirm(`Delete the “${playbook.name}” playbook?`)) return;
    await base44.entities.Playbook.delete(playbook.id);
    toast.success("Playbook deleted");
    refresh();
  };

  const enabledCount = (playbooks ?? []).filter((playbook) => playbook.enabled !== false).length;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Workflows"
        title="How she does the work."
        description="Predefined workflows she starts from instead of improvising. She reads them through the bridge, follows the steps in order, and every run is counted."
      >
        <Button
          onClick={() => {
            setEditing(null);
            setOpen(true);
          }}
          className="bg-primary text-primary-foreground hover:bg-primary/90"
        >
          <Plus className="mr-1.5 h-4 w-4" /> New playbook
        </Button>
      </PageHeader>

      <div className="flex items-center gap-2 rounded-2xl border border-border/60 bg-card/40 px-5 py-3.5">
        <span className="h-1.5 w-1.5 rounded-full bg-primary shadow-[0_0_10px_hsl(var(--primary))]" />
        <span className="eyebrow">live</span>
        <span className="text-[12.5px] text-foreground/85">
          {enabledCount} of {playbooks?.length ?? 0} playbooks reachable by her
        </span>
      </div>

      {isLoading ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {[0, 1, 2, 3].map((key) => (
            <div key={key} className="panel h-40 animate-pulse bg-card/60" />
          ))}
        </div>
      ) : (playbooks ?? []).length ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {playbooks.map((playbook) => (
            <PlaybookCard
              key={playbook.id}
              playbook={playbook}
              onEdit={(item) => {
                setEditing(item);
                setOpen(true);
              }}
              onDelete={handleDelete}
              onToggle={(item, enabled) => toggle.mutate({ id: item.id, enabled })}
              toggling={toggle.isPending}
            />
          ))}
        </div>
      ) : (
        <div className="panel px-6 py-16 text-center">
          <p className="display text-[22px] text-foreground">No playbooks yet</p>
          <p className="mx-auto mt-2 max-w-sm text-[13px] text-muted-foreground">
            Write the first one so she has a way to work that does not depend on improvisation.
          </p>
        </div>
      )}

      <PlaybookDialog open={open} onOpenChange={setOpen} playbook={editing} onSaved={refresh} />
    </div>
  );
}