import { useState } from "react";
import ReactMarkdown from "react-markdown";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function DocViewer({ doc, onStatus }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    await navigator.clipboard.writeText(doc.body ?? "");
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <article className="panel overflow-hidden">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 px-5 py-4">
        <div>
          <p className="eyebrow">
            {doc.kind.replace("_", " ")} · {doc.status} · v{doc.version ?? "1.0"}
            {doc.owner ? ` · ${doc.owner}` : ""}
          </p>
          <h2 className="display mt-1.5 text-[20px] text-foreground">{doc.title}</h2>
          {doc.summary ? <p className="mt-1 max-w-xl text-[12.5px] text-muted-foreground">{doc.summary}</p> : null}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={copy}>
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            Copy
          </Button>
          {doc.status !== "approved" ? (
            <Button size="sm" onClick={() => onStatus(doc, "approved")}>Approve</Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => onStatus(doc, "draft")}>Reopen</Button>
          )}
        </div>
      </header>

      <div className="prose prose-sm prose-invert max-w-none px-5 py-5 text-[13px] leading-relaxed [&_code]:rounded [&_code]:bg-secondary/60 [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[11.5px] [&_h2]:mt-5 [&_h2]:text-[15px] [&_h2]:text-foreground [&_h3]:mt-4 [&_h3]:text-[13px] [&_h3]:text-foreground [&_li]:my-1 [&_p]:my-2 [&_p]:text-muted-foreground [&_strong]:text-foreground">
        <ReactMarkdown>{doc.body ?? ""}</ReactMarkdown>
      </div>
    </article>
  );
}