import { useState } from "react";
import { Check, ChevronDown, Lock, Pause, X } from "lucide-react";
import { rowStatus } from "./preview-fixtures";

const TONE = {
  verified: { text: "Verified", cls: "text-emerald-400", box: "border-emerald-400/70 bg-emerald-400/15" },
  unverified: { text: "Unverified", cls: "text-muted-foreground", box: "border-muted-foreground/50" },
  held: { text: "Held", cls: "text-amber-400", box: "border-amber-400/60 bg-amber-400/10" },
  failed: { text: "Failed", cls: "text-destructive", box: "border-destructive/60 bg-destructive/10" },
  readonly: { text: "Read-only", cls: "text-muted-foreground", box: "border-border bg-secondary/40" },
};

export function easternTime(iso) {
  if (!iso) return "—";
  return `${new Date(iso).toLocaleString("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })} ET`;
}

function Marker({ status }) {
  const box = "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border";
  if (status === "verified") {
    return (
      <span className={`${box} ${TONE.verified.box}`}>
        <Check className="h-3 w-3 text-emerald-400" strokeWidth={3} />
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span className={`${box} ${TONE.failed.box}`}>
        <X className="h-3 w-3 text-destructive" strokeWidth={3} />
      </span>
    );
  }
  if (status === "held") {
    return (
      <span className={`${box} ${TONE.held.box}`}>
        <Pause className="h-2.5 w-2.5 text-amber-400" strokeWidth={3} />
      </span>
    );
  }
  if (status === "readonly") {
    return (
      <span className={`${box} ${TONE.readonly.box}`}>
        <Lock className="h-2.5 w-2.5 text-muted-foreground" />
      </span>
    );
  }
  return <span className={`${box} ${TONE.unverified.box}`} aria-hidden="true" />;
}

export default function ChecklistRow({ row, receiptIndex }) {
  const [open, setOpen] = useState(false);
  const status = rowStatus(row, receiptIndex);
  const tone = TONE[status];

  return (
    <div className="border-t border-border/50 first:border-t-0">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="grid w-full grid-cols-[auto_1fr] items-start gap-x-3 gap-y-1.5 px-4 py-3 text-left transition-colors hover:bg-secondary/20 md:grid-cols-[auto_minmax(0,1.35fr)_minmax(0,1fr)_auto]"
      >
        <Marker status={status} />
        <div className="flex items-baseline gap-2">
          <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{row.ref}</span>
          <span className="text-[13px] leading-relaxed text-foreground">{row.label}</span>
        </div>
        <div className="col-start-2 md:col-start-auto">
          <p className={`text-[10px] uppercase tracking-[0.16em] ${tone.cls}`}>{tone.text}</p>
          {row.result ? <p className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">{row.result}</p> : null}
        </div>
        <div className="col-start-2 flex items-center gap-1.5 md:col-start-auto">
          <span className="font-mono text-[10.5px] text-muted-foreground">{easternTime(row.at)}</span>
          <ChevronDown
            className={`h-3 w-3 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
          />
        </div>
      </button>

      {open ? (
        <div className="border-t border-border/40 bg-secondary/10 px-4 py-3 pl-11 text-[11.5px] leading-relaxed text-muted-foreground">
          <p>
            <span className="font-mono text-[9.5px] uppercase tracking-[0.18em]">Receipt</span>{" "}
            {row.receipt_ref ? <code className="font-mono text-foreground">{row.receipt_ref}</code> : "none bound"}
          </p>
          {row.detail ? <p className="mt-1.5">{row.detail}</p> : null}
        </div>
      ) : null}
    </div>
  );
}