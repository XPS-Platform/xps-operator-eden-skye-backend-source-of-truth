import { createFileRoute } from "@tanstack/react-router";
import TavusCall from "@/components/tavus/TavusCall";

export const Route = createFileRoute("/_authed/talk")({
  ssr: false,
  head: () => ({ meta: [{ title: "Talk to her — Operator" }] }),
  component: TalkPage,
});

// The call owns the screen: the embed is given the whole content area and
// arranges its own preview, device check, call and after-call screens.
function TalkPage() {
  return (
    <div className="flex h-[calc(100dvh-7rem)] min-h-[560px] flex-col">
      <TavusCall
        layout="full-screen"
        ratio={null}
        className="h-full rounded-2xl"
        greeting="Hey — I'm here. What do you need?"
      />
    </div>
  );
}