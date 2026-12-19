// Read-only. It shows how loud the microphone already is; it is not gain and it
// never switches the microphone on by itself.
const SEGMENTS = 18;

export default function MicMeter({ level, live, muted }) {
  const percent = Math.round(Math.min(1, Math.max(0, Number(level) || 0)) * 100);
  const lit = Math.round((percent / 100) * SEGMENTS);
  const state = !live ? "Not in a call" : muted ? "Muted" : percent > 4 ? "Hearing you" : "Quiet";

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[13px] font-medium text-foreground">Mic input</span>
        <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">{state}</span>
      </div>
      <div
        role="meter"
        aria-label="Microphone input level"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${percent} percent input`}
        className="flex h-2 items-stretch gap-[3px]"
      >
        {Array.from({ length: SEGMENTS }, (_, index) => (
          <span
            key={index}
            aria-hidden="true"
            className={
              "flex-1 rounded-sm transition-colors " +
              (index < lit ? (index >= SEGMENTS - 2 ? "bg-destructive" : "bg-primary") : "bg-muted")
            }
          />
        ))}
      </div>
      <p className="text-[11px] leading-snug text-muted-foreground">
        Reads your microphone. It does not change input gain, and it appears once a call is open.
      </p>
    </div>
  );
}