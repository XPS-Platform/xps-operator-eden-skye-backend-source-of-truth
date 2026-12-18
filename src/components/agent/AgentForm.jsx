import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const AUTONOMY = [
  { value: "suggest", label: "Suggest", hint: "Reads only. She can look, never change." },
  { value: "act", label: "Act", hint: "Reads, and saves templates or app notes." },
  { value: "full", label: "Full", hint: "Everything Act allows, without checking in." },
];

export default function AgentForm({ profile, onSaved }) {
  const [form, setForm] = useState({
    name: "",
    role: "",
    initials: "",
    greeting: "",
    system_instructions: "",
    autonomy_level: "act",
    tavus_persona_id: "",
    tavus_replica_id: "",
  });

  useEffect(() => {
    if (!profile) return;
    setForm({
      name: profile.name ?? "",
      role: profile.role ?? "",
      initials: profile.initials ?? "",
      greeting: profile.greeting ?? "",
      system_instructions: profile.system_instructions ?? "",
      autonomy_level: profile.autonomy_level ?? "act",
      tavus_persona_id: profile.tavus_persona_id ?? "",
      tavus_replica_id: profile.tavus_replica_id ?? "",
    });
  }, [profile]);

  const set = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));

  const save = useMutation({
    mutationFn: () => base44.entities.AgentProfile.update(profile.id, { ...form, name: form.name.trim() || "Operator" }),
    onSuccess: () => {
      toast.success("Her profile is saved");
      onSaved();
    },
    onError: () => toast.error("Could not save her profile"),
  });

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="agent-name">Name</Label>
          <Input id="agent-name" value={form.name} onChange={set("name")} placeholder="Ava" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="agent-initials">Monogram</Label>
          <Input id="agent-initials" value={form.initials} onChange={set("initials")} placeholder="AV" maxLength={3} />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="agent-role">Role</Label>
        <Input id="agent-role" value={form.role} onChange={set("role")} placeholder="Chief of staff" />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="agent-greeting">How she opens a session</Label>
        <Input id="agent-greeting" value={form.greeting} onChange={set("greeting")} placeholder="What are we moving today?" />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="agent-instructions">Standing instructions</Label>
        <Textarea
          id="agent-instructions"
          value={form.system_instructions}
          onChange={set("system_instructions")}
          rows={8}
          className="text-[13px] leading-relaxed"
          placeholder="Who she works for, how she speaks, what she never does without asking."
        />
      </div>

      <div>
        <p className="eyebrow mb-2">Autonomy</p>
        <div className="grid gap-2 sm:grid-cols-3">
          {AUTONOMY.map((option) => {
            const active = form.autonomy_level === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, autonomy_level: option.value }))}
                className={`rounded-xl border p-3 text-left transition-colors ${
                  active ? "border-primary/50 bg-primary/10" : "border-border/80 hover:border-border"
                }`}
              >
                <span className={`block text-[13px] font-medium ${active ? "text-primary" : "text-foreground"}`}>{option.label}</span>
                <span className="mt-1 block text-[11.5px] leading-snug text-muted-foreground">{option.hint}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="agent-persona">Tavus persona id</Label>
          <Input id="agent-persona" value={form.tavus_persona_id} onChange={set("tavus_persona_id")} placeholder="p…" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="agent-replica">Tavus replica id</Label>
          <Input id="agent-replica" value={form.tavus_replica_id} onChange={set("tavus_replica_id")} placeholder="r…" />
        </div>
      </div>

      <Button onClick={() => save.mutate()} disabled={save.isPending} className="bg-primary text-primary-foreground hover:bg-primary/90">
        {save.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
        Save profile
      </Button>
    </div>
  );
}