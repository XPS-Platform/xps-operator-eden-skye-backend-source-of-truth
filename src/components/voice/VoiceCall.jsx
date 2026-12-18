import { Loader2, Mic, MicOff, Phone, PhoneOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import useLiveVoice from "@/hooks/useLiveVoice";
import { cn } from "@/lib/utils";

export default function VoiceCall() {
  const { status, error, muted, captions, needsTap, audioRef, start, stop, toggleMute, resumeAudio } = useLiveVoice();
  const live = status === "live";
  const connecting = status === "connecting";

  const headline = live
    ? "She's listening"
    : connecting
      ? "Connecting…"
      : status === "ended"
        ? "Call ended"
        : "Talk to her live";

  return (
    <div className="panel overflow-hidden">
      <audio ref={audioRef} autoPlay playsInline className="hidden" />
      <div className="flex flex-col items-center gap-5 px-6 py-10">
        <div className="relative grid place-items-center">
          {live && <span className="absolute h-28 w-28 animate-ping rounded-full bg-primary/20" />}
          <button
            type="button"
            onClick={live ? stop : start}
            disabled={connecting}
            aria-label={live ? "End the call" : "Start the call"}
            className={cn(
              "relative grid h-24 w-24 place-items-center rounded-full shadow-lg transition-transform",
              live ? "bg-destructive text-destructive-foreground" : "bg-primary text-primary-foreground hover:scale-[1.03]",
              connecting && "opacity-70",
            )}
          >
            {connecting ? (
              <Loader2 className="h-8 w-8 animate-spin" />
            ) : live ? (
              <PhoneOff className="h-8 w-8" />
            ) : (
              <Phone className="h-8 w-8" />
            )}
          </button>
        </div>

        <div className="text-center">
          <p className="display text-xl text-foreground">{headline}</p>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            {live ? "realtime voice · answers from your workspace" : "one call at a time · ends after 30 minutes"}
          </p>
        </div>

        {error && <p className="max-w-md text-center text-sm text-destructive">{error}</p>}

        {needsTap && (
          <Button variant="outline" size="sm" onClick={resumeAudio}>
            Tap to hear her
          </Button>
        )}

        {live && (
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={toggleMute}>
              {muted ? <MicOff className="mr-1.5 h-4 w-4" /> : <Mic className="mr-1.5 h-4 w-4" />}
              {muted ? "Unmute" : "Mute"}
            </Button>
            <Button variant="destructive" size="sm" onClick={stop}>
              <PhoneOff className="mr-1.5 h-4 w-4" />
              End call
            </Button>
          </div>
        )}
      </div>

      {captions.length > 0 && (
        <div className="max-h-[320px] space-y-3 overflow-y-auto border-t border-border/70 px-6 py-5">
          {captions.map((line, index) => (
            <div key={index}>
              <p className="eyebrow">{line.role === "user" ? "You" : "Her"}</p>
              <p
                className={cn(
                  "mt-1 text-sm leading-relaxed",
                  line.role === "user" ? "text-foreground/75" : "text-foreground",
                )}
              >
                {line.text}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}