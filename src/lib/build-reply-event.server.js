// The agent build reply event. The payload carries only what the test needs:
// the work id, a deterministic event id, the reply id, and the status.
// No transcript, no credentials.
import { createHash } from "node:crypto";

// The one name I had to assume: the identifier for the XPS build conversation.
// Confirm it and change it here if the real handle differs.
export const XPS_BUILD_CONVERSATION = "xps-build";

export const isXpsBuildConversation = (conversation) =>
  String(conversation || "").trim().toLowerCase() === XPS_BUILD_CONVERSATION;

// The same reply in the same status always produces the same event id, so a
// replay is recognisably the same event rather than a new one.
export function buildReplyEvent({ workId, replyId, status, conversation }) {
  if (!workId || !replyId) throw new Error("work id and reply id are required");
  if (!isXpsBuildConversation(conversation)) return null;
  const event_id = createHash("sha256")
    .update(`${workId}:${replyId}:${status}`)
    .digest("hex")
    .slice(0, 32);
  return Object.freeze({
    event: "agent.build.reply",
    work_id: workId,
    event_id,
    reply_id: replyId,
    status,
  });
}