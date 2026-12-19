import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { requireUserRoute } from "@/lib/auth-middleware";
import { sendSms } from "@/lib/twilio.server";
import { maySendAsEden } from "@/lib/eden-twilio.server";

const Body = z.object({
  to: z.string().min(7).max(24),
  body: z.string().min(1).max(1600),
  media: z.array(z.string().max(600)).max(10).optional(),
});

// Eden's send-text tool: one text or picture message from the business number.
export const Route = createFileRoute("/api/eden/send-text")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      POST: async ({ request, context }) => {
        if (!maySendAsEden(context.user)) {
          return Response.json({ error: "Only an owner can send as Eden" }, { status: 403 });
        }
        const parsed = Body.safeParse(await request.json().catch(() => ({})));
        if (!parsed.success) {
          return Response.json({ error: "Need a phone number and the message text" }, { status: 400 });
        }
        try {
          const result = await sendSms(parsed.data);
          return Response.json({ sent: true, ...result });
        } catch (error) {
          return Response.json({ sent: false, error: String(error?.message ?? "Send failed") }, { status: 502 });
        }
      },
    },
  },
});