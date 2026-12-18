import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Check, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export default function DoctrineSection({ entry, index, onChanged }) {
  const [form, setForm] = useState(null);

  useEffect(() => {
    setForm({ title: entry.title ?? "", section: entry.section ?? "", body: entry.body ?? "", order: entry.order ?? index + 1 });
  }, [entry, index]);

  const save = useMutation({
    mutationFn: () => base44.entities.Doctrine.update(entry.id, { ...form, order: Number(form.order) || index + 1 }),
    onSuccess: () => {
      toast.success("Standard saved");
      onChanged();
    },
    onError: () => toast.error("Could not save that section"),
  });

  const remove = useMutation({
    mutationFn: () => base44.entities.Doctrine.delete(entry.id),
    onSuccess: () => {
      toast.success("Section removed");
      onChanged();
    },
  });

  if (!form) return null;

  return (
    <section className="panel p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="grid gap-3 sm:grid-cols-[1fr_180px] sm:items-center flex-1">
          <Input
            value={form.title}
            onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
            className="border-transparent bg-transparent px-0 text-[15px] font-medium tracking-tight shadow-none focus-visible:ring-0"
            aria-label="Section title"
          />
          <Input
            value={form.section}
            onChange={(event) => setForm((prev) => ({ ...prev, section: event.target.value }))}
            className="h-8 border-border/60 text-[11.5px] text-muted-foreground"
            aria-label="Section grouping"
            placeholder="Grouping"
          />
        </div>
        <button
          type="button"
          onClick={() => remove.mutate()}
          aria-label={`Remove ${form.title}`}
          className="rounded-md p-1 text-muted-foreground/60 transition-colors hover:bg-white/5 hover:text-destructive"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>

      <Textarea
        value={form.body}
        onChange={(event) => setForm((prev) => ({ ...prev, body: event.target.value }))}
        rows={6}
        className="mt-3 text-[12.5px] leading-relaxed"
        aria-label="Standard"
      />

      <div className="mt-3 flex items-center justify-between gap-3">
        <span className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-muted-foreground">
          {form.body.trim() ? `${form.body.trim().split(/\s+/).length} words` : "empty"}
        </span>
        <Button size="sm" variant="outline" onClick={() => save.mutate()} disabled={save.isPending} className="border-border/80">
          {save.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Check className="mr-1.5 h-3.5 w-3.5" />}
          Save
        </Button>
      </div>
    </section>
  );
}