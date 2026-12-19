import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Room, RoomEvent } from "livekit-client";
import { edenStatus, startEdenPilot } from "@/lib/eden-fns";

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
  const [level, setLevel] = useState(100);
  const [muted, setMuted] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [adjustingMic, setAdjustingMic] = useState(false);
  const savedLevels = useRef({ A: 100, B: 75 });
  const [bank, setBank] = useState("A");
  const [mix, setMix] = useState({ warmth: 1, brevity: 1, space: 1 });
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
  async function toggleMic() {
    const active = room.current;
    if (!active || adjustingMic) return;
    setAdjustingMic(true);
    try {
      await active.localParticipant.setMicrophoneEnabled(micMuted);
      if (room.current === active) setMicMuted(!micMuted);
    } catch {
      if (room.current === active) setCall("mic-error");
    } finally { setAdjustingMic(false); }
  }
  useEffect(() => {
    mounted.current = true;
    let cancelled = false;
    status().then((s) => {
      if (!cancelled) setGate(s.oneTapPilot && s.livekit && s.admissionKey && s.hostToken ? "ready" : "locked");
    }, () => { if (!cancelled) setGate("unavailable"); });
    return () => { cancelled = true; mounted.current = false; void room.current?.disconnect(); };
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
      if (track.kind === "video") { element.playsInline = true; element.className = "h-full w-full object-cover"; }
      media.current.appendChild(element);
    });
    nextRoom.on(RoomEvent.TrackUnsubscribed, (track) => {
      audioTracks.current.delete(track);
      track.detach().forEach((element) => element.remove());
    });
    nextRoom.on(RoomEvent.Disconnected, clear);
    try {
      const ticket = await admit({ data: mix });
      if (!mounted.current || room.current !== nextRoom) { await nextRoom.disconnect(); return; }
      await nextRoom.connect(ticket.serverUrl, ticket.participantToken);
      if (!mounted.current || room.current !== nextRoom) { await nextRoom.disconnect(); return; }
      await nextRoom.startAudio();
      await nextRoom.localParticipant.setMicrophoneEnabled(true);
      if (mounted.current) setCall("connected");
    } catch {
      await nextRoom.disconnect().catch(() => {});
      clear();
      if (mounted.current) setCall("error");
    } finally { busy.current = false; }
  }
  return (
    <section className="mx-auto flex max-w-4xl flex-col gap-5">
      <div><p className="text-sm uppercase tracking-widest text-muted-foreground">Private preview</p>
        <h1 className="text-3xl font-semibold">Talk to Eden</h1></div>
      <div className="relative aspect-video overflow-hidden rounded-2xl border bg-muted">
        <img className="absolute inset-0 h-full w-full object-cover object-center" alt="Eden Skye, current Tavus portrait"
          src="https://cdn.replica.tavus.io/79922/41d02915-e9b4-44b3-ba22-152314901c2f.jpg" referrerPolicy="no-referrer" />
        <div ref={media} className="absolute inset-0" aria-label="Eden video and audio" />
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {gate === "checking" ? "Checking the private voice setup…" :
          gate === "unavailable" ? "Voice setup could not be verified." :
          gate === "locked" ? "Live calls are off in this preview." :
          call === "connecting" ? "Connecting Eden…" :
          call === "connected" ? "Room connected." :
          call === "mic-error" ? "The room is connected, but the microphone setting could not be changed." :
          call === "error" ? "The call could not start. Check microphone access and the private voice setup." :
          "Ready to start a private call."}
      </p>
      <div className="flex gap-3">
        <button type="button" className="rounded-xl bg-primary px-5 py-3 text-primary-foreground disabled:opacity-50" onClick={start}
          disabled={gate !== "ready" || call === "connecting" || call === "connected" || call === "mic-error"}>Talk to Eden</button>
        {(call === "connected" || call === "mic-error") && <button type="button" className="rounded-xl border px-5 py-3" onClick={() => void room.current?.disconnect()}>End call</button>}
      </div>
      <section aria-labelledby="voice-mixer" className="space-y-4 rounded-2xl border bg-card p-5">
        <div><h2 id="voice-mixer" className="text-lg font-semibold">Voice mixer</h2>
          <p className="text-sm text-muted-foreground">Playback changes apply immediately during a call. A/B here compares playback levels, not different models.</p></div>
        <div className="flex flex-wrap gap-2" aria-label="Playback level presets">
          {["A", "B"].map((which) => <button key={which} type="button" aria-pressed={bank === which}
            className="rounded-lg border px-4 py-2 aria-pressed:bg-muted" onClick={() => chooseBank(which)}>{which}</button>)}
          <button type="button" className="rounded-lg border px-4 py-2" onClick={() => changeLevel(100)}>Reset level</button>
        </div>
        <div className="space-y-2">
          <label htmlFor="eden-output-level" className="flex justify-between text-sm font-medium">Eden’s volume <span>{level}%</span></label>
          <input id="eden-output-level" className="h-7 w-full accent-primary" type="range" min="0" max="100" value={level}
            onChange={(event) => changeLevel(Number(event.currentTarget.value))} />
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={muted} className="rounded-lg border px-4 py-2"
            onClick={() => { setMuted(!muted); applyOutput(level, !muted); }}>{muted ? "Unmute playback" : "Mute playback"}</button>
          <button type="button" aria-pressed={micMuted} className="rounded-lg border px-4 py-2 disabled:opacity-50"
            disabled={adjustingMic || (call !== "connected" && call !== "mic-error")} onClick={() => void toggleMic()}>{micMuted ? "Unmute microphone" : "Mute microphone"}</button>
        </div>
        <div className="space-y-3 border-t pt-4">
          <div><h3 className="font-semibold">Conversation feel</h3>
            <p className="text-sm text-muted-foreground">Applies on your next call. These are speaking preferences, not millisecond timing controls.</p></div>
          {[
            ["warmth", "Warmth", ["Composed", "Friendly", "Expressive"]],
            ["brevity", "Brevity", ["More detail", "Balanced", "Brief"]],
            ["space", "Space to think", ["Brisk", "Natural", "More room"]],
          ].map(([key, title, captions]) => <div key={key}>
            <label htmlFor={key} className="flex justify-between text-sm font-medium">{title}<span>{captions[mix[key]]}</span></label>
            <input id={key} aria-valuetext={captions[mix[key]]} className="h-7 w-full accent-primary" type="range" min="0" max="2"
              value={mix[key]} onChange={(event) => setMix({ ...mix, [key]: Number(event.currentTarget.value) })} />
          </div>)}
          <button type="button" className="rounded-lg border px-4 py-2" onClick={() => setMix({ warmth: 1, brevity: 1, space: 1 })}>Reset conversation feel</button>
        </div>
        <p className="text-xs text-muted-foreground">GPT-Live decides when a turn ends and when it stops speaking.</p>
      </section>
    </section>
  );
}