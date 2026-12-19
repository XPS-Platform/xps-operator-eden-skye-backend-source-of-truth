import { useMemo, useState } from "react";
import { Copy, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export default function PromptDetail({ prompt, members, open, onOpenChange, onAssign }) {
  const [values, setValues] = useState({});
  const [assignee, setAssignee] = useState("");

  const filled = useMemo(() => {
    if (!prompt) return "";
    return String(prompt.prompt ?? "").replace(/\{\{([A-Z0-9_]+)\}\}/g, (match, key) =>
      values[key]?.trim() ? values[key].trim() : match,
    );
  }, [prompt, values]);

  if (!prompt) return null;
  const variables = (prompt.variables ?? []).map((v) => String(v).replace(/[{}]/g, ""));

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(filled);
      toast.success("Brief copied");
    } catch {
      toast.error("Could not copy");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <p className="eyebrow">{prompt.prompt_id} · {prompt.category_name}</p>
          <DialogTitle className="display text-[22px]">{prompt.title}</DialogTitle>
          <p className="text-[12.5px] text-muted-foreground">Role: {prompt.role}</p>
        </DialogHeader>

        {variables.length ? (
          <div className="space-y-2">
            <p className="eyebrow">Fill the variables</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {variables.map((name) => (
                <label key={name} className="flex flex-col gap-1">
                  <span className="text-[11px] text-muted-foreground">{name}</span>
                  <input
                    value={values[name] ?? ""}
                    onChange={(event) => setValues((prev) => ({ ...prev, [name]: event.target.value }))}
                    className="h-9 rounded-md border border-input bg-transparent px-3 text-[13px] text-foreground outline-none focus:border-primary/60"
                  />
                </label>
              ))}
            </div>
          </div>
        ) : null}

        <pre className="max-h-[34vh] overflow-y-auto whitespace-pre-wrap rounded-xl border border-border/70 bg-background/60 p-4 text-[12px] leading-relaxed text-foreground/90">
          {filled}
        </pre>

        {prompt.expected_output ? (
          <div>
            <p className="eyebrow">Expected output</p>
            <p className="mt-1 whitespace-pre-wrap text-[12px] leading-relaxed text-muted-foreground">{prompt.expected_output}</p>
          </div>
        ) : null}
        {prompt.validation ? (
          <div>
            <p className="eyebrow">Validation</p>
            <p className="mt-1 whitespace-pre-wrap text-[12px] leading-relaxed text-muted-foreground">{prompt.validation}</p>
          </div>
        ) : null}

        <div className="flex flex-col gap-2 border-t border-border/60 pt-4 sm:flex-row sm:items-center">
          <Button onClick={copy}><Copy className="h-4 w-4" /> Copy brief</Button>
          <div className="flex flex-1 items-center gap-2">
            <select
              value={assignee}
              onChange={(event) => setAssignee(event.target.value)}
              className="h-9 flex-1 rounded-md border border-input bg-transparent px-3 text-[13px] text-foreground outline-none focus:border-primary/60"
            >
              <option value="">Instruct a team member…</option>
              {members.map((member) => (
                <option key={member.slug} value={member.slug}>{member.name}</option>
              ))}
            </select>
            <Button
              variant="outline"
              disabled={!assignee}
              onClick={async () => {
                await onAssign(prompt, assignee);
                setAssignee("");
              }}
            >
              <UserPlus className="h-4 w-4" /> Assign
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}