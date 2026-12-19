import { createFileRoute } from "@tanstack/react-router";
import TavusCall from "@/components/tavus/TavusCall";

export const Route = createFileRoute("/_authed/live")({
  ssr: false,
  head: () => ({ meta: [{ title: "Live — Eden" }] }),
  component: LivePage,
});

// One conversation, nothing to admit anyone into. Tavus runs the call and speaks
// with the realtime voice, so the page only holds the embed.
function LivePage() {
  return (
    <div className="flex h-[calc(100dvh-7rem)] min-h-[560px] flex-col">
      <TavusCall
        layout="full-screen"
        ratio={null}
        className="h-full rounded-2xl"
        greeting="Hey — it's Eden. What's going on?"
      />
    </div>
  );
}