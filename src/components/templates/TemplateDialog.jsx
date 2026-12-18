import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Pencil, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { draftTemplate } from "@/lib/server-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const EMPTY = { name: "", category: "", description: "", body: "", tags: "", status: "active" };

export default function TemplateDialog({ open, onOpenChange, template, onSaved }) {
  const [form, setForm] = useState(EMPTY);
  const [drafting, setDrafting] = useState(false);
  const draft = useServerFn(draftTemplate);

  useEffect(() => {
    if (!open) return;
    setForm(
      template
        ? {
            name: template.name ?? "",
            category: template.category ?? "",
            description: template.description ?? "",
            body: template.body ?? "",
            tags: (template.tags ?? []).join(", "),
            status: template.status ?? "active",
          }
        : EMPTY,
    );
  }, [open, template]);

  const set = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name.trim(),
        category: form.category.trim() || "General",
        description: form.description.trim(),
        body: form.body,
        tags: form.tags.split(",").map((tag) => tag.trim()).filter(Boolean).slice(0, 8),
        status: form.status,
      };
      if (!payload.name) throw new Error("Give the template a name");
      if (template?.id) return base44.entities.Template.update(template.id, payload);
      return base44.entities.Template.create({ ...payload, uses: 0 });
    },
    onSuccess: () => {
      toast.success(template ? "Template updated" : "Template saved");
      onSaved();
      onOpenChange(false);
    },
    onError: (error) => toast.error(error?.message ?? "Could not save that template"),
  });

  const handleDraft = async () => {
    const brief = form.description.trim() || form.name.trim();
    if (brief.length < 3) {
      toast.error("Write a one-line brief in the description first");
      return;
    }
    setDrafting(true);
    try {
      const result = await draft({ data: { brief, category: form.category.trim() || undefined } });
      setForm((prev) => ({
        ...prev,
        name: result.name || prev.name,
        category: result.category || prev.category,
        description: result.description || prev.description,
        body: result.body || prev.body,
        tags: (result.tags ?? []).join(", "),
      }));
      toast.success("Draft ready — edit it before saving");
    } catch {
      toast.error("Could not draft that template");
    } finally {
      setDrafting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto border-border/80 bg-card sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[16px]">
            {template ? <Pencil className="h-4 w-4 text-primary" /> : <Sparkles className="h-4 w-4 text-primary" />}
            {template ? "Edit template" : "New template"}
          </DialogTitle>
          <DialogDescription className="text-[12.5px] text-muted-foreground">
            She can recall and fill any template saved here.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="template-name">Name</Label>
              <Input id="template-name" value={form.name} onChange={set("name")} placeholder="Discovery call recap" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="template-category">Category</Label>
              <Input id="template-category" value={form.category} onChange={set("category")} placeholder="Client comms" />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="template-description">What it is for</Label>
            <Input
              id="template-description"
              value={form.description}
              onChange={set("description")}
              placeholder="One line — this is also the brief when you draft with AI"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="template-body">Template text</Label>
              <Button type="button" variant="ghost" size="sm" onClick={handleDraft} disabled={drafting} className="h-7 text-[11.5px]">
                {drafting ? <Loader2 className="mr-1.5 h-3 w-3 animate-spin" /> : <Sparkles className="mr-1.5 h-3 w-3" />}
                Draft with AI
              </Button>
            </div>
            <Textarea
              id="template-body"
              value={form.body}
              onChange={set("body")}
              rows={9}
              className="font-mono text-[12.5px] leading-relaxed"
              placeholder={"Hi [client name],\n\nThanks for today. Here is what we agreed…"}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="template-tags">Tags</Label>
              <Input id="template-tags" value={form.tags} onChange={set("tags")} placeholder="calls, follow-up" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="template-status">Status</Label>
              <select
                id="template-status"
                value={form.status}
                onChange={set("status")}
                className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-[13px] text-foreground"
              >
                <option value="active">Active</option>
                <option value="draft">Draft</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending} className="bg-primary text-primary-foreground hover:bg-primary/90">
            {save.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {template ? "Save changes" : "Save template"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}