import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import Panel from "@/components/console/Panel";
import { syncDirectoryContacts } from "@/lib/server-fns";

export default function ContactsCard() {
  const sync = useServerFn(syncDirectoryContacts);
  const [state, setState] = useState({ status: "idle" });

  const run = async () => {
    setState({ status: "running" });
    try {
      setState({ status: "done", result: await sync({ data: {} }) });
    } catch (error) {
      setState({ status: "error", message: error?.message || "The sync failed" });
    }
  };

  const busy = state.status === "running";

  return (
    <Panel title="Google Contacts" action={<span className="eyebrow">directory</span>}>
      <div className="space-y-3 px-5 py-4">
        <p className="text-sm text-muted-foreground">
          Copies the team directory and the company's reach addresses into her Google Contacts. Anyone already there is left
          untouched, so it is safe to run again.
        </p>
        {state.status === "done" && (
          <p className="font-mono text-[11px] text-muted-foreground">
            {state.result.created} added · {state.result.skipped} already there
            {state.result.failed ? ` · ${state.result.failed} failed` : ""}
          </p>
        )}
        {state.status === "error" && <p className="text-xs text-destructive">{state.message}</p>}
        <Button size="sm" onClick={run} disabled={busy}>
          {busy ? "Syncing…" : "Sync to Contacts"}
        </Button>
      </div>
    </Panel>
  );
}