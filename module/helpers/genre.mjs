/**
 * Access to the active Genre Setup. Every sheet, dialog and label reads from here.
 */
import { SYSTEM_ID } from "../config.mjs";

let _defaultGenre = null;
let _cached = null;

/** A Genre built purely from the schema defaults: the core Sanction rules. */
export function defaultGenre() {
  if (!_defaultGenre) {
    const Model = CONFIG.Item.dataModels.genre;
    _defaultGenre = new Model({}, {});
  }
  return _defaultGenre;
}

/** The world's active genre Item, if any. */
export function activeGenreItem() {
  const uuid = game.settings.get(SYSTEM_ID, "activeGenre");
  if (!uuid) return null;
  try {
    const doc = fromUuidSync(uuid);
    return doc?.type === "genre" ? doc : null;
  } catch {
    return null;
  }
}

/** The active genre's system data (falls back to the core rules). */
export function getGenre() {
  if (_cached) return _cached;
  _cached = activeGenreItem()?.system ?? defaultGenre();
  return _cached;
}

export function genreName() {
  return activeGenreItem()?.name ?? game.i18n.localize("SANCTION.Genre.Core");
}

/** Forget the cached genre and re-skin open sheets. */
export function refreshGenre({ render = true } = {}) {
  _cached = null;
  applyGenreTheme();
  if (!render) return;
  for (const app of foundry.applications.instances.values()) {
    if (app.options?.classes?.includes("sanction") && app.rendered) app.render();
  }
}

/** Write the genre colours into CSS custom properties. */
export function applyGenreTheme() {
  const c = getGenre().identity.colors;
  const root = document.documentElement.style;
  if (c.primary) root.setProperty("--sanction-primary", c.primary);
  if (c.accent) root.setProperty("--sanction-accent", c.accent);
  if (c.ink) root.setProperty("--sanction-ink", c.ink);
  if (c.paper) root.setProperty("--sanction-paper", c.paper);
}

/** Set the world's active genre by UUID (GM only). */
export async function setActiveGenre(uuid) {
  await game.settings.set(SYSTEM_ID, "activeGenre", uuid ?? "");
  refreshGenre();
}

/** A genre term, e.g. term("character") -> "Agent". */
export function term(key) {
  return getGenre().identity.terms[key] || game.i18n.localize(`SANCTION.Term.${key}`);
}
