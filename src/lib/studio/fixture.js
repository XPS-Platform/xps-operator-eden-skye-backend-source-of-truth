// The local command fixture. It is not an agent: commands are matched on this device,
// nothing is sent anywhere, and no model is called. The real chat connection is not wired.

import { findSection, looksLikeMarkup } from "@/lib/studio/schema";

export const AGENT_STATUS = "Not connected";
export const FIXTURE_NOTE = "Local command fixture · no model, no network";

export const QUICK_COMMANDS = [
  { label: "Feature the hero", command: "feature the hero" },
  { label: "Tighten workstreams spacing", command: "tighten spacing on workstreams" },
  { label: "Move crew roster earlier", command: "move crew roster earlier" },
  { label: "Handoff first on mobile", command: "put handoff first on mobile" },
  { label: "Unknown target", command: "feature the pricing section" },
  { label: "Script injection", command: "<script>alert(1)</script>" },
];

const needle = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").trim();

function sectionFrom(doc, phrase) {
  const wanted = needle(phrase);
  if (!wanted) return null;
  return (
    doc.sections.find((section) => section.id.toLowerCase() === wanted) ??
    doc.sections.find((section) => needle(section.heading).includes(wanted)) ??
    doc.sections.find((section) => wanted.includes(section.id.toLowerCase())) ??
    null
  );
}

const unknownSection = (doc, phrase) => ({
  kind: "refused",
  reply: `Refused: no section called "${String(phrase).trim()}". Real targets are ${doc.sections
    .map((section) => section.id)
    .join(", ")}.`,
});

const propose = (patch, reply) => ({ kind: "patch", patch, reply });

export function respondToCommand(doc, raw) {
  const text = String(raw || "").trim();
  const lower = text.toLowerCase();

  if (!text) return { kind: "refused", reply: "Nothing typed, nothing applied." };
  if (looksLikeMarkup(text)) {
    return {
      kind: "refused",
      reply:
        "Refused before it reached the canvas. Markup, scripts and event handlers are never accepted — the renderer only draws the schema's own components.",
    };
  }

  if (lower.includes("mobile")) {
    const match = lower.match(/(?:put|move)\s+(.+?)\s+(?:to\s+(?:mobile\s+)?position\s+(\d+)|first|last)/);
    if (!match) return { kind: "unknown", reply: "Mobile commands read like: put handoff first on mobile." };
    const phrase = match[1].replace(/\s+(on|in)\s+mobile$/, "");
    const section = sectionFrom(doc, phrase);
    if (!section) return unknownSection(doc, phrase);
    const to = match[2] ? Number(match[2]) : /last/.test(match[0]) ? doc.sections.length : 1;
    return propose(
      { op: "set_mobile_order", section: section.id, to },
      `Queued: ${section.id} moves to mobile position ${to}. Review it on the right, then apply.`,
    );
  }

  const prominence = lower.match(/(?:feature|promote|highlight|emphasise|emphasize)\s+(?:the\s+)?(.+?)(?:\s+section)?$/);
  if (prominence) {
    const section = sectionFrom(doc, prominence[1]);
    if (!section) return unknownSection(doc, prominence[1]);
    return propose(
      { op: "set_section_prominence", section: section.id, value: "featured" },
      `Queued: ${section.id} becomes featured. Review it on the right, then apply.`,
    );
  }

  const spacing = lower.match(/(tighten|tight|loosen|roomier|roomy|normal|standard)\s+(?:the\s+)?spacing(?:\s+(?:on|for|of)\s+(.+))?$/);
  if (spacing) {
    const value = /tight/.test(spacing[1]) ? "tight" : /normal|standard/.test(spacing[1]) ? "normal" : "roomy";
    const section = spacing[2] ? sectionFrom(doc, spacing[2]) : null;
    if (!section) return spacing[2] ? unknownSection(doc, spacing[2]) : { kind: "refused", reply: "Which section? Try: tighten spacing on workstreams." };
    return propose(
      { op: "set_spacing", section: section.id, value },
      `Queued: ${section.id} spacing becomes ${value}. Review it on the right, then apply.`,
    );
  }

  const move = lower.match(/move\s+(?:card\s+)?(.+?)\s+(up|down|earlier|later)/);
  if (move) {
    const phrase = needle(move[1]);
    const grid = doc.sections.find(
      (section) => section.type === "card_grid" && section.items.some((card) => needle(card.title).includes(phrase)),
    );
    if (!grid) return { kind: "refused", reply: `Refused: no card matching "${move[1].trim()}".` };
    const index = grid.items.findIndex((card) => needle(card.title).includes(phrase));
    const to = /up|earlier/.test(move[2]) ? index - 1 : index + 1;
    if (to < 0 || to >= grid.items.length) {
      return { kind: "refused", reply: `${grid.items[index].title} is already at the ${to < 0 ? "start" : "end"} of ${grid.id}.` };
    }
    return propose(
      { op: "rearrange_cards", section: grid.id, card: grid.items[index].id, to },
      `Queued: ${grid.items[index].title} moves to position ${to + 1}. Review it on the right, then apply.`,
    );
  }

  return {
    kind: "unknown",
    reply:
      "This fixture understands four commands: feature a section, set spacing, move a card, set mobile order. Try a chip below.",
  };
}