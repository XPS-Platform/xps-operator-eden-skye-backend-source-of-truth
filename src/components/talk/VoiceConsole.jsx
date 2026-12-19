import LiveAudioBank from "./LiveAudioBank";
import NextCallBank from "./NextCallBank";
import useIsWide from "@/hooks/useIsWide";

// The console under Talk to Eden. Two banks: what is audible now, and how she
// speaks on the next call. Faders stand up on a wide screen like a mixer.
export default function VoiceConsole({ live, output, mic, mix, onMix }) {
  const wide = useIsWide();
  const orientation = wide ? "vertical" : "horizontal";

  return (
    <section aria-labelledby="voice-console-title" className="panel overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 px-5 py-3">
        <div className="flex items-center gap-3">
          <h2 id="voice-console-title" className="eyebrow">
            Voice console
          </h2>
          <span aria-hidden="true" className="h-1 w-1 rounded-full bg-border" />
          <p className="text-[11px] text-muted-foreground">
            {live ? "Call live" : "No call open"}
          </p>
        </div>
        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Private</p>
      </header>
      <div className="grid divide-y divide-border/60 md:grid-cols-[1.15fr_1fr] md:divide-x md:divide-y-0">
        <LiveAudioBank
          orientation={orientation}
          live={live}
          level={output.level}
          onLevel={output.onLevel}
          muted={output.muted}
          onMute={output.onMute}
          bank={output.bank}
          onBank={output.onBank}
          mic={mic}
        />
        <NextCallBank orientation={orientation} mix={mix} onMix={onMix} />
      </div>
    </section>
  );
}