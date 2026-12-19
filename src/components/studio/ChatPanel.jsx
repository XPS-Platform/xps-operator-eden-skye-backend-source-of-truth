import { Lock, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { AGENT_STATUS, FIXTURE_NOTE, QUICK_COMMANDS } from "@/lib/studio/fixture";

const BUBBLE = {
  patch: "border-primary/35 bg-primary/[0.055] text-foreground",
  refused: "border-destructive/40 bg-destructive/[0.06] text-foreground",
  unknown: "border-border/70 bg-card text-foreground",
  note: "border-border/60 bg-card/60 text-foreground/90",
};

export default function ChatPanel({ messages, draft, onDraft, onSend }) {
  return (
    <section className="panel flex h-full min-h-[520px] flex-col overflow-hidden">
      <header className="flex items-start justify-between gap-3 border-b border-border/60 px-4 py-3.5">
        <div>
          <h2 className="text-[13px] font-medium tracking-tight">Studio chat</h2>
          <p className="mt-1 flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-muted-foreground">
            <Lock className="h-3 w-3" strokeWidth={1.8} />
            Agent · {AGENT_STATUS}
          </p>
        </div>
        <span className="rounded-md border border-border/60 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">
          Fixture
        </span>
      </header>

      <p className="border-b border-border/50 px-4 py-2 font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">
        {FIXTURE_NOTE}
      </p>

      <div className="flex-1 space-y-2.5 overflow-y-auto px-4 py-4">
        {messages.map((message) => (
          <div
            key={message.id}
            className={cn(
              "max-w-[92%] rounded-xl border px-3 py-2 text-[12.5px] leading-relaxed",
              message.from === "you" ? "ml-auto border-transparent bg-secondary text-secondary-foreground" : BUBBLE[message.kind] ?? BUBBLE.note,
            )}
          >
            {message.text}
          </div>
        ))}
      </div>

      <div className="border-t border-border/60 px-4 py-3">
        <div className="flex flex-wrap gap-1.5">
          {QUICK_COMMANDS.map((chip) => (
            <button
              key={chip.command}
              type="button"
              onClick={() => onSend(chip.command)}
              className="rounded-full border border-border/60 px-2.5 py-1 text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
            >
              {chip.label}
            </button>
          ))}
        </div>
        <form
          className="mt-3 flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            onSend(draft);
          }}
        >
          <Input
            value={draft}
            onChange={(event) => onDraft(event.target.value)}
            placeholder="feature the hero"
            aria-label="Studio command"
            className="h-9 bg-background/60"
          />
          <Button type="submit" size="icon" aria-label="Send command">
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </div>
    </section>
  );
}