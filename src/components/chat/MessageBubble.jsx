import ReactMarkdown from "react-markdown";
import ToolCallDisplay from "@/components/chat/ToolCallDisplay";

const MARKDOWN = {
  p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="mb-2 list-disc space-y-1 pl-5">{children}</ul>,
  ol: ({ children }) => <ol className="mb-2 list-decimal space-y-1 pl-5">{children}</ol>,
  li: ({ children }) => <li>{children}</li>,
  strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,
  code: ({ children }) => (
    <code className="rounded bg-black/40 px-1 py-0.5 font-mono text-[12px] text-foreground">{children}</code>
  ),
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noreferrer" className="text-primary underline underline-offset-2">
      {children}
    </a>
  ),
};

export default function MessageBubble({ message }) {
  const isUser = message.role === "user";

  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-[min(680px,88%)] ${isUser ? "text-right" : ""}`}>
        {message.content ? (
          isUser ? (
            <div className="rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-[13.5px] leading-relaxed text-primary-foreground">
              {message.content}
            </div>
          ) : (
            <div className="text-[14px] leading-[1.65] text-foreground">
              <ReactMarkdown components={MARKDOWN}>{message.content}</ReactMarkdown>
            </div>
          )
        ) : null}

        {!isUser && !message.content ? (
          <div className="flex items-center gap-1.5 py-1">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted-foreground" />
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted-foreground [animation-delay:150ms]" />
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted-foreground [animation-delay:300ms]" />
          </div>
        ) : null}

        {message.tool_calls?.map((toolCall, index) => (
          <ToolCallDisplay key={`${toolCall.name}-${index}`} toolCall={toolCall} />
        ))}
      </div>
    </div>
  );
}