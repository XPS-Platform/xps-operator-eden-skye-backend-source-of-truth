import { easternTime } from "./ChecklistRow";

const TONE = {
  verified: "border-emerald-400/60 bg-emerald-400/10 text-emerald-400",
  unverified: "border-border/70 text-muted-foreground",
  held: "border-amber-400/60 bg-amber-400/10 text-amber-400",
  failed: "border-destructive/60 bg-destructive/10 text-destructive",
};

const LABEL = { verified: "Verified", unverified: "Unverified", held: "Held", failed: "Failed" };

export default function BackendCheckRow({ check }) {
  return (
    <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-t border-border/50 py-2.5 first:border-t-0 md:grid-cols-[auto_minmax(0,1.3fr)_minmax(0,1.2fr)_auto]">
      <span className="font-mono text-[11px] text-muted-foreground">{check.id}</span>
      <span className="text-[12.5px] leading-snug text-foreground">{check.label}</span>
      <div className="col-start-2 md:col-start-auto">
        <p className="text-[11px] leading-snug text-muted-foreground">
          {check.reason}
          {check.notes?.length ? ` · ${check.notes.join(" · ")}` : ""}
        </p>
        {check.receipt_id ? (
          <code className="font-mono text-[10px] text-muted-foreground">{check.receipt_id}</code>
        ) : null}
      </div>
      <div className="col-start-2 flex items-center gap-2 md:col-start-auto">
        <span
          className={`rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em] ${
            TONE[check.status] ?? TONE.unverified
          }`}
        >
          {LABEL[check.status] ?? "Unverified"}
        </span>
        <span className="font-mono text-[10px] text-muted-foreground">{easternTime(check.at)}</span>
      </div>
    </div>
  );
}