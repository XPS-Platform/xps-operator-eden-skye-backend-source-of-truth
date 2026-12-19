import MixerBank from "./MixerBank";
import MixerFader from "./MixerFader";
import {
  FADER_CENTER,
  FADER_MAX,
  FADER_MIN,
  MIX_DEFAULTS,
  NEXT_CALL_CONTROLS,
  mixCaption,
  mixIsDefault,
} from "@/lib/voice-mixer";
import { cn } from "@/lib/utils";

// How she speaks on the call you are about to start. Signed into the ticket.
export default function NextCallBank({ orientation, mix, onMix }) {
  const vertical = orientation === "vertical";
  return (
    <MixerBank
      title="Next call"
      note="Signed into the call when you press Talk to Eden."
      onReset={() => onMix({ ...MIX_DEFAULTS })}
      resetDisabled={mixIsDefault(mix)}
    >
      <div className={cn(vertical ? "flex items-start justify-around gap-4" : "space-y-5")}>
        {NEXT_CALL_CONTROLS.map((control) => (
          <MixerFader
            key={control.id}
            id={control.id}
            label={control.label}
            value={mix[control.id]}
            min={FADER_MIN}
            max={FADER_MAX}
            defaultValue={FADER_CENTER}
            orientation={orientation}
            low={control.low}
            high={control.high}
            effect={control.effect}
            valueText={mixCaption(control.id, mix[control.id])}
            onChange={(value) => onMix({ ...mix, [control.id]: value })}
          />
        ))}
      </div>
      <p className="text-[11px] leading-snug text-muted-foreground">
        These change how she speaks, not when she stops. GPT-Live still decides when a turn ends.
      </p>
    </MixerBank>
  );
}