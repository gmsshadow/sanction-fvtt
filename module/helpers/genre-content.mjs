/**
 * "Review and generate": turn a genre into world content.
 * Creates (or refreshes) Ability items, RollTables for every table in the genre, and a rules Journal,
 * all inside folders named after the genre.
 */
import { SANCTION } from "../config.mjs";
import { stepLabel } from "./steps.mjs";

const esc = s => foundry.utils.escapeHTML?.(String(s ?? "")) ?? String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

async function ensureFolder(name, type, color) {
  return game.folders.find(f => f.type === type && f.name === name)
    ?? Folder.create({ name, type, color });
}

/** Build RollTable data from rows with min/max. */
export function tableData(name, formula, rows, textFor) {
  return {
    name,
    formula: formula || `1d${Math.max(...rows.map(r => r.max), 1)}`,
    replacement: true,
    displayRoll: true,
    results: rows.map(r => {
      const text = textFor(r);
      return { type: CONST.TABLE_RESULT_TYPES.TEXT, name: text.name, description: text.description ?? "", range: [r.min, r.max], weight: Math.max(1, r.max - r.min + 1) };
    })
  };
}

export async function generateGenreContent(genreItem) {
  const g = genreItem.system;
  const label = genreItem.name;
  const color = g.identity.colors.primary;

  // Abilities
  const abilityFolder = await ensureFolder(`${label}: ${g.identity.terms.abilities}`, "Item", color);
  const existing = new Set(game.items.filter(i => i.type === "ability" && i.folder?.id === abilityFolder.id).map(i => i.name));
  const shipped = await packageAbilities(genreItem);
  const toCreate = g.allAbilities.filter(a => !existing.has(a.name)).map(a => {
    const data = shipped.get(a.name.toLowerCase());
    if (data) return { ...data, folder: abilityFolder.id };
    return { name: a.name, type: "ability", folder: abilityFolder.id, system: { source: a.entry, resource: g.lifepath.abilityResources?.[a.name] ?? "" } };
  });
  if (toCreate.length) await Item.createDocuments(toCreate);

  // RollTables
  const tableFolder = await ensureFolder(`${label}: Tables`, "RollTable", color);
  const tables = [];
  for (const t of g.lifepath.tables) {
    if (!t.entries.length) continue;
    tables.push(tableData(`${label}: ${t.label}`, t.formula, t.entries, e => ({
      name: e.name,
      description: [e.description, e.abilities.length ? `<em>${e.abilities.join(", ")}</em>` : ""].filter(Boolean).join("<br>")
    })));
  }
  for (const t of g.gear.tables) {
    if (!t.rows.length) continue;
    tables.push(tableData(`${label}: ${t.label || t.entry} ${g.identity.terms.gear}`, t.formula, t.rows, r => ({
      name: r.supply >= 0 ? `${r.name} [SD ${stepLabel(r.supply)}]` : r.name
    })));
  }
  for (const el of g.elements) {
    if (!el.outcomes.length) continue;
    tables.push(tableData(`${label}: ${el.label}`, el.formula, el.outcomes, o => ({ name: o.name, description: o.description })));
  }
  if (g.harm.hitResolution.rows.length) {
    tables.push(tableData(`${label}: Hit Resolution`, g.harm.hitResolution.formula, g.harm.hitResolution.rows, r => ({
      name: `${SANCTION.suits[r.suit] ?? ""} ${r.action}`.trim(), description: r.effect
    })));
  }
  for (const data of tables) {
    const old = game.tables.find(t => t.name === data.name && t.folder?.id === tableFolder.id);
    if (old) await old.delete();
    data.folder = tableFolder.id;
  }
  if (tables.length) await RollTable.createDocuments(tables);

  // Journal
  const journalFolder = await ensureFolder(label, "JournalEntry", color);
  const name = `${label}: Genre Guide`;
  const old = game.journal.find(j => j.name === name && j.folder?.id === journalFolder.id);
  if (old) await old.delete();
  await JournalEntry.create({ name, folder: journalFolder.id, pages: genreJournalPages(genreItem) });
}

/**
 * Ability Items shipped in the same package (a genre module) as the genre was imported from, keyed by lower-case name,
 * so generated Abilities keep the module's descriptions.
 */
async function packageAbilities(genreItem) {
  const out = new Map();
  const source = genreItem._stats?.compendiumSource ?? genreItem.flags?.core?.sourceId ?? "";
  const pkg = /^Compendium\.([^.]+)\./.exec(source)?.[1];
  if (!pkg) return out;
  for (const pack of game.packs) {
    if (pack.metadata.packageName !== pkg || pack.documentName !== "Item") continue;
    const docs = await pack.getDocuments({ type: "ability" }).catch(() => []);
    for (const doc of docs) {
      const data = doc.toObject();
      delete data._id;
      delete data.folder;
      delete data.sort;
      out.set(doc.name.toLowerCase(), data);
    }
  }
  return out;
}

/** Journal pages describing a genre. Also used when building the bundled packs. */
export function genreJournalPages(genreItem) {
  const g = genreItem.system;
  const t = g.identity.terms;
  const pages = [];
  pages.push({ name: "Overview", type: "text", text: { content: `${g.identity.pitch || ""}` } });

  let res = `<p>${esc(game.i18n.localize(SANCTION.creationMethods[g.creation.method]))}</p><dl>`;
  for (const r of g.resources) res += `<dt>${esc(r.label)} (${esc(r.abbr)})</dt><dd>${esc(r.description)}</dd>`;
  res += "</dl>";
  pages.push({ name: "Resources", type: "text", text: { content: res } });

  let lp = "";
  for (const table of g.lifepath.tables) {
    lp += `<h2>${SANCTION.suits[table.suit] ?? ""} ${esc(table.label)} <small>${esc(table.formula)}</small></h2>`;
    if (table.description) lp += `<p>${esc(table.description)}</p>`;
    lp += `<table><thead><tr><th>${esc(table.formula)}</th><th>${esc(game.i18n.localize("SANCTION.Name"))}</th><th>${esc(game.i18n.localize("SANCTION.Description"))}</th><th>${esc(t.abilities)}</th></tr></thead><tbody>`;
    for (const e of table.entries) {
      const range = e.min === e.max ? e.min : `${e.min}–${e.max}`;
      const dice = Object.entries(e.resources ?? {}).map(([k, v]) => `${g.resourceMap[k]?.abbr ?? k} ${g.creation.method === "hybrid" && table.key !== g.creation.resourceTable ? `+${v}` : stepLabel(v)}`).join(", ");
      lp += `<tr><td>${range}</td><td><strong>${esc(e.name)}</strong>${dice ? `<br><em>${esc(dice)}</em>` : ""}</td><td>${esc(e.description)}</td><td>${esc(e.abilities.join(", "))}</td></tr>`;
    }
    lp += "</tbody></table>";
  }
  pages.push({ name: t.lifepath, type: "text", text: { content: lp } });

  if (g.gear.tables.length || g.gear.common) {
    let gear = "";
    for (const table of g.gear.tables) {
      gear += `<h3>${esc(table.label || table.entry)} <small>${esc(table.formula)}</small></h3><ol>`;
      for (const r of table.rows) gear += `<li value="${r.min}">${esc(r.name)}${r.supply >= 0 ? ` [SD ${stepLabel(r.supply)}]` : ""}</li>`;
      gear += "</ol>";
    }
    if (g.gear.common) gear += `<p><strong>${esc(game.i18n.localize("SANCTION.Gear.Common"))}:</strong> ${esc(g.gear.common)}</p>`;
    pages.push({ name: t.gear, type: "text", text: { content: gear } });
  }

  if (g.elements.length) {
    let els = "";
    for (const el of g.elements) {
      els += `<h2>${esc(el.label)}</h2><p>${esc(el.description)}</p>`;
      if (el.thresholds.length) els += `<ul>${el.thresholds.map(x => `<li><strong>${x.value}</strong> ${esc(x.effect)}</li>`).join("")}</ul>`;
      if (el.outcomes.length) els += `<ul>${el.outcomes.map(o => `<li><strong>${o.min === o.max ? o.min : `${o.min}–${o.max}`}</strong> ${esc(o.name)} ${esc(o.description)}</li>`).join("")}</ul>`;
      if (el.pairs.length) els += `<ul>${el.pairs.map(p => `<li>${esc(p.name)} / ${esc(p.pairName)} ${esc(p.note)}</li>`).join("")}</ul>`;
    }
    pages.push({ name: "Unique Elements", type: "text", text: { content: els } });
  }

  let harm = `<p>${esc(t.hits)}: ${g.harm.hits}</p><ul>`;
  for (const c of g.harm.consequences) harm += `<li><strong>${esc(c.name)}</strong>${c.lethal ? "" : " (non-lethal)"}${c.lingering ? " (lingering)" : ""}${c.noHits ? " (no Hits)" : ""} ${esc(c.description)}</li>`;
  harm += "</ul>";
  if (g.hazards) harm += g.hazards;
  pages.push({ name: t.consequences, type: "text", text: { content: harm } });
  return pages;
}
