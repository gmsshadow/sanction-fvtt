/**
 * Build the system's compendium packs.
 *   node tools/build-packs.mjs          write packs/_source JSON from tools/pack-data, then compile to LevelDB
 *   node tools/build-packs.mjs --source only write the JSON source
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compilePack } from "@foundryvtt/foundryvtt-cli";
import { coreGenre, coreNpcs, coreTables, coreMacros, coreJournal } from "./pack-data/core.mjs";
import { gifGenre, gifAbilities, gifGear, gifCantrips, gifItemFolders, gifTables, gifJournal } from "./pack-data/gif.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = path.join(ROOT, "packs/_source");
const OUT = path.join(ROOT, "packs");

/** Collection names used in LevelDB keys. */
const COLLECTION = { Item: "items", Actor: "actors", RollTable: "tables", Macro: "macros", JournalEntry: "journal", Folder: "folders" };
const EMBEDDED = { results: "tables.results", pages: "journal.pages", items: "actors.items", effects: "items.effects" };

function withKeys(doc, type) {
  const d = structuredClone(doc);
  d._key = `!${COLLECTION[type]}!${d._id}`;
  for (const [field, coll] of Object.entries(EMBEDDED)) {
    if (!Array.isArray(d[field])) continue;
    d[field] = d[field].map(e => ({ ...e, _key: `!${coll}!${d._id}.${e._id}` }));
  }
  return d;
}

const PACKS = {
  genres: { type: "Item", docs: [coreGenre, gifGenre] },
  "core-npcs": { type: "Actor", docs: coreNpcs },
  "core-tables": { type: "RollTable", docs: coreTables },
  "core-macros": { type: "Macro", docs: coreMacros },
  "core-rules": { type: "JournalEntry", docs: coreJournal },
  "gif-items": { type: "Item", docs: [...gifAbilities, ...gifGear, ...gifCantrips], folders: gifItemFolders },
  "gif-tables": { type: "RollTable", docs: gifTables },
  "gif-journal": { type: "JournalEntry", docs: gifJournal }
};

const sourceOnly = process.argv.includes("--source");

for (const [name, { type, docs, folders = [] }] of Object.entries(PACKS)) {
  const dir = path.join(SOURCE, name);
  await fs.rm(dir, { recursive: true, force: true });
  await fs.mkdir(dir, { recursive: true });
  const ids = new Set();
  for (const doc of docs) {
    if (ids.has(doc._id)) throw new Error(`Duplicate id ${doc._id} (${doc.name}) in ${name}`);
    ids.add(doc._id);
    const slug = doc.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    await fs.writeFile(path.join(dir, `${slug}_${doc._id}.json`), `${JSON.stringify(withKeys(doc, type), null, 2)}\n`);
  }
  for (const folder of folders) {
    await fs.writeFile(path.join(dir, `_folder_${folder.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}_${folder._id}.json`), `${JSON.stringify(withKeys(folder, "Folder"), null, 2)}\n`);
  }
  if (!sourceOnly) {
    const out = path.join(OUT, name);
    await fs.rm(out, { recursive: true, force: true });
    await compilePack(dir, out, { log: false });
  }
  console.log(`${name}: ${docs.length} ${type}${docs.length === 1 ? "" : "s"}${folders.length ? `, ${folders.length} folders` : ""}`);
}
