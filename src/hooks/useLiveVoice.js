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

const friendly = (error) => {
  if (error?.name === "NotAllowedError") return "Microphone access is blocked. Allow it in your browser, then try again.";
  if (error?.name === "NotFoundError") return "No microphone was found on this device.";
  const text = String(error?.message ?? error ?? "");
  if (/insufficient_credits/i.test(text)) return "She is unavailable right now.";
  if (/authentication_required/i.test(text)) return "Please sign in to start a call.";
  if (/voice_settings_rejected/i.test(text)) return "Her voice settings are too long — they need shortening.";
  if (/429|busy/i.test(text)) return "She is busy right now. Try again shortly.";
  if (/502|503/.test(text)) return "Couldn't connect. Try again.";
  return "The call could not start. Try again.";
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

      const audio = new Audio();
      audio.autoplay = true;
      audioRef.current = audio;

      pc.ontrack = (event) => {
        audio.srcObject = event.streams[0];
        audio.play().catch(() => setNeedsTap(true));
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
      await teardown(false);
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

  return { status, error, muted, captions, needsTap, start, stop, toggleMute, resumeAudio };
}