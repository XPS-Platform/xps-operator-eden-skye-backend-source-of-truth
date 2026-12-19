import { useState } from "react";
import { Check, ChevronRight, Loader2, X } from "lucide-react";

const RUNNING = ["pending", "running", "in_progress"];

function failed(toolCall) {
  const status = String(toolCall.status ?? "");
  if (status === "failed" || status === "error") return true;
  const raw = toolCall.results;
  if (typeof raw === "string" && /error|failed/i.test(raw)) return true;
  if (raw && typeof raw === "object" && raw.success === false) return true;
  return false;
}

function pretty(value) {
  if (value == null) return "";
  if (typeof value === "object") return JSON.stringify(value, null, 2);
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return String(value);
  }
}

export default function ToolCallDisplay({ toolCall }) {
  const [open, setOpen] = useState(false);
  const isRunning = RUNNING.includes(String(toolCall.status ?? ""));
  const isFailed = failed(toolCall);
  const projection = toolCall.display_projection;
  const hidden = Boolean(projection?.hide_details && projection?.details_redacted);

  const name = String(toolCall.name ?? "lookup").replace(/_/g, " ");
  const stateLabel = isRunning
    ? projection?.active_label ?? `${name}…`
    : isFailed
      ? projection?.error_label ?? "Couldn't read that"
      : projection?.label ?? name;

  const Icon = isRunning ? Loader2 : isFailed ? X : Check;

  if (hidden) {
    return (
      <div className="mt-2 flex items-center gap-2 text-[11.5px] text-muted-foreground">
        <Icon className={`h-3.5 w-3.5 ${isRunning ? "animate-spin" : ""}`} />
        <span>{stateLabel}</span>
      </div>
    );
  }

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex items-center gap-2 text-[11.5px] text-muted-foreground transition-colors hover:text-foreground"
      >
        <Icon className={`h-3.5 w-3.5 ${isRunning ? "animate-spin" : ""}`} />
        <span>{stateLabel}</span>
        <ChevronRight className={`h-3 w-3 transition-transform ${open ? "rotate-90" : ""}`} />
      </button>
      {open ? (
        <div className="mt-2 space-y-2 rounded-xl border border-border/60 bg-black/30 p-3 font-mono text-[10.5px] leading-relaxed text-muted-foreground">
          <div>
            <p className="mb-1 text-[9px] uppercase tracking-[0.18em]">Parameters</p>
            <pre className="whitespace-pre-wrap break-words">{pretty(toolCall.arguments_string) || "none"}</pre>
          </div>
          <div>
            <p className="mb-1 text-[9px] uppercase tracking-[0.18em]">Result</p>
            <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words">{pretty(toolCall.results) || "none"}</pre>
          </div>
        </div>
      ) : null}
    </div>
  );
}