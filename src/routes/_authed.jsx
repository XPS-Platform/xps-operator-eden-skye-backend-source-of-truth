import { Outlet, createFileRoute } from "@tanstack/react-router";
import { requireSignedIn, AuthGateError } from "@/components/auth/AuthGate";
import ConsoleShell from "@/components/console/ConsoleShell";

export const Route = createFileRoute("/_authed")({
  ssr: false,
  beforeLoad: requireSignedIn,
  errorComponent: AuthGateError,
  component: AuthedLayout,
});

function AuthedLayout() {
  return (
    <ConsoleShell>
      <Outlet />
    </ConsoleShell>
  );
}