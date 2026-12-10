import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { gifGenre, gifAbilities, gifTables } from "../tools/pack-data/gif.mjs";
import { coreNpcs } from "../tools/pack-data/core.mjs";
import { findRow } from "../module/helpers/steps.mjs";

test(".GIF has three d4 Lifepath tables with 32 Abilities (core p 42)", () => {
  const tables = gifGenre.system.lifepath.tables;
  assert.equal(tables.length, 3);
  for (const t of tables) for (let n = 1; n <= 4; n++) assert.ok(findRow(t.entries, n), `${t.label} covers ${n}`);
  const abilities = new Set(tables.flatMap(t => t.entries.flatMap(e => e.abilities)));
  assert.equal(abilities.size, 32);
  assert.equal(gifAbilities.length, 32);
  assert.ok(gifAbilities.every(a => a.system.resource), "every Ability has a Resource");
});

test(".GIF Specialty sets every Resource (core p 15)", () => {
  const rogue = gifGenre.system.lifepath.tables[0].entries.find(e => e.name === "Rogue");
  assert.deepEqual(rogue.resources, { physical: 2, mental: 1, willpower: 0 });
  for (const e of gifGenre.system.lifepath.tables[0].entries) assert.equal(Object.keys(e.resources).length, 3);
});

test(".GIF gear tables cover 1d6 for every Specialty", () => {
  const specialties = gifGenre.system.lifepath.tables[0].entries.map(e => e.name);
  for (const s of specialties) {
    const t = gifGenre.system.gear.tables.find(x => x.entry === s);
    assert.ok(t, s);
    for (let n = 1; n <= 6; n++) assert.ok(findRow(t.rows, n));
  }
});

test("Cantrips cover 1d20 and Ego rolls against Reputation", () => {
  const cantrips = gifGenre.system.elements.find(e => e.key === "cantrips");
  for (let n = 1; n <= 20; n++) assert.ok(findRow(cantrips.outcomes, n));
  const ego = gifGenre.system.elements.find(e => e.key === "ego");
  assert.equal(ego.step, 4);
  assert.equal(ego.scope, "party");
  assert.equal(ego.targetCounter, "reputation");
});

test("sample Threats have a full d8 Hit Resolution table", () => {
  assert.equal(coreNpcs.length, 6);
  for (const n of coreNpcs) for (let r = 1; r <= 8; r++) assert.ok(findRow(n.system.hitResolution.rows, r), `${n.name} ${r}`);
});

test("roll tables have contiguous ranges", () => {
  for (const t of gifTables) {
    const faces = Number(t.formula.match(/d(\d+)/)[1]);
    for (let n = 1; n <= faces; n++) assert.ok(t.results.some(r => n >= r.range[0] && n <= r.range[1]), `${t.name} ${n}`);
  }
});

test("system.json packs exist on disk and source is built", () => {
  const root = path.resolve(import.meta.dirname, "..");
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "system.json"), "utf8"));
  for (const p of manifest.packs) {
    assert.ok(fs.existsSync(path.join(root, "packs/_source", p.name)), `source for ${p.name}`);
  }
  for (const f of manifest.packFolders) for (const p of f.packs) assert.ok(manifest.packs.some(x => x.name === p), `folder pack ${p}`);
});
