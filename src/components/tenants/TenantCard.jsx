import { useState } from "react";
import { Loader2, Plus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const ROLES = ["owner", "admin", "member", "guest"];

export default function TenantCard({ tenant, members, onAddMember, onRemoveMember, busy }) {
  const [form, setForm] = useState({ display_name: "", emails: "", role: "member" });
  const [adding, setAdding] = useState(false);

  const submit = async () => {
    if (!form.display_name.trim()) {
      toast.error("A name is needed");
      return;
    }
    setAdding(true);
    try {
      await onAddMember({
        display_name: form.display_name.trim(),
        emails: form.emails.split(",").map((value) => value.trim()).filter(Boolean),
        role: form.role,
        tenant_id: tenant.id,
        status: "active",
      });
      setForm({ display_name: "", emails: "", role: "member" });
    } finally {
      setAdding(false);
    }
  };

  return (
    <article className="panel">
      <div className="flex items-start justify-between gap-3 border-b border-border/60 px-5 py-4">
        <div className="min-w-0">
          <h3 className="truncate text-[15px] font-medium tracking-tight text-foreground">{tenant.name}</h3>
          <p className="mt-0.5 font-mono text-[9.5px] uppercase tracking-[0.16em] text-muted-foreground">
            {tenant.plan || "no plan"} · {(tenant.domains ?? []).join(", ") || "no domain"}
          </p>
        </div>
        <span
          className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] ${
            tenant.status === "active"
              ? "border-primary/35 text-primary"
              : tenant.status === "trial"
                ? "border-amber-400/35 text-amber-300"
                : "border-border/80 text-muted-foreground"
          }`}
        >
          {tenant.status || "active"}
        </span>
      </div>

      {tenant.notes ? (
        <p className="border-b border-border/60 px-5 py-3 text-[12px] leading-relaxed text-muted-foreground">{tenant.notes}</p>
      ) : null}

      <ul className="divide-y divide-border/60">
        {members.map((member) => (
          <li key={member.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-[12.5px] text-foreground">{member.display_name}</p>
              <p className="truncate text-[11px] text-muted-foreground">{(member.emails ?? []).join(", ") || "no email"}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">{member.role}</span>
              <button
                type="button"
                onClick={() => onRemoveMember(member)}
                aria-label={`Remove ${member.display_name}`}
                className="rounded-md p-1 text-muted-foreground/60 transition-colors hover:bg-white/5 hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </li>
        ))}
        {!members.length ? (
          <li className="flex items-center gap-2 px-5 py-3 text-[12px] text-muted-foreground">
            <Users className="h-3.5 w-3.5" /> Nobody in this tenant yet.
          </li>
        ) : null}
      </ul>

      <div className="space-y-2 border-t border-border/60 px-5 py-4">
        <div className="grid gap-2 sm:grid-cols-[1fr_1.2fr_auto]">
          <Input
            value={form.display_name}
            onChange={(event) => setForm((prev) => ({ ...prev, display_name: event.target.value }))}
            placeholder="Name"
            className="h-8 text-[12.5px]"
            aria-label="Member name"
          />
          <Input
            value={form.emails}
            onChange={(event) => setForm((prev) => ({ ...prev, emails: event.target.value }))}
            placeholder="email@client.com, second@client.com"
            className="h-8 text-[12.5px]"
            aria-label="Member emails"
          />
          <select
            value={form.role}
            onChange={(event) => setForm((prev) => ({ ...prev, role: event.target.value }))}
            aria-label="Member role"
            className="h-8 rounded-md border border-input bg-transparent px-2 text-[12px] text-foreground"
          >
            {ROLES.map((role) => (
              <option key={role} value={role} className="bg-card">
                {role}
              </option>
            ))}
          </select>
        </div>
        <Button size="sm" variant="outline" onClick={submit} disabled={adding || busy} className="w-full border-border/80">
          {adding ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Plus className="mr-1.5 h-3.5 w-3.5" />}
          Add to {tenant.name}
        </Button>
      </div>
    </article>
  );
}