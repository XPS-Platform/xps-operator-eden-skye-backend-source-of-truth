import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { startVoiceCall, endVoiceCall } from "@/lib/voice-fns";

const ICE_WAIT_MS = 4000;

// One offer, one answer: wait for gathering to finish, never trickle candidates.
const waitForIce = (pc) =>
  new Promise((resolve) => {
    if (pc.iceGatheringState === "complete") return resolve();
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      pc.removeEventListener("icegatheringstatechange", onChange);
      clearTimeout(timer);
      resolve();
    };
    const onChange = () => {
      if (pc.iceGatheringState === "complete") finish();
    };
    const timer = setTimeout(finish, ICE_WAIT_MS);
    pc.addEventListener("icegatheringstatechange", onChange);
  });

// The server decides the code; this only turns it into a sentence.
const MESSAGES = {
  insufficient_credits: "She is unavailable right now.",
  authentication_required: "Please sign in to start a call.",
  voice_settings_rejected: "The platform refused her voice name or instructions — pick a documented voice, or shorten the instructions.",
  busy: "She is busy right now. Try again shortly.",
  unreachable: "Couldn't connect. Try again.",
  unknown: "The call could not start. Try again.",
};

const friendly = (error) => {
  if (error?.name === "NotAllowedError") return "Microphone access is blocked. Allow it in your browser, then try again.";
  if (error?.name === "NotFoundError") return "No microphone was found on this device.";
  const text = String(error?.message ?? error ?? "");
  const code = Object.keys(MESSAGES).find((key) => text.includes(key));
  return code ? MESSAGES[code] : MESSAGES.unknown;
};

export default function useLiveVoice() {
  const startCall = useServerFn(startVoiceCall);
  const endCall = useServerFn(endVoiceCall);

  const [status, setStatus] = useState("idle");
  const [error, setError] = useState(null);
  const [muted, setMuted] = useState(false);
  const [captions, setCaptions] = useState([]);
  const [needsTap, setNeedsTap] = useState(false);

  const pcRef = useRef(null);
  const streamRef = useRef(null);
  const audioRef = useRef(null);
  const sessionRef = useRef(null);

  const teardown = useCallback(async (tellServer = true) => {
    const sessionId = sessionRef.current;
    sessionRef.current = null;

    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;

    pcRef.current?.close();
    pcRef.current = null;

    if (audioRef.current) audioRef.current.srcObject = null;

    if (tellServer && sessionId) await endCall({ data: { sessionId } }).catch(() => null);
  }, [endCall]);

  const stop = useCallback(async () => {
    await teardown(true);
    setStatus("ended");
  }, [teardown]);

  useEffect(() => () => { teardown(true); }, [teardown]);

  useEffect(() => {
    const onHide = () => { teardown(true); };
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, [teardown]);

  const pushDelta = (role, delta) => {
    if (!delta) return;
    setCaptions((previous) => {
      const next = [...previous];
      const last = next[next.length - 1];
      if (last && last.role === role) next[next.length - 1] = { role, text: last.text + delta };
      else next.push({ role, text: delta });
      return next.slice(-30);
    });
  };

  const start = useCallback(async () => {
    if (status === "connecting" || status === "live") return;
    setStatus("connecting");
    setError(null);
    setCaptions([]);
    setMuted(false);
    setNeedsTap(false);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      streamRef.current = stream;

      const pc = new RTCPeerConnection();
      pcRef.current = pc;

      // If the platform ends the call (30 minutes, or 2 minutes of silence) the peer
      // connection closes: the UI says so instead of pretending she is still there.
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "failed" || pc.connectionState === "closed") {
          teardown(true);
          setStatus("ended");
        }
      };

      pc.ontrack = (event) => {
        if (!audioRef.current) return;
        audioRef.current.srcObject = event.streams[0];
        audioRef.current.play().catch(() => setNeedsTap(true));
      };

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      const channel = pc.createDataChannel("oai-events");
      channel.onopen = () => {
        channel.send(
          JSON.stringify({ type: "session.commentary.append", delegation_id: null, content: "Begin the conversation now." }),
        );
      };
      channel.onmessage = (event) => {
        let payload;
        try {
          payload = JSON.parse(event.data);
        } catch {
          return;
        }
        if (payload.type === "session.input_transcript.delta") pushDelta("user", payload.delta);
        else if (payload.type === "session.output_transcript.delta") pushDelta("assistant", payload.delta);
        else if (payload.type === "error") setError(String(payload.message ?? "Something went wrong on the call."));
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitForIce(pc);

      const answer = await startCall({ data: { sdp: pc.localDescription.sdp } });
      if (!answer?.sdp) throw new Error("No answer from the voice service");

      sessionRef.current = answer.sessionId;
      await pc.setRemoteDescription({ type: "answer", sdp: answer.sdp });
      setStatus("live");
    } catch (failure) {
      await teardown(true);
      setError(friendly(failure));
      setStatus("error");
    }
  }, [status, startCall, teardown]);

  const toggleMute = useCallback(() => {
    const track = streamRef.current?.getAudioTracks?.()[0];
    if (!track) return;
    track.enabled = muted;
    setMuted(!muted);
  }, [muted]);

  const resumeAudio = useCallback(() => {
    audioRef.current?.play().then(() => setNeedsTap(false)).catch(() => null);
  }, []);

  return { status, error, muted, captions, needsTap, audioRef, start, stop, toggleMute, resumeAudio };
}