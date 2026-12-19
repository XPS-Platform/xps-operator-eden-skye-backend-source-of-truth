import MixerBank from "./MixerBank";
import MixerFader from "./MixerFader";
import MicMeter from "./MicMeter";
import ConsoleSwitch from "./ConsoleSwitch";
import { OUTPUT_CONTROL, OUTPUT_DEFAULT, OUTPUT_MAX, OUTPUT_MIN } from "@/lib/voice-mixer";
import { cn } from "@/lib/utils";

// What you hear and what you say, right now. Nothing here changes how she speaks.
export default function LiveAudioBank({ orientation, live, level, onLevel, muted, onMute, bank, onBank, mic }) {
  const vertical = orientation === "vertical";
  return (
    <MixerBank
      title="Live audio"
      note={live ? "Applies right now." : "Arms the next call."}
      onReset={() => {
        onLevel(OUTPUT_DEFAULT);
        onBank("A");
      }}
      resetDisabled={level === OUTPUT_DEFAULT && bank === "A"}
    >
      <div className={cn(vertical ? "flex items-start gap-6" : "space-y-5")}>
        <MixerFader
          id="eden-output"
          label={OUTPUT_CONTROL.label}
          value={level}
          min={OUTPUT_MIN}
          max={OUTPUT_MAX}
          defaultValue={OUTPUT_DEFAULT}
          orientation={orientation}
          low={OUTPUT_CONTROL.low}
          high={OUTPUT_CONTROL.high}
          effect={OUTPUT_CONTROL.effect}
          valueText={`${level}%`}
          onChange={onLevel}
        />
        <div className="min-w-0 flex-1 space-y-2">
          <p className="eyebrow">Playback A/B</p>
          <div role="group" aria-label="Playback level presets" className="flex gap-2">
            {["A", "B"].map((which) => (
              <button
                key={which}
                type="button"
                aria-pressed={bank === which}
                onClick={() => onBank(which)}
                className={cn(
                  "h-10 w-10 rounded-lg border font-mono text-xs uppercase transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                  "focus-visible:ring-offset-card",
                  bank === which
                    ? "border-primary/60 bg-primary/15 text-foreground"
                    : "border-border/70 text-muted-foreground hover:bg-accent/40",
                )}
              >
                {which}
              </button>
            ))}
          </div>
          <p className="text-[11px] leading-snug text-muted-foreground">
            Instant switch between two playback levels. Same voice on both sides.
          </p>
          <ConsoleSwitch
            label={muted ? "Playback muted" : "Playback on"}
            checked={muted}
            onClick={onMute}
          />
        </div>
      </div>
      <div className="space-y-3 border-t border-border/60 pt-4">
        <MicMeter level={mic.level} live={mic.live} muted={mic.muted} />
        <ConsoleSwitch
          label={mic.muted ? "Microphone muted" : "Microphone live"}
          checked={mic.muted}
          onClick={mic.onToggle}
          disabled={!mic.live || mic.busy}
        />
      </div>
    </MixerBank>
  );
}