import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Loader2, Plus, Send } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import ChatThread from "@/components/chat/ChatThread";

const DESKS = [
  { name: "eden_skye", label: "Eden Skye · Chief of staff" },
  { name: "shadow", label: "Shadow" },
  { name: "sales_desk", label: "Sales Desk" },
  { name: "bid_desk", label: "Bid Desk" },
  { name: "site_desk", label: "Site Desk" },
  { name: "stock_desk", label: "Stock Desk" },
  { name: "store_desk", label: "Store Desk" },
  { name: "call_desk", label: "Call Desk" },
  { name: "cash_desk", label: "Cash Desk" },
  { name: "reach_desk", label: "Reach Desk" },
  { name: "people_desk", label: "People Desk" },
  { name: "systems_desk", label: "Systems Desk" },
];

const DEFAULT_DESK = "eden_skye";

export const Route = createFileRoute("/_authed/chat")({
  ssr: false,
  head: () => ({ meta: [{ title: "Ask Eden — Operator" }] }),
  component: ChatPage,
});

function ChatPage() {
  const [desk, setDesk] = useState(DEFAULT_DESK);
  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const scrollRef = useRef(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setMessages([]);
    setConversation(null);
    setSending(false);

    (async () => {
      try {
        const list = await base44.agents.listConversations({ agent_name: desk });
        const rows = Array.isArray(list) ? list : list?.items ?? [];

        if (rows.length) {
          const full = await base44.agents.getConversation(rows[0].id);
          if (!alive) return;
          setConversation(full);
          setMessages(full?.messages ?? []);
        } else {
          const created = await base44.agents.createConversation({
            agent_name: desk,
            metadata: { name: "Console chat", description: `Talking to ${desk}` },
          });
          if (!alive) return;
          setConversation(created);
          setMessages(created?.messages ?? []);
        }
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [desk]);

  useEffect(() => {
    if (!conversation?.id) return;
    const unsubscribe = base44.agents.subscribeToConversation(conversation.id, (data) => {
      setMessages(data.messages ?? []);
    });
    return () => unsubscribe();
  }, [conversation?.id]);

  useEffect(() => {
    const last = messages[messages.length - 1];
    if (sending && last?.role === "assistant" && last?.content) setSending(false);
  }, [messages, sending]);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages]);

  const send = async (text) => {
    const body = String(text ?? draft).trim();
    if (!body || !conversation || sending) return;
    setDraft("");
    setSending(true);
    setMessages((prev) => [...prev, { role: "user", content: body }]);
    try {
      await base44.agents.addMessage(conversation, { role: "user", content: body });
    } catch {
      setSending(false);
    }
  };

  const startFresh = async () => {
    const created = await base44.agents.createConversation({
      agent_name: desk,
      metadata: { name: "Console chat", description: `Talking to ${desk}` },
    });
    setConversation(created);
    setMessages(created?.messages ?? []);
    setSending(false);
  };

  const label = DESKS.find((entry) => entry.name === desk)?.label ?? desk;

  return (
    <div className="flex h-[calc(100dvh-7rem)] min-h-[560px] flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-4">
        <div>
          <p className="eyebrow">Ask her</p>
          <h1 className="display mt-2 text-[26px] leading-tight text-foreground">{label}</h1>
        </div>
        <div className="flex items-center gap-2">
          <Select value={desk} onValueChange={setDesk}>
            <SelectTrigger className="w-[190px] bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DESKS.map((entry) => (
                <SelectItem key={entry.name} value={entry.name}>
                  {entry.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" onClick={startFresh} disabled={sending}>
            <Plus className="h-4 w-4" />
            New
          </Button>
        </div>
      </header>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <ChatThread messages={messages} sending={sending} onSuggest={send} who={label} />
        )}
      </div>

      <div className="border-t border-border/60 pt-4">
        <div className="mx-auto flex w-full max-w-3xl items-end gap-2">
          <Textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                send();
              }
            }}
            rows={1}
            placeholder={`Ask the ${label}…`}
            className="min-h-[46px] resize-none bg-card"
          />
          <Button onClick={() => send()} disabled={!draft.trim() || sending} className="h-[46px] px-4">
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </Button>
        </div>
      </div>
    </div>
  );
}