// Resolves the app's "@/..." import alias for node --test, so the tests exercise
// the real Transformer sources rather than a copy of them.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const srcRoot = new URL("../../src/", import.meta.url);

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    const target = new URL(specifier.slice(2), srcRoot);
    // Vite resolves extensionless imports; Node does not. Try the .js sibling.
    if (!/\.[cm]?jsx?$/.test(target.pathname) && existsSync(`${fileURLToPath(target)}.js`)) {
      return nextResolve(`${target.href}.js`, context);
    }
    return nextResolve(target.href, context);
  }
  return nextResolve(specifier, context);
}