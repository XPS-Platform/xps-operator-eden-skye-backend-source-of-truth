import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/console/PageHeader";
import DoctrineSection from "@/components/bible/DoctrineSection";
import { useDoctrine } from "@/hooks/useWorkspace";

export const Route = createFileRoute("/_authed/bible")({
  head: () => ({ meta: [{ title: "Benchmark bible — Operator" }] }),
  component: BiblePage,
});

function BiblePage() {
  const queryClient = useQueryClient();
  const { data: sections, isLoading } = useDoctrine();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["doctrine"] });

  const add = useMutation({
    mutationFn: () =>
      base44.entities.Doctrine.create({
        title: "New standard",
        section: "Custom",
        body: "",
        order: (sections?.length ?? 0) + 1,
      }),
    onSuccess: () => {
      toast.success("Section added");
      refresh();
    },
  });

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Benchmark bible"
        title="The standard she is measured against."
        description="She reads this at the start of every session through the bridge. It is the difference between an assistant that guesses and one that holds a line."
      >
        <Button onClick={() => add.mutate()} disabled={add.isPending} variant="outline" className="border-border/80">
          <Plus className="mr-1.5 h-4 w-4" /> Add section
        </Button>
      </PageHeader>

      {isLoading ? (
        <div className="space-y-4">
          {[0, 1, 2].map((key) => (
            <div key={key} className="panel h-52 animate-pulse bg-card/60" />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {(sections ?? []).map((entry, index) => (
            <DoctrineSection key={entry.id} entry={entry} index={index} onChanged={refresh} />
          ))}
        </div>
      )}
    </div>
  );
}