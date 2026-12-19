import MessageBubble from "@/components/chat/MessageBubble";

const OPENERS = [
  "Who handles quotes that went quiet?",
  "What's on my calendar this week?",
  "Which desk owns the till reconciliation?",
  "What are you working on today?",
];

export default function ChatThread({ messages, sending, onSuggest, who = "She" }) {
  if (!messages.length) {
    return (
      <div className="flex h-full flex-col items-center justify-center px-6 py-10 text-center">
        <p className="eyebrow">{who} is listening</p>
        <h2 className="display mt-3 text-[26px] leading-tight text-foreground">Ask me anything about the company.</h2>
        <p className="mt-2 max-w-sm text-[13.5px] leading-relaxed text-muted-foreground">
          People, stores, desks, standards, what's on the calendar. I read it from your records, and for the owners I can change what needs changing.
        </p>
        <div className="mt-6 flex max-w-md flex-wrap justify-center gap-2">
          {OPENERS.map((opener) => (
            <button
              key={opener}
              type="button"
              onClick={() => onSuggest(opener)}
              className="rounded-full border border-border/70 px-3 py-1.5 text-[12px] text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
            >
              {opener}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-6">
      {messages.map((message, index) => (
        <MessageBubble key={message.id ?? index} message={message} />
      ))}
      {sending ? <span className="sr-only">{who} is answering</span> : null}
    </div>
  );
}