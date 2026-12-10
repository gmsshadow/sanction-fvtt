import { SANCTION, TEMPLATES } from "../config.mjs";
import { stepLabel } from "./steps.mjs";

export function registerHandlebarsHelpers() {
  const H = Handlebars;
  H.registerHelper("stepLabel", step => stepLabel(step));
  H.registerHelper("suit", key => SANCTION.suits[key] ?? "");
  H.registerHelper("abs", n => Math.abs(Number(n) || 0));
  H.registerHelper("sanctionJoin", (arr, sep) => (Array.isArray(arr) ? arr.join(typeof sep === "string" ? sep : ", ") : ""));
  H.registerHelper("sanctionLookupStep", (obj, key) => {
    const v = obj?.[key];
    return v === undefined || v === null || v === "" ? "" : v;
  });

  /**
   * Render <option> tags.
   * {{{sanctionOptions list selected "value" "label"}}}
   */
  H.registerHelper("sanctionOptions", (list, selected, valueKey, labelKey) => {
    const vk = typeof valueKey === "string" ? valueKey : "key";
    const lk = typeof labelKey === "string" ? labelKey : "label";
    const esc = H.escapeExpression;
    return new H.SafeString((list ?? []).map(o => {
      const v = o[vk];
      const sel = String(v) === String(selected) ? " selected" : "";
      return `<option value="${esc(v)}"${sel}>${esc(o[lk])}</option>`;
    }).join(""));
  });

  // Comparison helpers: Foundry core ships most of these; only add what is missing.
  const fallback = {
    eq: (a, b) => a === b,
    ne: (a, b) => a !== b,
    lt: (a, b) => a < b,
    lte: (a, b) => a <= b,
    gt: (a, b) => a > b,
    gte: (a, b) => a >= b,
    not: a => !a,
    and: (...args) => args.slice(0, -1).every(Boolean),
    or: (...args) => args.slice(0, -1).some(Boolean)
  };
  for (const [name, fn] of Object.entries(fallback)) {
    if (!H.helpers[name]) H.registerHelper(name, fn);
  }
}

export async function preloadTemplates() {
  const paths = [
    "actor/tabs", "actor/character-header", "actor/character-main", "actor/character-gear", "actor/character-extras",
    "actor/character-notes", "actor/npc-sheet", "actor/party-sheet",
    "item/header", "item/body",
    "apps/roll-dialog", "apps/creator",
    "apps/builder/nav", "apps/builder/step", "apps/builder/footer",
    "apps/builder/identity", "apps/builder/resources", "apps/builder/harm", "apps/builder/lifepath",
    "apps/builder/elements", "apps/builder/gear", "apps/builder/advancement", "apps/builder/review",
    "chat/card", "dialog/welcome"
  ].map(p => `${TEMPLATES}/${p}.hbs`);
  return foundry.applications.handlebars.loadTemplates(paths);
}
