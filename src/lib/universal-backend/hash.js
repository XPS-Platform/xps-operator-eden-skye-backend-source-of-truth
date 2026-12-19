// One hashing and one canonicalisation for the whole reference loop.
// canonicalJson comes from the existing Transformer, so a packet hashed here and
// a work order hashed there can never disagree about key order or encoding.
import { canonicalJson } from "../transformer/core.js";

export { canonicalJson };

export async function sha256(value) {
  const text = typeof value === "string" ? value : canonicalJson(value);
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((n) => n.toString(16).padStart(2, "0")).join("");
}

export const iso = (ms) => new Date(ms).toISOString();