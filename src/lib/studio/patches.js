// The only four ways the canvas may change. Every patch is validated against the live
// document before it is applied, and applied by pure copy — no mutation, no side effects.

import {
  PROMINENCE,
  SPACING,
  findSection,
  isAllowed,
  isPlainObject,
  looksLikeMarkup,
} from "@/lib/studio/schema";

export const PATCH_OPS = {
  set_section_prominence: { keys: ["op", "section", "value"], label: "Set section prominence" },
  set_spacing: { keys: ["op", "section", "value"], label: "Set section spacing" },
  rearrange_cards: { keys: ["op", "section", "card", "to"], label: "Rearrange cards" },
  set_mobile_order: { keys: ["op", "section", "to"], label: "Set mobile order" },
};

const cardsOf = (section) => (Array.isArray(section?.items) ? section.items : []);

export function validatePatch(doc, patch) {
  if (!isPlainObject(patch)) return { ok: false, error: "A patch must be a plain object." };

  const spec = PATCH_OPS[patch.op];
  if (!spec) {
    return {
      ok: false,
      error: `Unknown operation "${String(patch.op)}". Allowed: ${Object.keys(PATCH_OPS).join(", ")}.`,
    };
  }

  const extra = Object.keys(patch).filter((key) => !spec.keys.includes(key));
  if (extra.length) {
    return { ok: false, error: `Unexpected field "${extra[0]}". A ${patch.op} patch carries only ${spec.keys.join(", ")}.` };
  }
  const missing = spec.keys.filter((key) => !(key in patch));
  if (missing.length) return { ok: false, error: `Missing field "${missing[0]}".` };

  for (const key of spec.keys) {
    if (key !== "to" && looksLikeMarkup(patch[key])) {
      return { ok: false, error: "Markup, scripts and event handlers are never accepted in a patch." };
    }
  }

  const section = findSection(doc, patch.section);
  if (!section) return { ok: false, error: `Unknown section "${String(patch.section)}".` };

  if (patch.op === "set_section_prominence" && !isAllowed(PROMINENCE, patch.value)) {
    return { ok: false, error: `Prominence must be one of ${PROMINENCE.join(", ")}.` };
  }
  if (patch.op === "set_spacing" && !isAllowed(SPACING, patch.value)) {
    return { ok: false, error: `Spacing must be one of ${SPACING.join(", ")}.` };
  }

  if (patch.op === "rearrange_cards") {
    const cards = cardsOf(section);
    const from = cards.findIndex((card) => card.id === patch.card);
    if (from === -1) return { ok: false, error: `Unknown card "${String(patch.card)}" in ${section.id}.` };
    if (!Number.isInteger(patch.to) || patch.to < 0 || patch.to >= cards.length) {
      return { ok: false, error: `Card position must be a whole number from 0 to ${cards.length - 1}.` };
    }
  }

  if (patch.op === "set_mobile_order") {
    const total = doc.sections.length;
    if (!Number.isInteger(patch.to) || patch.to < 1 || patch.to > total) {
      return { ok: false, error: `Mobile position must be a whole number from 1 to ${total}.` };
    }
  }

  return { ok: true };
}

export function applyPatch(doc, patch) {
  const check = validatePatch(doc, patch);
  if (!check.ok) return check;

  const next = JSON.parse(JSON.stringify(doc));
  const section = next.sections.find((entry) => entry.id === patch.section);

  if (patch.op === "set_section_prominence") section.prominence = patch.value;
  if (patch.op === "set_spacing") section.spacing = patch.value;

  if (patch.op === "rearrange_cards") {
    const from = section.items.findIndex((card) => card.id === patch.card);
    const [card] = section.items.splice(from, 1);
    section.items.splice(patch.to, 0, card);
  }

  if (patch.op === "set_mobile_order") {
    const ordered = next.sections
      .filter((entry) => entry.id !== section.id)
      .sort((a, b) => a.mobile_order - b.mobile_order);
    ordered.splice(patch.to - 1, 0, section);
    ordered.forEach((entry, index) => {
      entry.mobile_order = index + 1;
    });
  }

  return { ok: true, doc: next };
}

// What the review shows: the target and its value before and after.
export function describePatch(doc, patch) {
  const section = findSection(doc, patch.section);
  const target = section?.heading || section?.id || String(patch.section ?? "");

  if (patch.op === "set_section_prominence") {
    return { label: PATCH_OPS[patch.op].label, target, before: section.prominence, after: patch.value };
  }
  if (patch.op === "set_spacing") {
    return { label: PATCH_OPS[patch.op].label, target, before: section.spacing, after: patch.value };
  }
  if (patch.op === "rearrange_cards") {
    const cards = cardsOf(section);
    const from = cards.findIndex((card) => card.id === patch.card);
    const card = cards[from];
    return {
      label: PATCH_OPS[patch.op].label,
      target: `${target} · ${card?.title ?? patch.card}`,
      before: `position ${from + 1}`,
      after: `position ${patch.to + 1}`,
    };
  }
  return {
    label: PATCH_OPS[patch.op].label,
    target: `${target} · mobile`,
    before: `position ${section?.mobile_order ?? "?"}`,
    after: `position ${patch.to}`,
  };
}