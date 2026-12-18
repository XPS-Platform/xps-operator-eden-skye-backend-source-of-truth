import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/console/PageHeader";
import OwnerCard from "@/components/memory/OwnerCard";
import { useMemories } from "@/hooks/useWorkspace";

export const Route = createFileRoute("/_authed/memory")({
  head: () => ({ meta: [{ title: "Owners — Operator" }] }),
  component: MemoryPage,
});

function MemoryPage() {
  const queryClient = useQueryClient();
  const { data: memories, isLoading } = useMemories();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["memories"] });

  const add = useMutation({
    mutationFn: () =>
      base44.entities.Memory.create({
        owner_key: `owner-${Date.now()}`,
        display_name: "New owner",
        role: "Owner",
        aliases: [],
        emails: [],
        phones: [],
        preferences: "",
        never_do: "",
        notes: "",
      }),
    onSuccess: () => {
      toast.success("Owner added");
      refresh();
    },
  });

  const missing = (memories ?? []).filter((memory) => !(memory.emails ?? []).length && !(memory.phones ?? []).length);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Memory"
        title="She knows who she is talking to."
        description="Each owner gets a standing memory: how to recognise them, how they want to be spoken to, and what she must never do on their behalf. She checks this before she answers, not after."
      >
        <Button onClick={() => add.mutate()} disabled={add.isPending} variant="outline" className="border-border/80">
          <Plus className="mr-1.5 h-4 w-4" /> Add owner
        </Button>
      </PageHeader>

      {missing.length ? (
        <div className="rounded-2xl border border-amber-400/30 bg-amber-400/[0.06] px-5 py-3.5">
          <p className="text-[12.5px] text-amber-200">
            {missing.map((memory) => memory.display_name).join(" and ")} {missing.length === 1 ? "has" : "have"} no email or
            phone yet, so she can only recognise {missing.length === 1 ? "them" : "them"} by name. Add at least one of each so she
            can identify them without asking.
          </p>
        </div>
      ) : null}

      {isLoading ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {[0, 1].map((key) => (
            <div key={key} className="panel h-96 animate-pulse bg-card/60" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {(memories ?? []).map((memory) => (
            <div key={memory.id} className="panel">
              <OwnerCard memory={memory} onChanged={refresh} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}