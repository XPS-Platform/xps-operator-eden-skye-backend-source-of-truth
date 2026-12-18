import { Switch } from "@/components/ui/switch";
import { BRIDGE_TOOLS, BRIDGE_TOOL_NAMES } from "@/lib/bridge-tools";

export default function ToolAccess({ profile, onSave, saving }) {
  const enabled = profile.enabled_tools?.length ? profile.enabled_tools : BRIDGE_TOOL_NAMES;

  const toggle = (name) => {
    const next = enabled.includes(name) ? enabled.filter((item) => item !== name) : [...enabled, name];
    onSave(next.length === BRIDGE_TOOL_NAMES.length ? [] : next);
  };

  return (
    <ul className="divide-y divide-border/60">
      {BRIDGE_TOOLS.map((tool) => (
        <li key={tool.name} className="flex items-start justify-between gap-4 px-5 py-3.5">
          <div className="min-w-0">
            <p className="flex items-center gap-2 font-mono text-[11.5px] text-foreground">
              {tool.name}
              <span
                className={`rounded-full border px-1.5 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.12em] ${
                  tool.kind === "write" ? "border-amber-400/35 text-amber-300" : "border-border/80 text-muted-foreground"
                }`}
              >
                {tool.kind}
              </span>
            </p>
            <p className="mt-1 text-[12px] leading-snug text-muted-foreground">{tool.description}</p>
          </div>
          <Switch
            checked={enabled.includes(tool.name)}
            onCheckedChange={() => toggle(tool.name)}
            disabled={saving}
            aria-label={`Allow ${tool.name}`}
          />
        </li>
      ))}
    </ul>
  );
}