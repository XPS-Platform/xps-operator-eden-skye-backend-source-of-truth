// The studio screen schema: one versioned document, a closed set of components, and the
// token vocabulary the renderer is allowed to read. Pure data and checks; nothing renders here.

export const SCHEMA_NAME = "xps.studio/screen";
export const SCHEMA_VERSION = 1;

export const COMPONENT_TYPES = ["hero", "stat_strip", "card_grid", "note"];
export const PROMINENCE = ["standard", "featured", "compact"];
export const SPACING = ["tight", "normal", "roomy"];
export const THEME_TOKENS = {
  surface: ["charcoal", "ink"],
  accent: ["signal", "ember"],
  density: ["normal", "airy"],
};
export const LIMITS = { sections: 8, cards: 8 };

// The renderer never interprets HTML, so a value that looks like markup is refused
// before it can reach the document. This is a refusal check, not a sanitiser.
const MARKUP = /<\s*\/?\s*[a-z!]|on[a-z]+\s*=|javascript:|data:text\/html/i;

export const looksLikeMarkup = (value) => typeof value === "string" && MARKUP.test(value);
export const isAllowed = (list, value) => list.includes(value);
export const isPlainObject = (value) =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

export const findSection = (doc, id) => doc.sections.find((section) => section.id === id) ?? null;

export function createSampleDocument() {
  return {
    schema: SCHEMA_NAME,
    version: SCHEMA_VERSION,
    title: "Store launch readiness",
    theme: { surface: "charcoal", accent: "signal", density: "normal" },
    sections: [
      {
        id: "hero",
        type: "hero",
        prominence: "featured",
        spacing: "roomy",
        mobile_order: 1,
        heading: "Store 04 opens Monday",
        sub: "Signage, crew and pricing confirmed before the weekend handoff.",
      },
      {
        id: "signals",
        type: "stat_strip",
        prominence: "standard",
        spacing: "tight",
        mobile_order: 2,
        heading: "Readiness",
        items: [
          { id: "checklist", label: "Checklist", value: "9 of 12" },
          { id: "crew", label: "Crew", value: "6 of 6" },
          { id: "stock", label: "Stock", value: "82%" },
          { id: "signage", label: "Signage", value: "On site" },
        ],
      },
      {
        id: "workstreams",
        type: "card_grid",
        prominence: "standard",
        spacing: "normal",
        mobile_order: 3,
        heading: "Workstreams",
        sub: "Four streams must close before the readiness sheet is signed.",
        items: [
          { id: "brand", title: "Brand assets", body: "Exterior and interior marks approved.", owner: "Marketing" },
          { id: "pricing", title: "Pricing sheet", body: "Counter and contractor rates loaded.", owner: "Finance" },
          { id: "crew", title: "Crew roster", body: "Six confirmed, one floating.", owner: "People" },
          { id: "signage", title: "Signage install", body: "Crew booked Thursday morning.", owner: "Projects" },
        ],
      },
      {
        id: "handoff",
        type: "note",
        prominence: "compact",
        spacing: "normal",
        mobile_order: 4,
        heading: "Handoff",
        sub: "The store manager signs the readiness sheet Sunday at 18:00.",
      },
    ],
  };
}

export function validateDocument(doc) {
  const errors = [];
  if (!isPlainObject(doc)) return { ok: false, errors: ["The document must be an object."] };
  if (doc.schema !== SCHEMA_NAME) errors.push(`Unknown schema "${doc.schema}".`);
  if (doc.version !== SCHEMA_VERSION) errors.push(`Unsupported version "${doc.version}".`);
  if (typeof doc.title !== "string" || !doc.title.trim()) errors.push("The document needs a title.");
  if (looksLikeMarkup(doc.title)) errors.push("The title carries markup.");

  const theme = doc.theme ?? {};
  for (const [token, allowed] of Object.entries(THEME_TOKENS)) {
    if (!isAllowed(allowed, theme[token])) errors.push(`Theme token "${token}" is not allowed.`);
  }

  const sections = Array.isArray(doc.sections) ? doc.sections : [];
  if (!sections.length) errors.push("The document needs at least one section.");
  if (sections.length > LIMITS.sections) errors.push(`At most ${LIMITS.sections} sections.`);

  const ids = new Set();
  for (const section of sections) {
    if (!section?.id || ids.has(section.id)) errors.push(`Section id "${section?.id}" is missing or repeated.`);
    ids.add(section?.id);
    if (!isAllowed(COMPONENT_TYPES, section?.type)) errors.push(`Unknown component "${section?.type}".`);
    if (!isAllowed(PROMINENCE, section?.prominence)) errors.push(`Unknown prominence on "${section?.id}".`);
    if (!isAllowed(SPACING, section?.spacing)) errors.push(`Unknown spacing on "${section?.id}".`);
    if (!Number.isInteger(section?.mobile_order)) errors.push(`Mobile order missing on "${section?.id}".`);
    for (const value of [section?.heading, section?.sub]) {
      if (looksLikeMarkup(value)) errors.push(`Markup in section "${section?.id}".`);
    }
    if (section?.type === "card_grid") {
      const items = Array.isArray(section.items) ? section.items : [];
      if (items.length > LIMITS.cards) errors.push(`At most ${LIMITS.cards} cards.`);
      for (const card of items) {
        if (looksLikeMarkup(card?.title) || looksLikeMarkup(card?.body)) {
          errors.push(`Markup in card "${card?.id}".`);
        }
      }
    }
  }

  return { ok: errors.length === 0, errors };
}