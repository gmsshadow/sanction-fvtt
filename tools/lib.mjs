/** Small helpers shared by the pack build tools (Node only). */
import { createHash } from "node:crypto";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

/** A stable 16-character Foundry id derived from a seed string. */
export function stableId(seed) {
  const bytes = createHash("sha256").update(String(seed)).digest();
  let id = "";
  for (let i = 0; i < 16; i++) id += ALPHABET[bytes[i] % ALPHABET.length];
  return id;
}

export const STATS = { coreVersion: "14.371", systemId: "sanction", systemVersion: "0.1.0" };

export const SUITS = { "": "", hearts: "♥", clubs: "♣", diamonds: "♦", spades: "♠" };
export const DICE = ["D4", "D6", "D8", "D10", "D12"];
export const die = step => (step < 0 ? "—" : DICE[step]);

export function esc(s) {
  return String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

/** Text journal page. */
export function page(parentSeed, name, content, sort = 0) {
  return { _id: stableId(`${parentSeed}/page/${name}`), name, type: "text", title: { show: true, level: 1 }, text: { format: 1, content }, sort };
}

/** RollTable from rows with min/max. */
export function rollTable(seed, name, formula, rows, textFor, extra = {}) {
  return {
    _id: stableId(seed),
    name,
    img: "icons/svg/d20-grey.svg",
    formula,
    replacement: true,
    displayRoll: true,
    description: extra.description ?? "",
    results: rows.map((r, i) => {
      const t = textFor(r);
      return {
        _id: stableId(`${seed}/result/${i}`),
        type: "text",
        name: t.name,
        description: t.description ?? "",
        img: "icons/svg/d20-black.svg",
        range: [r.min, r.max],
        weight: Math.max(1, r.max - r.min + 1),
        drawn: false
      };
    }),
    flags: extra.flags ?? {},
    _stats: STATS
  };
}
