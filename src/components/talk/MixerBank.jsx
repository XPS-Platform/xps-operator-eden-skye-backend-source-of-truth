import { RotateCcw } from "lucide-react";

// The frame of one bank: its name, what it affects, and a reset for its own faders.
export default function MixerBank({ title, note, onReset, resetDisabled, children }) {
  return (
    <div className="flex flex-col gap-5 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[13px] font-semibold tracking-tight text-foreground">{title}</h3>
          {note ? <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{note}</p> : null}
        </div>
        <button
          type="button"
          onClick={onReset}
          disabled={resetDisabled}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border/70 px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-accent/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:opacity-40"
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          Reset
        </button>
      </div>
      {children}
    </div>
  );
}