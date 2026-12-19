import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Loader2, Plus, Send } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import ChatThread from "@/components/chat/ChatThread";

const AGENT_NAME = "eden_skye";

export const Route = createFileRoute("/_authed/chat")({
  ssr: false,
  head: () => ({ meta: [{ title: "Ask Eden — Operator" }] }),
  component: ChatPage,
});

function ChatPage() {
  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const scrollRef = useRef(null);

  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        const list = await base44.agents.listConversations({ agent_name: AGENT_NAME });
        const rows = Array.isArray(list) ? list : list?.items ?? [];

        if (rows.length) {
          const full = await base44.agents.getConversation(rows[0].id);
          if (!alive) return;
          setConversation(full);
          setMessages(full?.messages ?? []);
        } else {
          const created = await base44.agents.createConversation({
            agent_name: AGENT_NAME,
            metadata: { name: "Console chat", description: "Talking to Eden" },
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
  }, []);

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
      agent_name: AGENT_NAME,
      metadata: { name: "Console chat", description: "Talking to Eden" },
    });
    setConversation(created);
    setMessages(created?.messages ?? []);
    setSending(false);
  };

  if (loading) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100dvh-7rem)] min-h-[560px] flex-col">
      <header className="flex items-center justify-between gap-4 border-b border-border/60 pb-4">
        <div>
          <p className="eyebrow">Ask her</p>
          <h1 className="display mt-2 text-[26px] leading-tight text-foreground">Eden Skye</h1>
        </div>
        <Button variant="outline" size="sm" onClick={startFresh} disabled={sending}>
          <Plus className="h-4 w-4" />
          New conversation
        </Button>
      </header>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
        <ChatThread messages={messages} sending={sending} onSuggest={send} />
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
            placeholder="Ask her something…"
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