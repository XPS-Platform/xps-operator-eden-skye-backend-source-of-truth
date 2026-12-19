import { useEffect, useState } from "react";
import { createAudioAnalyser } from "livekit-client";

// Read-only level of the microphone track the call already publishes. It never
// asks for the microphone: with no track there is nothing to read, and muting
// reports silence instead of turning the meter into a gain control.
export default function useMicLevel(track, { paused = false } = {}) {
  const [level, setLevel] = useState(0);
  useEffect(() => {
    setLevel(0);
    if (!track || paused) return undefined;
    let analyser;
    try {
      analyser = createAudioAnalyser(track, { fftSize: 512, smoothingTimeConstant: 0.6 });
    } catch {
      return undefined;
    }
    let stopped = false;
    let reading = false;
    const timer = setInterval(async () => {
      if (stopped || reading) return;
      reading = true;
      try {
        const value = await analyser.calculateVolume();
        if (!stopped && Number.isFinite(value)) setLevel(Math.min(1, Math.max(0, value)));
      } catch {
        // A closed or muted track stops reporting; the next tick recovers.
      } finally {
        reading = false;
      }
    }, 120);
    return () => {
      stopped = true;
      clearInterval(timer);
      analyser.cleanup();
      setLevel(0);
    };
  }, [track, paused]);
  return level;
}