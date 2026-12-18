import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink, Loader2, Video } from "lucide-react";
import { startTavusSession } from "@/lib/server-fns";
import { Button } from "@/components/ui/button";

export default function SessionLauncher({ configured }) {
  const launch = useServerFn(startTavusSession);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  const handleLaunch = async () => {
    setBusy(true);
    setResult(null);
    try {
      const response = await launch({ data: {} });
      setResult(response);
    } catch {
      setResult({ ok: false, error: "Could not reach Tavus" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-5">
      <p className="text-[12.5px] leading-relaxed text-muted-foreground">
        Start a live conversation with her, with the bridge already wired to this workspace.
      </p>
      <Button onClick={handleLaunch} disabled={busy} className="mt-4 w-full bg-primary text-primary-foreground hover:bg-primary/90">
        {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Video className="mr-2 h-4 w-4" />}
        Start a session
      </Button>

      {result?.ok && result.conversationUrl ? (
        <a
          href={result.conversationUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-3 flex items-center justify-center gap-1.5 rounded-xl border border-primary/35 bg-primary/10 px-3 py-2 text-[12px] text-primary transition-colors hover:bg-primary/15"
        >
          Open the conversation <ExternalLink className="h-3 w-3" />
        </a>
      ) : null}
      {result && !result.ok ? <p className="mt-3 text-[11.5px] text-amber-300">{result.error}</p> : null}
      {!configured ? (
        <p className="mt-3 text-[11.5px] text-muted-foreground">Needs your Tavus API key before a session can start.</p>
      ) : null}
    </div>
  );
}