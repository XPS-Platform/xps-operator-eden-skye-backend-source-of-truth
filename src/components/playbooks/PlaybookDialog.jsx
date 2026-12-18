import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const EMPTY = { name: "", trigger: "", category: "", steps: "", enabled: true };

export default function PlaybookDialog({ open, onOpenChange, playbook, onSaved }) {
  const [form, setForm] = useState(EMPTY);

  useEffect(() => {
    if (!open) return;
    setForm(
      playbook
        ? {
            name: playbook.name ?? "",
            trigger: playbook.trigger ?? "",
            category: playbook.category ?? "",
            steps: playbook.steps ?? "",
            enabled: playbook.enabled !== false,
          }
        : EMPTY,
    );
  }, [open, playbook]);

  const set = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name.trim(),
        trigger: form.trigger.trim(),
        category: form.category.trim() || "Workflow",
        steps: form.steps,
        enabled: form.enabled,
      };
      if (!payload.name) throw new Error("Give the playbook a name");
      if (playbook?.id) return base44.entities.Playbook.update(playbook.id, payload);
      return base44.entities.Playbook.create({ ...payload, runs: 0 });
    },
    onSuccess: () => {
      toast.success(playbook ? "Playbook updated" : "Playbook saved");
      onSaved();
      onOpenChange(false);
    },
    onError: (error) => toast.error(error?.message ?? "Could not save that playbook"),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto border-border/80 bg-card sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-[16px]">{playbook ? "Edit playbook" : "New playbook"}</DialogTitle>
          <DialogDescription className="text-[12.5px] text-muted-foreground">
            She follows these steps in order. Keep them imperative and short.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pb-name">Name</Label>
              <Input id="pb-name" value={form.name} onChange={set("name")} placeholder="Owner check-in" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pb-category">Category</Label>
              <Input id="pb-category" value={form.category} onChange={set("category")} placeholder="Daily" />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pb-trigger">When it runs</Label>
            <Input id="pb-trigger" value={form.trigger} onChange={set("trigger")} placeholder="An owner opens a voice session" />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pb-steps">Steps</Label>
            <Textarea
              id="pb-steps"
              value={form.steps}
              onChange={set("steps")}
              rows={9}
              className="font-mono text-[12px] leading-relaxed"
              placeholder={"1. Call identify_owner.\n2. Recall their memory.\n3. Ask one question."}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending} className="bg-primary text-primary-foreground hover:bg-primary/90">
            {save.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {playbook ? "Save changes" : "Save playbook"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}