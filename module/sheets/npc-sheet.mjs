import { TEMPLATES, SANCTION } from "../config.mjs";
import { SanctionActorSheet } from "./base-actor-sheet.mjs";
import { stepLabel } from "../helpers/steps.mjs";
import { rollHitResolution, rollDisposition, rollResistance } from "../dice/rolls.mjs";

export class NpcSheet extends SanctionActorSheet {
  static DEFAULT_OPTIONS = {
    classes: ["npc"],
    position: { width: 620, height: 760 },
    actions: {
      rollHR: NpcSheet.#onRollHR,
      rollDisposition: NpcSheet.#onRollDisposition,
      rollResistance: NpcSheet.#onRollResistance,
      hrAdd: NpcSheet.#onHRAdd,
      hrDelete: NpcSheet.#onHRDelete,
      applyAAT: NpcSheet.#onApplyAAT
    }
  };

  static PARTS = {
    sheet: { template: `${TEMPLATES}/actor/npc-sheet.hbs`, scrollable: [".npc-body"] }
  };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const sys = this.actor.system;
    context.hitBoxes = Array.from({ length: Math.max(sys.hits.max, sys.hits.value) }, (_, i) => ({ value: i + 1, filled: i < sys.hits.value }));
    context.potencyText = sys.potency === 0 ? "0" : `${sys.potency > 0 ? "▲" : "▼"}${Math.abs(sys.potency)}`;
    context.resistanceText = sys.resistance < 0 ? game.i18n.localize("SANCTION.None") : stepLabel(sys.resistance);
    context.stepOptions = SANCTION.steps.map(s => ({ ...s, label: s.value < 0 ? game.i18n.localize("SANCTION.None") : s.label, selected: s.value === sys.resistance }));
    context.suitOptions = Object.entries(SANCTION.suits).map(([k, v]) => ({ key: k, label: v }));
    context.rows = sys.hitResolution.rows.map((r, i) => ({ ...r, index: i, suitSymbol: SANCTION.suits[r.suit] ?? "", range: r.min === r.max ? `${r.min}` : `${r.min}–${r.max}` }));
    context.aat = SANCTION.aat;
    context.consequences = this._prepareConsequences();
    context.descriptionHTML = await this._enrich(sys.description);
    context.specialsHTML = await this._enrich(sys.specials);
    context.marksHTML = await this._enrich(sys.marks);
    context.dispositionOptions = {
      reaction: SANCTION.disposition.map(d => d.reaction),
      attitude: SANCTION.disposition.map(d => d.attitude),
      manner: SANCTION.disposition.map(d => d.manner)
    };
    return context;
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    for (const input of this.element.querySelectorAll("[data-hr-field]")) {
      input.addEventListener("change", ev => this.#onHRChange(ev));
    }
  }

  async #onHRChange(event) {
    const el = event.currentTarget;
    const rows = foundry.utils.deepClone(this.actor.system._source.hitResolution.rows);
    const row = rows[Number(el.dataset.index)];
    if (!row) return;
    const field = el.dataset.hrField;
    row[field] = (field === "min" || field === "max") ? Number(el.value) || 0 : el.value;
    await this.actor.update({ "system.hitResolution.rows": rows });
  }

  static #onRollHR() {
    const defender = [...game.user.targets].map(t => t.actor).find(a => a && a.type === "character");
    return rollHitResolution(this.actor, { defenderUuid: defender?.uuid ?? "" });
  }

  static #onRollDisposition() {
    return rollDisposition(this.actor);
  }

  static #onRollResistance() {
    return rollResistance(this.actor, this.actor.system.resistance, 0, this.actor.name);
  }

  static #onHRAdd() {
    const rows = foundry.utils.deepClone(this.actor.system._source.hitResolution.rows);
    const last = rows.at(-1);
    const n = (last?.max ?? 0) + 1;
    rows.push({ min: n, max: n, suit: "", action: "", effect: "" });
    return this.actor.update({ "system.hitResolution.rows": rows });
  }

  static #onHRDelete(event, target) {
    const rows = foundry.utils.deepClone(this.actor.system._source.hitResolution.rows);
    rows.splice(Number(target.dataset.index), 1);
    return this.actor.update({ "system.hitResolution.rows": rows });
  }

  /** Fill Hits, Resistance and Potency from the Average Antagonist Table. */
  static #onApplyAAT(event, target) {
    const rating = Number(this.element.querySelector("[name='system.rating']")?.value ?? this.actor.system.rating);
    const row = SANCTION.aat.find(r => r.rating === rating);
    if (!row) return;
    return this.actor.update({
      "system.rating": rating,
      "system.hits.max": row.hits,
      "system.hits.value": row.hits,
      "system.resistance": row.res,
      "system.potency": row.pot
    });
  }
}
