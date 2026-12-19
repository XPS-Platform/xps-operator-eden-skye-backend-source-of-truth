// A disposable local store used only by the reference loop's tests.
// It is deliberately synchronous between check and write, which is what makes
// insertIfAbsent and updateIf genuinely atomic here — the property the hosted
// entity API does not offer. `put` exists to model entities.create (unconditional),
// so the check-then-create hazard can be reproduced honestly.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const clone = (value) => structuredClone(value);

export function createStore({ writer_id = "writer-1", path = "" } = {}) {
  const state = path && existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : { collections: {} };
  state.collections ??= {};
  const col = (name) => (state.collections[name] ??= {});

  return {
    writer_id,
    path,

    assertWriter(id) {
      if (String(id) !== writer_id) {
        const error = new Error("WRITER_CONFLICT");
        error.code = "WRITER_CONFLICT";
        throw error;
      }
    },

    async insertIfAbsent(name, key, row) {
      const bucket = col(name);
      if (Object.hasOwn(bucket, key)) return { inserted: false, row: clone(bucket[key]) };
      bucket[key] = { ...clone(row), _key: key };
      return { inserted: true, row: clone(bucket[key]) };
    },

    // Unconditional create, exactly like entities.create: no uniqueness guarantee.
    async put(name, key, row) {
      col(name)[key] = { ...clone(row), _key: key };
      return { row: clone(col(name)[key]) };
    },

    async get(name, key) {
      const row = col(name)[key];
      return row ? clone(row) : null;
    },

    async findOne(name, predicate) {
      for (const row of Object.values(col(name))) if (predicate(row)) return clone(row);
      return null;
    },

    async updateIf(name, key, predicate, patch) {
      const bucket = col(name);
      const current = bucket[key];
      if (!current) return { updated: false, row: null };
      if (!predicate(current)) return { updated: false, row: clone(current) };
      bucket[key] = { ...current, ...clone(patch) };
      return { updated: true, row: clone(bucket[key]) };
    },

    async list(name) {
      return Object.values(col(name)).map(clone);
    },

    async count(name) {
      return Object.keys(col(name)).length;
    },

    save() {
      if (!path) return false;
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, JSON.stringify(state, null, 2));
      return true;
    },
  };
}