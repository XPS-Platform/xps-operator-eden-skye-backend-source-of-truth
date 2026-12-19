import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Room, RoomEvent } from "livekit-client";
import { edenStatus, startEdenPilot } from "@/lib/eden-fns";
import VoiceConsole from "@/components/talk/VoiceConsole";
import useMicLevel from "@/hooks/useMicLevel";
import { MIX_DEFAULTS, OUTPUT_DEFAULT } from "@/lib/voice-mixer";

export const Route = createFileRoute("/_authed/talk")({ ssr: false, component: TalkPage });

function TalkPage() {
  const status = useServerFn(edenStatus);
  const admit = useServerFn(startEdenPilot);
  const room = useRef(null);
  const media = useRef(null);
  const busy = useRef(false);
  const audioTracks = useRef(new Set());
  const outputLevel = useRef(1);
  const mounted = useRef(false);
  const [gate, setGate] = useState("checking");
  const [call, setCall] = useState("idle");
  const [level, setLevel] = useState(OUTPUT_DEFAULT);
  const [muted, setMuted] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [micTrack, setMicTrack] = useState(null);
  const [adjustingMic, setAdjustingMic] = useState(false);
  const savedLevels = useRef({ A: OUTPUT_DEFAULT, B: 75 });
  const [bank, setBank] = useState("A");
  const [mix, setMix] = useState({ ...MIX_DEFAULTS });
  const micLevel = useMicLevel(micTrack, { paused: micMuted });
  const live = call === "connected" || call === "mic-error";

  function applyOutput(value, silence) {
    outputLevel.current = silence ? 0 : value / 100;
    for (const track of audioTracks.current) track.setVolume(outputLevel.current);
  }
  function chooseBank(which) {
    setBank(which);
    setLevel(savedLevels.current[which]);
    applyOutput(savedLevels.current[which], muted);
  }
  function changeLevel(value) {
    savedLevels.current[bank] = value;
    setLevel(value);
    applyOutput(value, muted);
  }
  function toggleMute() {
    setMuted(!muted);
    applyOutput(level, !muted);
  }
  async function toggleMic() {
    const active = room.current;
    if (!active || adjustingMic) return;
    setAdjustingMic(true);
    try {
      const publication = await active.localParticipant.setMicrophoneEnabled(micMuted);
      if (room.current === active) {
        setMicMuted(!micMuted);
        setMicTrack(publication?.track ?? null);
      }
    } catch {
      if (room.current === active) setCall("mic-error");
    } finally {
      setAdjustingMic(false);
    }
  }
  useEffect(() => {
    mounted.current = true;
    let cancelled = false;
    status().then(
      (s) => {
        if (!cancelled) setGate(s.oneTapPilot && s.livekit && s.admissionKey && s.hostToken ? "ready" : "locked");
      },
      () => {
        if (!cancelled) setGate("unavailable");
      },
    );
    return () => {
      cancelled = true;
      mounted.current = false;
      void room.current?.disconnect();
    };
  }, [status]);
  async function start() {
    if (busy.current || room.current || gate !== "ready") return;
    busy.current = true;
    setCall("connecting");
    const nextRoom = new Room();
    room.current = nextRoom;
    const clear = () => {
      if (room.current === nextRoom) {
        room.current = null;
        audioTracks.current.clear();
        setMicMuted(false);
        setMicTrack(null);
        media.current?.replaceChildren();
        if (mounted.current) setCall("idle");
      }
    };
    nextRoom.on(RoomEvent.TrackSubscribed, (track) => {
      if (room.current !== nextRoom || !media.current) return;
      const element = track.attach();
      if (track.kind === "audio") {
        audioTracks.current.add(track);
        track.setVolume(outputLevel.current);
      }
      if (track.kind === "video") {
        element.playsInline = true;
        element.className = "h-full w-full object-cover";
      }
      media.current.appendChild(element);
    });
    nextRoom.on(RoomEvent.TrackUnsubscribed, (track) => {
      audioTracks.current.delete(track);
      track.detach().forEach((element) => element.remove());
    });
    nextRoom.on(RoomEvent.Disconnected, clear);
    try {
      const ticket = await admit({ data: mix });
      if (!mounted.current || room.current !== nextRoom) {
        await nextRoom.disconnect();
        return;
      }
      await nextRoom.connect(ticket.serverUrl, ticket.participantToken);
      if (!mounted.current || room.current !== nextRoom) {
        await nextRoom.disconnect();
        return;
      }
      await nextRoom.startAudio();
      const publication = await nextRoom.localParticipant.setMicrophoneEnabled(true);
      setMicTrack(publication?.track ?? null);
      if (mounted.current) setCall("connected");
    } catch {
      await nextRoom.disconnect().catch(() => {});
      clear();
      if (mounted.current) setCall("error");
    } finally {
      busy.current = false;
    }
  }
  return (
    <section className="mx-auto flex max-w-4xl flex-col gap-5">
      <div>
        <p className="text-sm uppercase tracking-widest text-muted-foreground">Private preview</p>
        <h1 className="text-3xl font-semibold">Talk to Eden</h1>
      </div>
      <div className="relative aspect-video overflow-hidden rounded-2xl border bg-muted">
        <img
          className="absolute inset-0 h-full w-full object-cover object-center"
          alt="Eden Skye, current Tavus portrait"
          src="https://cdn.replica.tavus.io/79922/41d02915-e9b4-44b3-ba22-152314901c2f.jpg"
          referrerPolicy="no-referrer"
        />
        <div ref={media} className="absolute inset-0" aria-label="Eden video and audio" />
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {gate === "checking"
          ? "Checking the private voice setup…"
          : gate === "unavailable"
            ? "Voice setup could not be verified."
            : gate === "locked"
              ? "Live calls are off in this preview."
              : call === "connecting"
                ? "Connecting Eden…"
                : call === "connected"
                  ? "Room connected."
                  : call === "mic-error"
                    ? "The room is connected, but the microphone setting could not be changed."
                    : call === "error"
                      ? "The call could not start. Check microphone access and the private voice setup."
                      : "Ready to start a private call."}
      </p>
      <div className="flex gap-3">
        <button
          type="button"
          className="rounded-xl bg-primary px-5 py-3 text-primary-foreground disabled:opacity-50"
          onClick={start}
          disabled={gate !== "ready" || call === "connecting" || call === "connected" || call === "mic-error"}
        >
          Talk to Eden
        </button>
        {live && (
          <button type="button" className="rounded-xl border px-5 py-3" onClick={() => void room.current?.disconnect()}>
            End call
          </button>
        )}
      </div>
      <VoiceConsole
        live={live}
        output={{
          level,
          onLevel: changeLevel,
          muted,
          onMute: toggleMute,
          bank,
          onBank: chooseBank,
        }}
        mic={{
          live,
          level: micLevel,
          muted: micMuted,
          busy: adjustingMic,
          onToggle: toggleMic,
        }}
        mix={mix}
        onMix={setMix}
      />
    </section>
  );
}