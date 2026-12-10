/**
 * Character creation, driven by the active genre:
 *   Lifepath (choose or Leave it to Luck), Resources, Abilities, Gear, Hits and details.
 */
import { TEMPLATES, SYSTEM_ID } from "../config.mjs";
import { getGenre, genreName } from "../helpers/genre.mjs";
import { stepLabel, findRow, clampStep } from "../helpers/steps.mjs";
import { SanctionRoll, postCard } from "../dice/rolls.mjs";
import { initialElementState } from "../documents/actor.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export const CREATOR_STEPS = ["lifepath", "resources", "abilities", "gear", "details"];

export class CharacterCreator extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(actor, options = {}) {
    super(options);
    this.actor = actor;
    const genre = getGenre();
    this.step = 0;
    this.draft = {
      picks: Object.fromEntries(genre.lifepath.tables.map(t => [t.key, ""])),
      rolled: {},
      points: Object.fromEntries(genre.resources.map(r => [r.key, 0])),
      abilities: new Set(),
      gear: [],
      name: actor.name,
      pronouns: actor.system.details.pronouns,
      player: actor.system.details.player || (game.user.isGM ? "" : game.user.name)
    };
  }

  static DEFAULT_OPTIONS = {
    id: "sanction-creator-{id}",
    classes: ["sanction", "character-creator"],
    window: { icon: "fa-solid fa-wand-magic-sparkles", resizable: true },
    position: { width: 820, height: 720 },
    actions: {
      goto: CharacterCreator.#onGoto,
      next: CharacterCreator.#onNext,
      prev: CharacterCreator.#onPrev,
      pick: CharacterCreator.#onPick,
      rollTable: CharacterCreator.#onRollTable,
      rollAll: CharacterCreator.#onRollAll,
      point: CharacterCreator.#onPoint,
      toggleAbility: CharacterCreator.#onToggleAbility,
      rollGear: CharacterCreator.#onRollGear,
      removeGear: CharacterCreator.#onRemoveGear,
      finish: CharacterCreator.#onFinish
    }
  };

  static PARTS = {
    body: { template: `${TEMPLATES}/apps/creator.hbs`, scrollable: [".creator-step"] }
  };

  get title() {
    return game.i18n.format("SANCTION.Creator.Title", { name: this.actor.name, genre: genreName() });
  }

  /* -------------------------------------------- */
  /*  Derived state                               */
  /* -------------------------------------------- */

  pickedEntries() {
    const genre = getGenre();
    return genre.lifepath.tables.map(t => ({ table: t, entry: t.entries.find(e => e.id === this.draft.picks[t.key]) ?? null }));
  }

  /** Resource steps as they stand from the method, Lifepath and assigned points. */
  resourceSteps() {
    const genre = getGenre();
    const c = genre.creation;
    const picked = this.pickedEntries();
    const out = {};
    for (const r of genre.resources) {
      let step = c.baseStep;
      if (c.method === "lifepath" || c.method === "hybrid") {
        const setter = picked.find(p => p.table.key === c.resourceTable)?.entry;
        if (setter?.resources?.[r.key] !== undefined) step = Number(setter.resources[r.key]);
        else if (c.method === "lifepath") step = 0;
      }
      if (c.method === "hybrid") {
        for (const p of picked) {
          if (p.table.key === c.resourceTable || !p.entry) continue;
          step += Number(p.entry.resources?.[r.key] ?? 0);
        }
      }
      if (c.method !== "lifepath") step += this.draft.points[r.key] ?? 0;
      out[r.key] = clampStep(step);
    }
    return out;
  }

  pointsLeft() {
    const c = getGenre().creation;
    if (c.method === "lifepath") return 0;
    return c.points - Object.values(this.draft.points).reduce((a, b) => a + b, 0);
  }

  offeredAbilities() {
    const out = [];
    const seen = new Set();
    for (const { table, entry } of this.pickedEntries()) {
      if (!entry) continue;
      for (const name of entry.abilities) {
        if (seen.has(name)) continue;
        seen.add(name);
        out.push({ name, source: entry.name, table: table.label, checked: this.draft.abilities.has(name), restricted: getGenre().isRestricted(name) });
      }
    }
    return out;
  }

  gearTableFor() {
    const genre = getGenre();
    const key = genre.gear.tableKey;
    const entry = this.pickedEntries().find(p => p.table.key === key)?.entry;
    if (!entry) return null;
    return genre.gear.tables.find(t => t.entry === entry.name) ?? null;
  }

  hits() {
    return getGenre().harm.hits + this.pickedEntries().reduce((a, p) => a + (p.entry?.hits ?? 0), 0);
  }

  async _prepareContext() {
    const genre = getGenre();
    const steps = this.resourceSteps();
    const picks = genre.creation.abilityPicks;
    return {
      genre,
      terms: genre.identity.terms,
      stepId: CREATOR_STEPS[this.step],
      steps: CREATOR_STEPS.map((id, i) => ({ id, n: i + 1, label: game.i18n.localize(`SANCTION.Creator.Step.${id}`), active: i === this.step, done: i < this.step })),
      isFirst: this.step === 0,
      isLast: this.step === CREATOR_STEPS.length - 1,
      allowRandom: genre.creation.allowRandom,
      tables: genre.lifepath.tables.map(t => {
        const picked = t.entries.find(e => e.id === this.draft.picks[t.key]);
        return {
          ...t,
          rolled: this.draft.rolled[t.key],
          picked,
          entries: t.entries.map(e => ({ ...e, selected: e.id === this.draft.picks[t.key], range: e.min === e.max ? `${e.min}` : `${e.min}–${e.max}` }))
        };
      }),
      method: genre.creation.method,
      methodHint: game.i18n.localize(`SANCTION.Creation.MethodHint.${genre.creation.method}`),
      resources: genre.resources.map(r => ({
        ...r, step: steps[r.key], die: stepLabel(steps[r.key]), points: this.draft.points[r.key] ?? 0,
        canUp: genre.creation.method !== "lifepath" && this.pointsLeft() > 0 && steps[r.key] < genre.creation.maxStep,
        canDown: (this.draft.points[r.key] ?? 0) > 0
      })),
      pointsLeft: this.pointsLeft(),
      usesPoints: genre.creation.method !== "lifepath" && genre.creation.points > 0,
      abilities: this.offeredAbilities(),
      abilityPicks: picks,
      abilitiesChosen: this.draft.abilities.size,
      restricted: genre.lifepath.restricted.max && genre.lifepath.restricted.abilities.length ? genre.lifepath.restricted : null,
      gearTable: this.gearTableFor(),
      gear: this.draft.gear,
      entryGear: this.pickedEntries().map(p => p.entry?.gear).filter(Boolean),
      commonGear: genre.gear.common,
      hits: this.hits(),
      state: this.draft,
      problems: this.#problems()
    };
  }

  #problems() {
    const genre = getGenre();
    const p = [];
    for (const { table, entry } of this.pickedEntries()) if (!entry && table.entries.length) p.push(game.i18n.format("SANCTION.Creator.Missing", { table: table.label }));
    if (this.pointsLeft() > 0) p.push(game.i18n.format("SANCTION.Creator.PointsLeft", { n: this.pointsLeft() }));
    const offered = this.offeredAbilities().length;
    const need = Math.min(genre.creation.abilityPicks, offered);
    if (this.draft.abilities.size !== need) p.push(game.i18n.format("SANCTION.Creator.PickAbilities", { n: need, term: genre.identity.terms.abilities }));
    return p;
  }

  async _onRender(context, options) {
    await super._onRender?.(context, options);
    for (const input of this.element.querySelectorAll("[data-field]")) {
      input.addEventListener("change", ev => {
        this.draft[ev.currentTarget.dataset.field] = ev.currentTarget.value;
      });
    }
  }

  /* -------------------------------------------- */
  /*  Actions                                     */
  /* -------------------------------------------- */

  static #onGoto(event, target) { this.step = Number(target.dataset.step); this.render(); }
  static #onNext() { this.step = Math.min(CREATOR_STEPS.length - 1, this.step + 1); this.render(); }
  static #onPrev() { this.step = Math.max(0, this.step - 1); this.render(); }

  static #onPick(event, target) {
    const table = target.dataset.table;
    this.draft.picks[table] = target.dataset.entry;
    delete this.draft.rolled[table];
    this.#pruneAbilities();
    this.render();
  }

  #pruneAbilities() {
    const offered = new Set(this.offeredAbilities().map(a => a.name));
    for (const a of [...this.draft.abilities]) if (!offered.has(a)) this.draft.abilities.delete(a);
    // Points can't exceed the cap if the Lifepath raised a die.
    const genre = getGenre();
    const steps = this.resourceSteps();
    for (const r of genre.resources) {
      while (this.draft.points[r.key] > 0 && steps[r.key] > genre.creation.maxStep) {
        this.draft.points[r.key] -= 1;
        steps[r.key] -= 1;
      }
    }
  }

  async #rollTable(table) {
    const roll = await new SanctionRoll(table.formula || `1d${table.entries.length}`).evaluate();
    const entry = findRow(table.entries, roll.total);
    if (entry) {
      this.draft.picks[table.key] = entry.id;
      this.draft.rolled[table.key] = roll.total;
    }
    return { roll, entry };
  }

  static async #onRollTable(event, target) {
    const table = getGenre().lifepath.tables.find(t => t.key === target.dataset.table);
    if (!table) return;
    const { roll, entry } = await this.#rollTable(table);
    await postCard({ title: `${this.actor.name}: ${table.label}`, die: (table.formula || "").toUpperCase(), total: roll.total, outcome: "info", outcomeLabel: entry?.name ?? "—" }, { actor: this.actor, roll, flags: { type: "lifepath" } });
    this.#pruneAbilities();
    this.render();
  }

  static async #onRollAll() {
    const lines = [];
    for (const table of getGenre().lifepath.tables) {
      if (!table.entries.length) continue;
      const { roll, entry } = await this.#rollTable(table);
      lines.push(`${table.label}: ${roll.total} → <strong>${entry?.name ?? "—"}</strong>`);
    }
    await postCard({ title: this.actor.name, subtitle: game.i18n.localize("SANCTION.Creator.LeaveToLuck"), outcome: "info", lines }, { actor: this.actor, flags: { type: "lifepath" } });
    this.#pruneAbilities();
    this.render();
  }

  static #onPoint(event, target) {
    const key = target.dataset.key;
    const delta = Number(target.dataset.delta);
    const genre = getGenre();
    const steps = this.resourceSteps();
    if (delta > 0 && (this.pointsLeft() <= 0 || steps[key] >= genre.creation.maxStep)) return;
    if (delta < 0 && (this.draft.points[key] ?? 0) <= 0) return;
    this.draft.points[key] = (this.draft.points[key] ?? 0) + delta;
    this.render();
  }

  static #onToggleAbility(event, target) {
    const name = target.dataset.name;
    const genre = getGenre();
    const max = genre.creation.abilityPicks;
    const r = genre.lifepath.restricted;
    if (this.draft.abilities.has(name)) this.draft.abilities.delete(name);
    else if (this.draft.abilities.size >= max) ui.notifications.warn(game.i18n.format("SANCTION.Creator.TooMany", { n: max }));
    else if (genre.isRestricted(name) && genre.restrictedCount(this.draft.abilities) >= r.max) {
      ui.notifications.warn(game.i18n.format("SANCTION.Creator.RestrictedLimit", { n: r.max, label: r.label || game.i18n.localize("SANCTION.Builder.Restricted") }));
    }
    else this.draft.abilities.add(name);
    this.render();
  }

  static async #onRollGear() {
    const table = this.gearTableFor();
    if (!table?.rows.length) return;
    const roll = await new SanctionRoll(table.formula || "1d6").evaluate();
    const row = findRow(table.rows, roll.total);
    if (!row) return;
    let name = row.name;
    // "[1] Knuckle, [2] Toe, [3] Shin" style variants: roll 1d3 and keep the matching option.
    const variants = [...name.matchAll(/\[(\d)(?:-(\d))?\]\s*([^\[]+)/g)];
    let subRoll = null;
    if (variants.length > 1) {
      subRoll = await new SanctionRoll("1d3").evaluate();
      const v = variants.find(m => subRoll.total >= Number(m[1]) && subRoll.total <= Number(m[2] ?? m[1])) ?? variants[0];
      const prefix = name.slice(0, variants[0].index).replace(/[:\s]+$/, "");
      name = `${prefix}${prefix ? ": " : ""}${v[3].trim().replace(/[,;]$/, "")}`;
    }
    this.draft.gear.push({ name, supply: row.supply, quantity: row.quantity });
    await postCard({
      title: `${this.actor.name}: ${table.label || this.actor.name}`, die: (table.formula || "1d6").toUpperCase(), total: roll.total, outcome: "info",
      outcomeLabel: name, note: subRoll ? `1d3 = ${subRoll.total}` : ""
    }, { actor: this.actor, roll, flags: { type: "gear" } });
    this.render();
  }

  static #onRemoveGear(event, target) {
    this.draft.gear.splice(Number(target.dataset.index), 1);
    this.render();
  }

  static async #onFinish() {
    const problems = this.#problems();
    if (problems.length) {
      const ok = await foundry.applications.api.DialogV2.confirm({
        window: { title: game.i18n.localize("SANCTION.Creator.Unfinished") },
        content: `<ul>${problems.map(p => `<li>${p}</li>`).join("")}</ul><p>${game.i18n.localize("SANCTION.Creator.FinishAnyway")}</p>`
      });
      if (!ok) return;
    }
    await this.apply();
    this.close();
  }

  /** Write the finished character to the actor. */
  async apply() {
    const genre = getGenre();
    const actor = this.actor;
    const steps = this.resourceSteps();
    const picked = this.pickedEntries();
    const hits = this.hits();

    // Remove anything a previous run of the creator added.
    const old = actor.items.filter(i => i.getFlag(SYSTEM_ID, "fromCreator")).map(i => i.id);
    if (old.length) await actor.deleteEmbeddedDocuments("Item", old);

    await actor.update({
      name: this.draft.name || actor.name,
      "system.resources": Object.fromEntries(genre.resources.map(r => [r.key, { step: steps[r.key], max: steps[r.key] }])),
      "system.hits": { value: hits, max: hits },
      "system.lifepath": picked.filter(p => p.entry).map(p => ({ table: p.table.key, entry: p.entry.id, name: p.entry.name, notes: "" })),
      "system.details.pronouns": this.draft.pronouns ?? "",
      "system.details.player": this.draft.player ?? "",
      "system.elements": initialElementState(genre.elementsFor("character")),
      "system.fortune.value": genre.fortune.mode === "tally" ? genre.fortune.tally : actor.system.fortune.value,
      "system.created": true
    });

    const flags = { [SYSTEM_ID]: { fromCreator: true } };
    const items = [];
    for (const name of this.draft.abilities) {
      const source = this.offeredAbilities().find(a => a.name === name)?.source ?? "";
      const fromWorld = game.items.find(i => i.type === "ability" && i.name === name);
      const data = fromWorld ? fromWorld.toObject() : { name, type: "ability", system: { source, resource: genre.lifepath.abilityResources?.[name] ?? "" } };
      delete data._id;
      data.flags = foundry.utils.mergeObject(data.flags ?? {}, flags);
      items.push(data);
    }
    const gearNames = [
      ...this.draft.gear,
      ...picked.flatMap(p => splitList(p.entry?.gear).map(name => ({ name, supply: -1, quantity: 1 }))),
      ...splitList(genre.gear.common).map(name => ({ name, supply: -1, quantity: 1 }))
    ];
    for (const g of gearNames) {
      items.push({
        name: g.name, type: "gear", flags,
        system: { quantity: g.quantity ?? 1, hasSupply: g.supply >= 0, supply: Math.max(0, g.supply ?? 0) }
      });
    }
    if (items.length) await actor.createEmbeddedDocuments("Item", items);
    ui.notifications.info(game.i18n.format("SANCTION.Creator.Done", { name: actor.name }));
  }
}

export function splitList(text) {
  return String(text ?? "").split(/[,;\n]/).map(s => s.trim()).filter(Boolean);
}
