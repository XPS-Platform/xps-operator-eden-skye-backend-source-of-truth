import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { requireUserRoute } from "@/lib/auth-middleware";
import { placeCall } from "@/lib/twilio.server";
import { maySendAsEden } from "@/lib/eden-twilio.server";

const Body = z.object({
  to: z.string().min(7).max(24),
  message: z.string().min(1).max(600),
});

// Eden's place-call tool: rings one number and speaks a short message.
export const Route = createFileRoute("/api/eden/place-call")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      POST: async ({ request, context }) => {
        if (!maySendAsEden(context.user)) {
          return Response.json({ error: "Only an owner can call as Eden" }, { status: 403 });
        }
        const parsed = Body.safeParse(await request.json().catch(() => ({})));
        if (!parsed.success) {
          return Response.json({ error: "Need a phone number and what to say" }, { status: 400 });
        }
        try {
          const result = await placeCall(parsed.data);
          return Response.json({ placed: true, ...result });
        } catch (error) {
          return Response.json({ placed: false, error: String(error?.message ?? "Call failed") }, { status: 502 });
        }
      },
    },
  },
});