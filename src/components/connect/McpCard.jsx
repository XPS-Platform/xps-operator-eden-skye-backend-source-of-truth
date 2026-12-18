import CopyField from "@/components/connect/CopyField";
import Panel from "@/components/console/Panel";

const MCP_TOOLS = ["query_/create_/update_ templates, apps, skills, actions", "list_templates", "draft_template", "agent_brief"];

export default function McpCard({ endpoint }) {
  return (
    <Panel title="MCP server" action={<span className="eyebrow">for AI clients</span>}>
      <div className="space-y-4 p-5">
        <CopyField value={endpoint} />
        <div className="flex flex-wrap gap-1.5">
          {MCP_TOOLS.map((tool) => (
            <span
              key={tool}
              className="rounded-full border border-border/80 px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.1em] text-muted-foreground"
            >
              {tool}
            </span>
          ))}
        </div>
        <p className="text-[12px] leading-relaxed text-muted-foreground">
          The same workspace, exposed to Claude, ChatGPT or Cursor over MCP. Each client signs in as you and approves access, so it
          can only do what you can do. It goes live when you publish the app.
        </p>
      </div>
    </Panel>
  );
}