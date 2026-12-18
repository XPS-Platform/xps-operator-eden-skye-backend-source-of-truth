import { Suspense, forwardRef, lazy } from "react";
import { ClientOnly } from "@tanstack/react-router";

// The embed touches browser APIs the moment it registers, so it is loaded only
// in the browser. Importing our own wrapper lazily keeps the package out of the
// server bundle while the package itself is imported once, statically, inside it.
const TavusStage = lazy(() => import("@/components/tavus/TavusStage"));

const Skeleton = () => (
  <div className="panel flex items-center justify-center p-10">
    <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Loading her</p>
  </div>
);

const TavusCall = forwardRef(function TavusCall(props, ref) {
  return (
    <ClientOnly fallback={<Skeleton />}>
      <Suspense fallback={<Skeleton />}>
        <TavusStage ref={ref} {...props} />
      </Suspense>
    </ClientOnly>
  );
});

export default TavusCall;