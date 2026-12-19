import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { edenConfig } from "@/lib/eden-host.server";

export const edenStatus = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async () => {
    const cfg = edenConfig();
    return {
      livekit: Boolean(cfg.url && cfg.apiKey && cfg.apiSecret),
      admissionKey: Boolean(cfg.privateKey),
      hostToken: Boolean(cfg.hostToken),
    };
  });