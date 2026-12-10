/**
 * Turn a genre exported from the Genre Builder ("Export JSON") into a Foundry compendium module
 * that depends on the Sanction system, ready to publish from its own repository.
 *
 *   node tools/genre-to-module.mjs <exported-genre.json> <output-folder> [module-id]
 *
 * The output has module.json, packs/_source/genres/<genre>.json and, when the Foundry CLI is installed,
 * a compiled packs/genres LevelDB. Add Actors, Journals or more Items to packs/_source and rebuild as needed.
 */
import fs from "node:fs/promises";
import path from "node:path";

const [, , input, outDir, idArg] = process.argv;
if (!input || !outDir) {
  console.error("Usage: node tools/genre-to-module.mjs <exported-genre.json> <output-folder> [module-id]");
  process.exit(1);
}

const genre = JSON.parse(await fs.readFile(input, "utf8"));
if (genre.type !== "genre") throw new Error("That file isn't a Sanction genre export.");
const slug = (idArg ?? `sanction-${genre.name}`).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const system = JSON.parse(await fs.readFile(new URL("../system.json", import.meta.url), "utf8"));

genre._id ??= Math.random().toString(36).slice(2, 18).padEnd(16, "x");
genre._key = `!items!${genre._id}`;
genre.flags ??= {};
genre.flags.sanction = { ...(genre.flags.sanction ?? {}), genreId: slug };

const manifest = {
  id: slug,
  title: genre.name,
  description: `A Genre Setup for Sanction: ${genre.name}.`,
  version: "1.0.0",
  compatibility: { minimum: "14", verified: system.compatibility.verified },
  authors: [{ name: "" }],
  relationships: { systems: [{ id: "sanction", type: "system", compatibility: { minimum: system.version } }] },
  packs: [{ name: "genres", label: `${genre.name}: Genre Setup`, path: "packs/genres", type: "Item", system: "sanction", ownership: { PLAYER: "OBSERVER", ASSISTANT: "OWNER" } }],
  packFolders: [{ name: genre.name, sorting: "m", packs: ["genres"] }],
  url: "",
  manifest: "",
  download: ""
};

const src = path.join(outDir, "packs/_source/genres");
await fs.mkdir(src, { recursive: true });
await fs.writeFile(path.join(outDir, "module.json"), `${JSON.stringify(manifest, null, 2)}\n`);
await fs.writeFile(path.join(src, `${slug}_${genre._id}.json`), `${JSON.stringify(genre, null, 2)}\n`);

try {
  const { compilePack } = await import("@foundryvtt/foundryvtt-cli");
  await compilePack(src, path.join(outDir, "packs/genres"), { log: false });
  console.log(`Built ${outDir}/packs/genres`);
} catch {
  console.log("Foundry CLI not found: run `npx @foundryvtt/foundryvtt-cli package pack` to compile the pack.");
}
console.log(`Module "${slug}" written to ${outDir}. Install it in Data/modules/${slug}, then in a Sanction world open Compendium Packs, import the genre and press Make active.`);
