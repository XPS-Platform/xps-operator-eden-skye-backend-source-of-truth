import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const EMPTY = { name: "", description: "", status: "building", url: "", category: "", notes: "" };
const STATUSES = ["live", "building", "paused", "archived"];

export default function AppDialog({ open, onOpenChange, app, onSaved }) {
  const [form, setForm] = useState(EMPTY);

  useEffect(() => {
    if (!open) return;
    setForm(
      app
        ? {
            name: app.name ?? "",
            description: app.description ?? "",
            status: app.status ?? "building",
            url: app.url ?? "",
            category: app.category ?? "",
            notes: app.notes ?? "",
          }
        : EMPTY,
    );
  }, [open, app]);

  const set = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        status: form.status,
        url: form.url.trim(),
        category: form.category.trim(),
        notes: form.notes,
      };
      if (!payload.name) throw new Error("Give the app a name");
      if (app?.id) return base44.entities.AppCatalog.update(app.id, payload);
      return base44.entities.AppCatalog.create({ ...payload, mcp_path: "/api/mcp" });
    },
    onSuccess: () => {
      toast.success(app ? "App updated" : "App added to the registry");
      onSaved();
      onOpenChange(false);
    },
    onError: (error) => toast.error(error?.message ?? "Could not save that app"),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto border-border/80 bg-card sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[16px]">
            {app ? <Pencil className="h-4 w-4 text-primary" /> : <Plus className="h-4 w-4 text-primary" />}
            {app ? "Edit app" : "Add an app"}
          </DialogTitle>
          <DialogDescription className="text-[12.5px] text-muted-foreground">
            What she knows about this app, and what she is allowed to say about it.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="app-name">Name</Label>
            <Input id="app-name" value={form.name} onChange={set("name")} placeholder="Atlas Booking Portal" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="app-description">What it does</Label>
            <Input id="app-description" value={form.description} onChange={set("description")} placeholder="Client booking flow with calendar sync" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="app-status">Status</Label>
              <select
                id="app-status"
                value={form.status}
                onChange={set("status")}
                className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-[13px] capitalize text-foreground"
              >
                {STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="app-category">Category</Label>
              <Input id="app-category" value={form.category} onChange={set("category")} placeholder="Client work" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="app-url">Address</Label>
            <Input id="app-url" value={form.url} onChange={set("url")} placeholder="https://…" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="app-notes">Notes for her</Label>
            <Textarea id="app-notes" value={form.notes} onChange={set("notes")} rows={4} placeholder="Anything she should know before talking about this app." />
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending} className="bg-primary text-primary-foreground hover:bg-primary/90">
            {save.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {app ? "Save changes" : "Add app"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}