// The voice console's real controls, and the exact bounds the signed mixer uses.
// Pure data and arithmetic: no React, no browser APIs, no records.
//
// warmth, brevity and space are the three values the app signs into the call
// ticket. The worker's admission schema accepts integers 0-2 and nothing else,
// so the UI clamps to the same range before it is ever signed.

export const FADER_MIN = 0;
export const FADER_MAX = 2;
export const FADER_CENTER = 1;

export const MIX_KEYS = ["warmth", "brevity", "space"];
export const MIX_DEFAULTS = Object.freeze({ warmth: 1, brevity: 1, space: 1 });

export const OUTPUT_MIN = 0;
export const OUTPUT_MAX = 100;
export const OUTPUT_DEFAULT = 100;

export const OUTPUT_CONTROL = Object.freeze({
  id: "output",
  label: "Eden’s volume",
  low: "Silent",
  high: "Full",
  effect: "How loud she is in your speakers. Applies during the call.",
});

export const NEXT_CALL_CONTROLS = Object.freeze([
  Object.freeze({
    id: "warmth",
    label: "Warmth",
    low: "Composed",
    high: "Expressive",
    captions: Object.freeze(["Composed", "Friendly", "Expressive"]),
    effect: "How much friendliness and feeling come through.",
  }),
  Object.freeze({
    id: "brevity",
    label: "Brevity",
    low: "More detail",
    high: "Brief",
    captions: Object.freeze(["More detail", "Balanced", "Brief"]),
    effect: "How long she answers before she stops and waits.",
  }),
  Object.freeze({
    id: "space",
    label: "Space to think",
    low: "Brisk",
    high: "More room",
    captions: Object.freeze(["Brisk", "Natural", "More room"]),
    effect: "How much quiet she leaves after an unfinished thought.",
  }),
]);

const asNumber = (value) => {
  const number = typeof value === "string" && value.trim() ? Number(value) : value;
  return Number.isFinite(number) ? Math.round(number) : null;
};

export function clampFader(value) {
  const number = asNumber(value);
  return number === null ? FADER_CENTER : Math.min(FADER_MAX, Math.max(FADER_MIN, number));
}

export function clampOutput(value) {
  const number = asNumber(value);
  return number === null ? OUTPUT_DEFAULT : Math.min(OUTPUT_MAX, Math.max(OUTPUT_MIN, number));
}

// Exactly the three signed keys, in range. Anything else is dropped, never sent.
export function normalizeMix(value) {
  const source = value && typeof value === "object" ? value : {};
  return {
    warmth: clampFader(source.warmth),
    brevity: clampFader(source.brevity),
    space: clampFader(source.space),
  };
}

export function mixCaption(id, value) {
  const control = NEXT_CALL_CONTROLS.find((entry) => entry.id === id);
  return control ? control.captions[clampFader(value)] : String(value);
}

export function mixIsDefault(value) {
  const mix = normalizeMix(value);
  return MIX_KEYS.every((key) => mix[key] === MIX_DEFAULTS[key]);
}