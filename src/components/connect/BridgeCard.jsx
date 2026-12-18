import { ArrowLeftRight, KeyRound } from "lucide-react";
import CopyField from "@/components/connect/CopyField";
import Panel from "@/components/console/Panel";

export default function BridgeCard({ endpoint, status }) {
  return (
    <Panel title="Tavus bridge" action={<span className="eyebrow">inbound tool endpoint</span>}>
      <div className="space-y-4 p-5">
        <CopyField value={endpoint} />

        <div className="grid gap-2 sm:grid-cols-2">
          <div className="flex items-start gap-2.5 rounded-xl border border-border/70 bg-background/40 p-3">
            <KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <div>
              <p className="text-[12.5px] text-foreground">Shared passphrase</p>
              <p className={`mt-0.5 text-[11.5px] ${status?.bridgeConfigured ? "text-primary" : "text-amber-300"}`}>
                {status?.bridgeConfigured ? "Set — every call is verified" : "Not set yet"}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2.5 rounded-xl border border-border/70 bg-background/40 p-3">
            <ArrowLeftRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <div>
              <p className="text-[12.5px] text-foreground">Direction</p>
              <p className="mt-0.5 text-[11.5px] text-muted-foreground">She reads and writes; every call is logged</p>
            </div>
          </div>
        </div>

        <p className="text-[12px] leading-relaxed text-muted-foreground">
          She sends <code className="font-mono text-[11px] text-foreground/80">{"{ tool, arguments }"}</code> here and gets the
          result back. The passphrase travels in an <code className="font-mono text-[11px] text-foreground/80">x-bridge-secret</code>{" "}
          header, so nothing else can call it.
        </p>
      </div>
    </Panel>
  );
}