import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const split = (value) => (Array.isArray(value) ? value : []);

export default function OwnerCard({ memory, onChanged }) {
  const [form, setForm] = useState(null);
  const [draftEmail, setDraftEmail] = useState("");

  useEffect(() => {
    setForm({
      display_name: memory.display_name ?? "",
      role: memory.role ?? "",
      aliases: (memory.aliases ?? []).join(", "),
      emails: split(memory.emails),
      phones: (memory.phones ?? []).join(", "),
      preferences: memory.preferences ?? "",
      never_do: memory.never_do ?? "",
      notes: memory.notes ?? "",
    });
    setDraftEmail("");
  }, [memory]);

  const save = useMutation({
    mutationFn: () =>
      base44.entities.Memory.update(memory.id, {
        display_name: form.display_name.trim() || "Owner",
        role: form.role.trim(),
        aliases: form.aliases.split(",").map((item) => item.trim()).filter(Boolean),
        emails: form.emails,
        phones: form.phones.split(",").map((item) => item.trim()).filter(Boolean),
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

  const addEmail = () => {
    const value = draftEmail.trim().toLowerCase();
    if (!value) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      toast.error("That does not look like an email address");
      return;
    }
    if (form.emails.includes(value)) {
      toast.error("That address is already on the list");
      return;
    }
    setForm((prev) => ({ ...prev, emails: [...prev.emails, value] }));
    setDraftEmail("");
  };

  const dropEmail = (value) => setForm((prev) => ({ ...prev, emails: prev.emails.filter((item) => item !== value) }));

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

        <div className="space-y-2">
          <Label htmlFor={`email-${memory.id}`}>Addresses she recognises</Label>
          <div className="flex flex-wrap gap-1.5">
            {form.emails.map((email) => (
              <span
                key={email}
                className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/[0.08] py-1 pl-2.5 pr-1.5 font-mono text-[10.5px] text-primary"
              >
                {email}
                <button
                  type="button"
                  onClick={() => dropEmail(email)}
                  aria-label={`Remove ${email}`}
                  className="rounded-full p-0.5 transition-colors hover:bg-primary/20"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            ))}
            {!form.emails.length ? (
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-amber-300">none yet</span>
            ) : null}
          </div>
          <div className="flex gap-2">
            <Input
              id={`email-${memory.id}`}
              value={draftEmail}
              onChange={(event) => setDraftEmail(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addEmail();
                }
              }}
              placeholder="another@address.com"
              className="h-8 text-[12.5px]"
            />
            <Button size="sm" variant="outline" onClick={addEmail} className="shrink-0 border-border/80">
              <Plus className="mr-1 h-3.5 w-3.5" /> Add
            </Button>
          </div>
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            Any of these signs her in as {form.display_name || "this owner"}. Everyone else who signs in is placed on the Tenants
            page.
          </p>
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