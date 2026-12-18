import Panel from "@/components/console/Panel";

const STEPS = [
  "Create or open her persona in Tavus, then paste the persona id and replica id on her profile page here.",
  "In the Tavus persona, add a tool whose endpoint is the bridge URL above and whose header is x-bridge-secret with the passphrase you set.",
  "Give the tool the name and parameters from the list below — the bridge accepts any of them and answers with JSON.",
  "Open a conversation and say “load your brief”. She should call get_agent_brief and read back her instructions.",
];

export default function TavusSetup({ endpoint, status }) {
  return (
    <Panel title="Wire it into Tavus" action={<span className="eyebrow">4 steps</span>}>
      <ol className="divide-y divide-border/60">
        {STEPS.map((step, index) => (
          <li key={step} className="flex gap-3 px-5 py-3.5">
            <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border border-primary/35 bg-primary/10 font-mono text-[10px] text-primary">
              {index + 1}
            </span>
            <p className="text-[12.5px] leading-relaxed text-muted-foreground">{step}</p>
          </li>
        ))}
      </ol>
      <div className="border-t border-border/60 p-5">
        <p className="eyebrow mb-2">What she sends</p>
        <pre className="overflow-x-auto rounded-xl border border-border/70 bg-background/60 p-3 font-mono text-[11px] leading-relaxed text-foreground/85">
{`POST ${endpoint || "<bridge url>"}
x-bridge-secret: <your passphrase>
content-type: application/json

{ "tool": "search_templates",
  "arguments": { "query": "renewal" } }`}
        </pre>
        {status && !status.tavusConfigured ? (
          <p className="mt-3 text-[11.5px] text-amber-300">
            Add a Tavus API key to launch a live session from here. The bridge works without it.
          </p>
        ) : null}
      </div>
    </Panel>
  );
}