/**
 * Smoke test the data models against a minimal stand-in for foundry.data.fields,
 * so a typo in a schema fails here rather than at world load.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

class Field {
  constructor(a, b) {
    this.options = (a && !(a instanceof Field) && typeof a === "object" && !Array.isArray(a)) ? a : (b ?? {});
    this.inner = a instanceof Field || (a && typeof a === "object" && Object.values(a).every(v => v instanceof Field)) ? a : null;
  }
  initial() {
    const i = this.options.initial;
    return typeof i === "function" ? i() : i;
  }
}
class SchemaField extends Field {
  constructor(fields, opts) { super(opts ?? {}); this.fields = fields; }
  initial() { return Object.fromEntries(Object.entries(this.fields).map(([k, f]) => [k, f.initial()])); }
}
class ArrayField extends Field {
  constructor(el, opts = {}) { super(opts); this.element = el; }
  initial() { return this.options.initial ? super.initial() : []; }
}
const fields = {
  SchemaField, ArrayField,
  StringField: class extends Field {}, NumberField: class extends Field {}, BooleanField: class extends Field {},
  HTMLField: class extends Field {}, ObjectField: class extends Field { initial() { return {}; } },
  TypedObjectField: class extends Field { initial() { return {}; } }
};
globalThis.foundry = {
  data: { fields },
  abstract: { TypeDataModel: class {} },
  utils: { deepClone: v => structuredClone(v) }
};

const genre = await import("../module/data/genre.mjs");
const actors = await import("../module/data/actors.mjs");

function walk(field, path, out) {
  if (field instanceof SchemaField) for (const [k, f] of Object.entries(field.fields)) walk(f, `${path}.${k}`, out);
  else if (field instanceof ArrayField) walk(field.element, `${path}[]`, out);
  out.push(path);
  return out;
}

test("genre schema builds with core defaults", () => {
  const schema = new SchemaField(genre.GenreData.defineSchema());
  const init = schema.initial();
  assert.equal(init.resources.length, 3);
  assert.deepEqual(init.resources.map(r => r.key), ["physical", "mental", "willpower"]);
  assert.equal(init.harm.hits, 3);
  assert.equal(init.creation.points, 3);
  assert.equal(init.creation.maxStep, 3, "no D12 at creation");
  assert.equal(init.harm.hitResolution.rows.length, 4);
  assert.equal(init.lifepath.tables.length, 3);
  assert.equal(init.advancement.abilityCost, 3);
  assert.equal(init.advancement.resourceCost, 5);
  assert.equal(init.fortune.tally, 2);
  assert.deepEqual(init.lifepath.restricted, { label: "", max: 0, abilities: [] }, "no restricted Abilities by default");
  assert.ok(walk(schema, "system", []).length > 50);
});

test("actor and item schemas build", () => {
  for (const M of [actors.CharacterData, actors.NpcData, actors.PartyData, actors.AbilityData, actors.GearData, actors.ConsequenceData, actors.PowerData]) {
    const schema = new SchemaField(M.defineSchema());
    assert.doesNotThrow(() => schema.initial(), M.name);
  }
  const npc = new SchemaField(actors.NpcData.defineSchema()).initial();
  assert.equal(npc.hitResolution.rows.length, 4);
  assert.equal(npc.resistance, -1);
});

test("system.json document types match the data models", async () => {
  const fs = await import("node:fs");
  const manifest = JSON.parse(fs.readFileSync(new URL("../system.json", import.meta.url)));
  const src = fs.readFileSync(new URL("../module/sanction.mjs", import.meta.url), "utf8");
  for (const type of [...Object.keys(manifest.documentTypes.Actor), ...Object.keys(manifest.documentTypes.Item)]) {
    assert.ok(new RegExp(`\\b${type}: \\w+Data\\b`).test(src), `${type} registered`);
  }
});

test("restricted Abilities are matched by name, case-insensitively", () => {
  const g = Object.create(genre.GenreData.prototype);
  g.lifepath = { restricted: { label: "Supernatural", max: 1, abilities: ["Visions", "Spirit"] } };
  assert.equal(g.isRestricted("visions"), true);
  assert.equal(g.isRestricted("Gossip"), false);
  assert.equal(g.restrictedCount(["Visions", "Gossip", "Spirit"]), 2);
  g.lifepath.restricted.max = 0;
  assert.equal(g.isRestricted("Visions"), false, "max 0 turns the limit off");
});
