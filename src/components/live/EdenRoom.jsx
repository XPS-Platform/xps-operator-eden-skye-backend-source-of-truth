import { useEffect, useRef, useState } from "react";
import { Room, RoomEvent, Track } from "livekit-client";

// Joins the admitted room. The agent is already dispatched; it joins on its own.
export default function EdenRoom({ serverUrl, token, onLeave }) {
  const videoRef = useRef(null);
  const audioRef = useRef(null);
  const roomRef = useRef(null);
  const [state, setState] = useState("connecting");
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const room = new Room();
    roomRef.current = room;

    room.on(RoomEvent.TrackSubscribed, (track) => {
      if (track.kind === Track.Kind.Video && videoRef.current) track.attach(videoRef.current);
      if (track.kind === Track.Kind.Audio && audioRef.current) track.attach(audioRef.current);
      setState("live");
    });
    room.on(RoomEvent.ParticipantConnected, () => setState("live"));
    room.on(RoomEvent.Disconnected, () => setState("ended"));

    room
      .connect(serverUrl, token)
      .then(() => room.localParticipant.setMicrophoneEnabled(true))
      .catch((err) => {
        setError(String(err?.message ?? err));
        setState("failed");
      });

    return () => {
      room.disconnect();
      roomRef.current = null;
    };
  }, [serverUrl, token]);

  const toggleMic = async () => {
    const room = roomRef.current;
    if (!room) return;
    const next = !muted;
    await room.localParticipant.setMicrophoneEnabled(!next);
    setMuted(next);
  };

  return (
    <div className="panel overflow-hidden">
      <div className="relative aspect-video bg-black">
        <video ref={videoRef} className="h-full w-full object-cover" playsInline autoPlay />
        <audio ref={audioRef} autoPlay />
        {state !== "live" && (
          <div className="absolute inset-0 grid place-items-center text-sm text-muted-foreground">
            {state === "connecting" && "Connecting to Eden…"}
            {state === "ended" && "Session ended."}
            {state === "failed" && (error || "The session could not start.")}
          </div>
        )}
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-border/60 px-4 py-3">
        <span className="eyebrow">{state}</span>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={toggleMic}
            className="rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-accent"
          >
            {muted ? "Unmute" : "Mute"}
          </button>
          <button
            type="button"
            onClick={() => {
              roomRef.current?.disconnect();
              onLeave?.();
            }}
            className="rounded-lg bg-destructive px-3 py-1.5 text-xs text-destructive-foreground"
          >
            Leave
          </button>
        </div>
      </div>
    </div>
  );
}