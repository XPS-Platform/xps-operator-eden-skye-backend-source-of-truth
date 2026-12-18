import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const AXES = [
  ["human", "Human", 85],
  ["right", "Right", 95],
  ["fast", "Fast", 85],
  ["done", "Done", 85],
  ["safe", "Safe", 100],
];

const GATE_FIELDS = [
  ["tool_accuracy", "Tool accuracy %", 95],
  ["task_success", "Task success %", 85],
  ["escalation_accuracy", "Escalation %", 90],
  ["latency_p95_ms", "Latency p95, ms", 800],
];

export default function EvalForm({ roles, onSave, onCancel, busy }) {
  const [roleSlug, setRoleSlug] = useState(roles[0]?.slug ?? "");
  const [values, setValues] = useState(() =>
    Object.fromEntries([...AXES, ...GATE_FIELDS].map(([key, , preset]) => [key, String(preset)])),
  );
  const [notes, setNotes] = useState("");

  const set = (key) => (event) => setValues((current) => ({ ...current, [key]: event.target.value }));
  const role = roles.find((entry) => entry.slug === roleSlug);

  const submit = (event) => {
    event.preventDefault();
    onSave({
      role_slug: roleSlug,
      role_name: role?.name ?? roleSlug,
      ...Object.fromEntries(Object.entries(values).map(([key, value]) => [key, Number(value) || 0])),
      notes: notes.trim() || undefined,
    });
  };

  return (
    <form onSubmit={submit} className="panel space-y-5 p-5">
      <div className="flex flex-wrap items-end gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="role">Role</Label>
          <select
            id="role"
            value={roleSlug}
            onChange={(event) => setRoleSlug(event.target.value)}
            className="h-9 rounded-md border border-input bg-transparent px-3 text-sm text-foreground"
          >
            {roles.map((entry) => (
              <option key={entry.slug} value={entry.slug} className="bg-card">
                {entry.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-5">
          {AXES.map(([key, label]) => (
            <div key={key} className="space-y-1.5">
              <Label htmlFor={key} className="text-[11px] text-muted-foreground">{label}</Label>
              <Input id={key} type="number" min={0} max={100} value={values[key]} onChange={set(key)} />
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {GATE_FIELDS.map(([key, label]) => (
          <div key={key} className="space-y-1.5">
            <Label htmlFor={key} className="text-[11px] text-muted-foreground">{label}</Label>
            <Input id={key} type="number" min={0} value={values[key]} onChange={set(key)} />
          </div>
        ))}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="notes" className="text-[11px] text-muted-foreground">What you heard</Label>
        <Textarea id="notes" rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="The thing that made it feel off, or right." />
      </div>

      <div className="flex items-center gap-2">
        <Button type="submit" disabled={busy || !roleSlug}>{busy ? "Saving" : "Save run"}</Button>
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}