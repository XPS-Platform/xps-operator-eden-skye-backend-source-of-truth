import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export default function SkillList({ skills, onChanged }) {
  const [name, setName] = useState("");
  const [instructions, setInstructions] = useState("");

  const add = useMutation({
    mutationFn: () => base44.entities.Skill.create({ name: name.trim(), instructions: instructions.trim(), enabled: true }),
    onSuccess: () => {
      setName("");
      setInstructions("");
      toast.success("Skill added");
      onChanged();
    },
    onError: () => toast.error("Could not add that skill"),
  });

  const remove = useMutation({
    mutationFn: (id) => base44.entities.Skill.delete(id),
    onSuccess: () => {
      toast.success("Skill removed");
      onChanged();
    },
  });

  return (
    <div className="p-5">
      {skills?.length ? (
        <ul className="space-y-3">
          {skills.map((skill) => (
            <li key={skill.id} className="flex items-start justify-between gap-3 border-b border-border/60 pb-3 last:border-0 last:pb-0">
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-foreground">{skill.name}</p>
                {skill.instructions ? (
                  <p className="mt-1 line-clamp-2 text-[11.5px] leading-snug text-muted-foreground">{skill.instructions}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => remove.mutate(skill.id)}
                aria-label={`Remove ${skill.name}`}
                className="rounded-md p-1 text-muted-foreground/60 transition-colors hover:bg-white/5 hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[12.5px] text-muted-foreground">No skills yet. Add the first thing she should be good at.</p>
      )}

      <div className="mt-5 space-y-2 rounded-xl border border-border/70 bg-background/40 p-3">
        <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Skill name — e.g. Write a renewal note" className="h-8 text-[12.5px]" />
        <Textarea
          value={instructions}
          onChange={(event) => setInstructions(event.target.value)}
          rows={3}
          placeholder="How she should do it, step by step."
          className="text-[12.5px]"
        />
        <Button
          size="sm"
          onClick={() => add.mutate()}
          disabled={!name.trim() || add.isPending}
          className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
        >
          {add.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Plus className="mr-1.5 h-3.5 w-3.5" />}
          Add skill
        </Button>
      </div>
    </div>
  );
}