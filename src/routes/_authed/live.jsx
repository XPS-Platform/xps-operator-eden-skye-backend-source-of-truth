import { lazy, Suspense, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/console/PageHeader";
import { admitEdenSession } from "@/lib/eden-fns";

const EdenRoom = lazy(() => import("@/components/live/EdenRoom"));

export const Route = createFileRoute("/_authed/live")({
  ssr: false,
  head: () => ({ meta: [{ title: "Live — Eden" }] }),
  component: LivePage,
});

function LivePage() {
  const admit = useServerFn(admitEdenSession);
  const [session, setSession] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const start = async (acceptanceTest) => {
    setBusy(true);
    setError("");
    try {
      setSession(await admit({ data: acceptanceTest ? { acceptanceTest } : {} }));
    } catch (err) {
      setError(String(err?.message ?? err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Live"
        title="Talk to Eden"
        description="GPT-Live speaks, Gleam is the voice, and the Tavus face renders from the same audio in one LiveKit room."
      />

      {!session ? (
        <div className="panel p-6">
          <p className="text-sm text-muted-foreground">
            Talk with Eden using your approved saved knowledge. The voice check asks a fixed document question with your microphone off, then ends automatically.
          </p>
          {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
          <Button className="mt-4" onClick={() => start()} disabled={busy}>
            {busy ? "Opening…" : "Open live session"}
          </Button>
          <Button className="mt-4 ml-3" variant="outline" onClick={() => start("knowledge-v1")} disabled={busy}>
            Run knowledge voice check
          </Button>
        </div>
      ) : (
        <Suspense fallback={<div className="panel p-6 text-sm text-muted-foreground">Loading the room…</div>}>
          <EdenRoom
            serverUrl={session.serverUrl}
            token={session.participantToken}
            microphoneEnabled={!session.acceptanceTest}
            onLeave={() => setSession(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
