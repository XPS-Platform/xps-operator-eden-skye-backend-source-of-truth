import { useState } from "react";
import { Loader2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import Panel from "@/components/console/Panel";

export default function PendingSignIns({ signins, tenants, onPlace, busy }) {
  const [picks, setPicks] = useState({});

  return (
    <Panel title="Signed in, not placed" action={<span className="eyebrow">{signins.length}</span>}>
      <ul className="divide-y divide-border/60">
        {signins.map((entry) => (
          <li key={entry.id} className="flex flex-wrap items-center gap-2 px-5 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12.5px] text-foreground">{entry.display_name || entry.email}</p>
              <p className="truncate text-[11px] text-muted-foreground">{entry.email}</p>
            </div>
            <select
              value={picks[entry.id] ?? tenants[0]?.id ?? ""}
              onChange={(event) => setPicks((prev) => ({ ...prev, [entry.id]: event.target.value }))}
              aria-label={`Tenant for ${entry.email}`}
              className="h-8 rounded-md border border-input bg-transparent px-2 text-[12px] text-foreground"
            >
              {tenants.map((tenant) => (
                <option key={tenant.id} value={tenant.id} className="bg-card">
                  {tenant.name}
                </option>
              ))}
            </select>
            <Button
              size="sm"
              variant="outline"
              disabled={busy || !tenants.length}
              onClick={() => onPlace(entry, picks[entry.id] ?? tenants[0]?.id)}
              className="border-border/80"
            >
              {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <UserPlus className="mr-1.5 h-3.5 w-3.5" />}
              Place
            </Button>
          </li>
        ))}
        {!signins.length ? (
          <li className="px-5 py-4 text-[12px] text-muted-foreground">
            Everyone who has signed in is placed in a tenant.
          </li>
        ) : null}
      </ul>
    </Panel>
  );
}