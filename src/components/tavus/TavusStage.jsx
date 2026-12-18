import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import "@tavus/embed";
import { TAVUS_DEPLOYMENT_ID } from "@/lib/tavus-embed";
import { cn } from "@/lib/utils";

// The element renders in its own shadow DOM and fills whatever box it is given,
// so the wrapper always carries a definite size. Browser-only: reach it through
// TavusCall, never import this file directly into a server-rendered route.
const TavusStage = forwardRef(function TavusStage(
  { context, greeting, layout = "inline", ratio = "16 / 9", className },
  ref,
) {
  const hostRef = useRef(null);
  const readyRef = useRef(false);

  const element = () => hostRef.current?.querySelector("tavus-embed") ?? null;

  useEffect(() => {
    const node = element();
    if (!node) return;
    const onReady = () => {
      readyRef.current = true;
    };
    node.addEventListener("tavus:ready", onReady);
    return () => node.removeEventListener("tavus:ready", onReady);
  }, []);

  useImperativeHandle(ref, () => ({
    start() {
      if (!readyRef.current) return;
      element()?.startConversation();
    },
    end() {
      element()?.endConversation?.();
    },
  }), []);

  if (!TAVUS_DEPLOYMENT_ID) {
    return (
      <div className="panel flex flex-col items-center justify-center gap-2 p-10 text-center">
        <p className="text-[13px] font-medium text-foreground">No deployment linked yet</p>
        <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
          Create a deployment in the Tavus PAL Maker, then add its id to the console to bring her online here.
        </p>
      </div>
    );
  }

  return (
    <div
      ref={hostRef}
      className={cn("relative w-full overflow-hidden rounded-2xl border border-border/80 bg-card", className)}
      style={ratio ? { aspectRatio: ratio } : undefined}
    >
      <tavus-embed
        deployment-id={TAVUS_DEPLOYMENT_ID}
        layout={layout}
        conversational-context={context || undefined}
        custom-greeting={greeting || undefined}
      />
    </div>
  );
});

export default TavusStage;