import { useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Monitor, MessageSquare } from "lucide-react";
import { cn } from "@/lib/utils";
import PageHeader from "@/components/console/PageHeader";
import ChatPanel from "@/components/studio/ChatPanel";
import StudioCanvas from "@/components/studio/StudioCanvas";
import Inspector from "@/components/studio/Inspector";
import ChangeReview from "@/components/studio/ChangeReview";
import { createSampleDocument } from "@/lib/studio/schema";
import { applyPatch, describePatch } from "@/lib/studio/patches";
import { respondToCommand } from "@/lib/studio/fixture";

export const Route = createFileRoute("/_authed/studio")({
  head: () => ({ meta: [{ title: "Studio — Operator" }] }),
  component: StudioPage,
});

const INTRO = {
  from: "studio",
  kind: "note",
  text:
    "Studio template, schema v1. I change layout only through typed patches: prominence, spacing, card order and mobile order. The agent connection is not wired — this is a local fixture, so commands are matched on this device.",
};

function StudioPage() {
  const [doc, setDoc] = useState(createSampleDocument);
  const [history, setHistory] = useState([]);
  const [pending, setPending] = useState(null);
  const [selection, setSelection] = useState({ section: "hero", card: null });
  const [device, setDevice] = useState("desktop");
  const [pane, setPane] = useState("chat");
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState([{ id: "m0", ...INTRO }]);
  const seq = useRef(1);

  const say = (message) => setMessages((prev) => [...prev, { id: `m${seq.current++}`, ...message }]);

  const propose = (patch) => {
    const result = applyPatch(doc, patch);
    if (!result.ok) {
      say({ from: "studio", kind: "refused", text: result.error });
      return false;
    }
    setPending({ patch, before: doc, after: result.doc, meta: describePatch(doc, patch) });
    return true;
  };

  const send = (text) => {
    const value = String(text || "").trim();
    if (!value) return;
    say({ from: "you", kind: "note", text: value });
    const result = respondToCommand(doc, value);
    say({ from: "studio", kind: result.kind, text: result.reply });
    if (result.kind === "patch") propose(result.patch);
    setDraft("");
  };

  const proposeFromCanvas = (patch) => {
    if (propose(patch)) {
      const meta = describePatch(doc, patch);
      say({ from: "studio", kind: "patch", text: `Queued from the canvas: ${meta.label.toLowerCase()} on ${meta.target}.` });
    }
  };

  const apply = () => {
    if (!pending) return;
    setHistory((prev) => [...prev, { id: `h${seq.current++}`, patch: pending.patch, meta: pending.meta, before: pending.before }]);
    setDoc(pending.after);
    setPending(null);
  };

  const discard = () => {
    setPending(null);
    say({ from: "studio", kind: "note", text: "Discarded. The canvas is unchanged." });
  };

  const revert = (index) => {
    const entry = history[index];
    if (!entry) return;
    setDoc(entry.before);
    setHistory((prev) => prev.slice(0, index));
    setPending(null);
    say({ from: "studio", kind: "note", text: `Reverted: ${entry.meta.label.toLowerCase()} on ${entry.meta.target}.` });
  };

  return (
    <>
      <PageHeader
        eyebrow="Studio template · private branch"
        title="Chat-driven visual editor"
        description="A versioned screen schema, a deterministic renderer, and one gate for every change: typed patch, before and after, then apply or undo."
      />

      <div className="mt-5 flex items-center gap-1 rounded-lg border border-border/60 p-0.5 lg:hidden" aria-label="Studio panes">
        {[
          { key: "chat", label: "Chat", Icon: MessageSquare },
          { key: "canvas", label: "Canvas", Icon: Monitor },
        ].map(({ key, label, Icon }) => (
          <button
            key={key}
            type="button"
            aria-pressed={pane === key}
            onClick={() => setPane(key)}
            className={cn(
              "flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] transition-colors",
              pane === key ? "bg-primary/12 text-foreground" : "text-muted-foreground",
            )}
          >
            <Icon className="h-3.5 w-3.5" strokeWidth={1.8} />
            {label}
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:mt-6 lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start">
        <div className={cn("min-h-[520px]", pane === "chat" ? "block" : "hidden", "lg:block")}>
          <ChatPanel messages={messages} draft={draft} onDraft={setDraft} onSend={send} />
        </div>

        <div className={cn("space-y-4", pane === "canvas" ? "block" : "hidden", "lg:block")}>
          <Inspector doc={doc} selection={selection} onPropose={proposeFromCanvas} />
          <StudioCanvas
            doc={pending ? pending.after : doc}
            previewing={Boolean(pending)}
            device={device}
            onDevice={setDevice}
            selection={selection}
            onSelect={setSelection}
          />
          <ChangeReview
            pending={pending}
            history={history}
            onApply={apply}
            onDiscard={discard}
            onRevert={revert}
          />
        </div>
      </div>
    </>
  );
}