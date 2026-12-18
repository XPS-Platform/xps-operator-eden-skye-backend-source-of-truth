import { Check, Minus } from "lucide-react";
import Panel from "@/components/console/Panel";

const KIND_TONE = {
  read: "border-border/80 text-muted-foreground",
  write: "border-primary/35 text-primary",
  delete: "border-destructive/40 text-destructive",
};

export default function AccessManifest({ access }) {
  const kinds = access?.kinds ?? [];
  const google = access?.google ?? [];
  const total = access?.tool_count ?? 0;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        {kinds.map((group) => (
          <Panel key={group.kind} title={group.label} action={<span className="eyebrow">{group.tools.length}</span>}>
            <ul className="divide-y divide-border/60">
              {group.tools.map((tool) => (
                <li key={tool.name} className="px-5 py-2.5">
                  <p className="font-mono text-[11.5px] text-foreground">{tool.name}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{tool.description}</p>
                </li>
              ))}
              {!group.tools.length ? (
                <li className="px-5 py-3 text-[11.5px] text-muted-foreground">Nothing here yet.</li>
              ) : null}
            </ul>
          </Panel>
        ))}
        <p className="px-1 font-mono text-[9.5px] uppercase tracking-[0.16em] text-muted-foreground">
          {total} bridge tools in total
        </p>
      </div>

      <Panel title="Google" action={<span className="eyebrow">accounts</span>}>
        <ul className="divide-y divide-border/60">
          {google.map((surface) => (
            <li key={surface.name} className="flex items-start gap-3 px-5 py-3">
              <span
                className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border ${
                  surface.connected ? "border-primary/40 bg-primary/12 text-primary" : "border-border/80 text-muted-foreground/60"
                }`}
              >
                {surface.connected ? <Check className="h-3 w-3" /> : <Minus className="h-3 w-3" />}
              </span>
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 text-[13px] text-foreground">
                  {surface.name}
                  {surface.account ? (
                    <span className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-muted-foreground">{surface.account}</span>
                  ) : null}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{surface.note}</p>
                {surface.connected && surface.abilities.length ? (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {surface.abilities.map((ability) => (
                      <span
                        key={ability}
                        className="rounded-full border border-primary/30 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-primary"
                      >
                        {ability}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}