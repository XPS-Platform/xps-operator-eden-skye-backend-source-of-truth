import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import PageHeader from "@/components/console/PageHeader";
import Panel from "@/components/console/Panel";
import BridgeCard from "@/components/connect/BridgeCard";
import TavusSetup from "@/components/connect/TavusSetup";
import McpCard from "@/components/connect/McpCard";
import ChannelsCard from "@/components/connect/ChannelsCard";
import ContactsCard from "@/components/connect/ContactsCard";
import SessionLauncher from "@/components/connect/SessionLauncher";
import { getBridgeStatus } from "@/lib/server-fns";
import { BRIDGE_TOOLS } from "@/lib/bridge-tools";

export const Route = createFileRoute("/_authed/connect")({
  head: () => ({ meta: [{ title: "Connect — Operator" }] }),
  component: ConnectPage,
});

function ConnectPage() {
  const [origin, setOrigin] = useState("");
  const status = useServerFn(getBridgeStatus);
  const { data: bridgeStatus } = useQuery({ queryKey: ["bridge-status"], queryFn: () => status({ data: {} }) });

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const bridgeEndpoint = origin ? `${origin}/api/public-routes/tavus-bridge` : "";
  const mcpEndpoint = origin ? `${origin}/api/mcp` : "";

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Connect"
        title="Two doors, one workspace."
        description="Tavus calls the bridge for her live voice sessions. MCP clients use the same data from a chat window. Both run as you, and both land in the activity log."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <BridgeCard endpoint={bridgeEndpoint} status={bridgeStatus} />
        <Panel title="Live session" action={<span className="eyebrow">tavus</span>}>
          <SessionLauncher configured={Boolean(bridgeStatus?.tavusConfigured)} />
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <TavusSetup endpoint={bridgeEndpoint} status={bridgeStatus} />

        <div className="space-y-4">
          <ChannelsCard />
          <ContactsCard />
          <McpCard endpoint={mcpEndpoint} />
          <Panel title="What the bridge exposes" action={<span className="eyebrow">{BRIDGE_TOOLS.length} tools</span>}>
            <ul className="divide-y divide-border/60">
              {BRIDGE_TOOLS.map((tool) => (
                <li key={tool.name} className="px-5 py-2.5">
                  <p className="flex items-center gap-2 font-mono text-[11px] text-foreground">
                    {tool.name}
                    <span className="font-mono text-[8.5px] uppercase tracking-[0.12em] text-muted-foreground">{tool.kind}</span>
                  </p>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}