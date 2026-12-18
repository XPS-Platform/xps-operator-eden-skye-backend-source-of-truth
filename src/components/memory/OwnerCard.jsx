import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const list = (value) => (Array.isArray(value) ? value.join(", ") : "");
const toArray = (value) => value.split(",").map((item) => item.trim()).filter(Boolean);

export default function OwnerCard({ memory, onChanged }) {
  const [form, setForm] = useState(null);

  useEffect(() => {
    setForm({
      display_name: memory.display_name ?? "",
      role: memory.role ?? "",
      aliases: list(memory.aliases),
      emails: list(memory.emails),
      phones: list(memory.phones),
      preferences: memory.preferences ?? "",
      never_do: memory.never_do ?? "",
      notes: memory.notes ?? "",
    });
  }, [memory]);

  const save = useMutation({
    mutationFn: () =>
      base44.entities.Memory.update(memory.id, {
        display_name: form.display_name.trim() || "Owner",
        role: form.role.trim(),
        aliases: toArray(form.aliases),
        emails: toArray(form.emails),
        phones: toArray(form.phones),
        preferences: form.preferences,
        never_do: form.never_do,
        notes: form.notes,
      }),
    onSuccess: () => {
      toast.success(`${form.display_name || "Owner"} saved`);
      onChanged();
    },
    onError: () => toast.error("Could not save that memory"),
  });

  const remove = useMutation({
    mutationFn: () => base44.entities.Memory.delete(memory.id),
    onSuccess: () => {
      toast.success("Memory removed");
      onChanged();
    },
  });

  if (!form) return null;

  const set = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));

  return (
    <div className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="grid h-10 w-10 place-items-center rounded-full bg-primary/15 font-display text-[15px] text-primary ring-1 ring-primary/30">
          {(form.display_name || "?").slice(0, 2).toUpperCase()}
        </div>
        <button
          type="button"
          onClick={() => remove.mutate()}
          aria-label={`Remove ${form.display_name}`}
          className="rounded-md p-1 text-muted-foreground/60 transition-colors hover:bg-white/5 hover:text-destructive"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mt-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor={`name-${memory.id}`}>Name</Label>
            <Input id={`name-${memory.id}`} value={form.display_name} onChange={set("display_name")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`role-${memory.id}`}>Role</Label>
            <Input id={`role-${memory.id}`} value={form.role} onChange={set("role")} />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`emails-${memory.id}`}>Emails she should recognise</Label>
          <Input id={`emails-${memory.id}`} value={form.emails} onChange={set("emails")} placeholder="chris@example.com, chris@work.com" />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`phones-${memory.id}`}>Phone numbers</Label>
          <Input id={`phones-${memory.id}`} value={form.phones} onChange={set("phones")} placeholder="+1 555 0100" />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`aliases-${memory.id}`}>Other names</Label>
          <Input id={`aliases-${memory.id}`} value={form.aliases} onChange={set("aliases")} placeholder="Chris, CJ" />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`prefs-${memory.id}`}>How to speak to them</Label>
          <Textarea id={`prefs-${memory.id}`} value={form.preferences} onChange={set("preferences")} rows={3} className="text-[12.5px]" />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`never-${memory.id}`}>Never do</Label>
          <Textarea id={`never-${memory.id}`} value={form.never_do} onChange={set("never_do")} rows={2} className="text-[12.5px]" />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`notes-${memory.id}`}>Context to carry</Label>
          <Textarea id={`notes-${memory.id}`} value={form.notes} onChange={set("notes")} rows={2} className="text-[12.5px]" />
        </div>

        <Button
          size="sm"
          onClick={() => save.mutate()}
          disabled={save.isPending}
          className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
        >
          {save.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
          Save memory
        </Button>
      </div>
    </div>
  );
}