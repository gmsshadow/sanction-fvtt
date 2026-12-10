import { TEMPLATES } from "../config.mjs";
import { SanctionActorSheet } from "./base-actor-sheet.mjs";
import { getGenre, genreName } from "../helpers/genre.mjs";
import { stepLabel, hitCost } from "../helpers/steps.mjs";
import { RollDialog } from "../apps/roll-dialog.mjs";
import { rollTrackDie, rollPairedTest, rollOnRows } from "../dice/rolls.mjs";
import { CharacterCreator } from "../apps/character-creator.mjs";
import { findParty } from "../helpers/fortune.mjs";

const { DialogV2 } = foundry.applications.api;

export class CharacterSheet extends SanctionActorSheet {
  static DEFAULT_OPTIONS = {
    classes: ["character"],
    position: { width: 760, height: 820 },
    actions: {
      rollResource: CharacterSheet.#onRollResource,
      rollAbility: CharacterSheet.#onRollAbility,
      stepResource: CharacterSheet.#onStepResource,
      restoreResources: CharacterSheet.#onRestoreResources,
      recover: CharacterSheet.#onRecover,
      elementValue: CharacterSheet.#onElementValue,
      elementDie: CharacterSheet.#onElementDie,
      rollTrack: CharacterSheet.#onRollTrack,
      rollPaired: CharacterSheet.#onRollPaired,
      pairStep: CharacterSheet.#onPairStep,
      gainPower: CharacterSheet.#onGainPower,
      fortuneStep: CharacterSheet.#onFortuneStep,
      spendXP: CharacterSheet.#onSpendXP,
      openCreator: CharacterSheet.#onOpenCreator,
      refresh: CharacterSheet.#onRefresh
    }
  };

  static PARTS = {
    header: { template: `${TEMPLATES}/actor/character-header.hbs` },
    tabs: { template: `${TEMPLATES}/actor/tabs.hbs` },
    main: { template: `${TEMPLATES}/actor/character-main.hbs`, scrollable: [""] },
    gear: { template: `${TEMPLATES}/actor/character-gear.hbs`, scrollable: [""] },
    extras: { template: `${TEMPLATES}/actor/character-extras.hbs`, scrollable: [""] },
    notes: { template: `${TEMPLATES}/actor/character-notes.hbs`, scrollable: [""] }
  };

  static TABS = {
    primary: {
      tabs: [
        { id: "main", icon: "fa-solid fa-circle-nodes" },
        { id: "gear", icon: "fa-solid fa-toolbox" },
        { id: "extras", icon: "fa-solid fa-dice-d20" },
        { id: "notes", icon: "fa-solid fa-book-open" }
      ],
      initial: "main",
      labelPrefix: "SANCTION.Tab"
    }
  };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const genre = getGenre();
    const actor = this.actor;
    const sys = actor.system;

    context.genreName = genreName();
    context.resources = genre.resources.map((r, i) => {
      const step = actor.resourceStep(r.key);
      const max = sys.resources?.[r.key]?.max ?? step;
      return { ...r, index: i, step, max, die: stepLabel(step), reduced: step < max, dead: step < 0 };
    });
    context.hitBoxes = Array.from({ length: Math.max(sys.hits.max, sys.hits.value) }, (_, i) => ({ value: i + 1, filled: i < sys.hits.value }));
    context.consequences = this._prepareConsequences();

    // Lifepath: picked entries with descriptions from the genre.
    context.lifepath = sys.lifepath.map((p, index) => {
      const found = genre.findEntry(p.entry);
      const table = found?.table ?? genre.lifepath.tables.find(t => t.key === p.table);
      return { ...p, index, tableLabel: table?.label ?? p.table, suit: table?.suit, description: found?.entry.description ?? "" };
    });
    context.lifepathSummary = sys.lifepath.map(p => p.name).filter(Boolean).join(" · ");

    const abilities = actor.items.filter(i => i.type === "ability").sort((a, b) => a.name.localeCompare(b.name));
    context.abilities = abilities.map(a => ({ id: a.id, name: a.name, negative: a.system.negative, resource: genre.resourceMap[a.system.resource]?.abbr ?? "", source: a.system.source }));
    context.offeredAbilities = this.#offeredAbilities(abilities);

    context.gear = actor.items.filter(i => i.type === "gear").sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)).map(g => ({
      id: g.id, name: g.name, img: g.img, quantity: g.system.quantity,
      supply: g.system.hasSupply ? stepLabel(g.system.supply) : null, depleted: g.system.depleted,
      resistance: g.system.hasResistance ? stepLabel(g.system.resistance) : null,
      weapon: g.system.weapon, damage: g.system.damage, bonus: g.system.bonus, equipped: g.system.equipped
    }));
    context.commonGear = genre.gear.common;

    context.elements = this.#prepareElements(genre);
    context.powers = actor.items.filter(i => i.type === "power").map(p => ({ id: p.id, name: p.name, usesLeft: p.system.usesLeft, uses: p.system.usesPerSession, element: p.system.element }));
    context.fortune = {
      enabled: genre.fortune.enabled,
      name: genre.fortune.name,
      tally: genre.fortune.mode === "tally",
      value: sys.fortune.value,
      party: genre.fortune.mode === "pool" ? findParty(actor) : null
    };

    const adv = genre.advancement;
    context.xp = {
      name: adv.name, abbr: adv.abbr, value: sys.experience.value, earned: sys.experience.earned, spent: sys.experience.spent,
      abilityCost: adv.abilityCost, resourceCost: adv.resourceCost,
      hitCost: hitCost(sys.hits.max, adv.hitsMultiplier), hitCap: genre.harm.hitsCap ? genre.harm.hits * genre.harm.hitsCap : 0,
      fortuneCost: adv.fortuneCost, fortuneAmount: adv.fortuneAmount, fortuneEnabled: genre.fortune.enabled
    };

    context.biographyHTML = await this._enrich(sys.details.biography);
    context.notesHTML = await this._enrich(sys.details.notes);
    context.needsCreation = !sys.created && actor.isOwner;
    return context;
  }

  async _preparePartContext(partId, context, options) {
    const ctx = await super._preparePartContext(partId, context, options);
    if (context.tabs?.[partId]) ctx.tab = context.tabs[partId];
    return ctx;
  }

  /** Abilities from the character's Lifepath entries that they don't yet have (for advancement). */
  #offeredAbilities(owned) {
    const genre = getGenre();
    const have = new Set(owned.map(a => a.name.toLowerCase()));
    const out = [];
    for (const p of this.actor.system.lifepath) {
      const found = genre.findEntry(p.entry);
      for (const a of found?.entry.abilities ?? []) if (!have.has(a.toLowerCase())) out.push({ name: a, source: found.entry.name });
    }
    return out;
  }

  #prepareElements(genre) {
    return genre.elementsFor("character").map(el => {
      const state = this.actor.elementState(el);
      const out = { ...el, state, typeLabel: game.i18n.localize(`SANCTION.Element.Type.${el.type}`) };
      if (el.type === "pool" || el.type === "counter") {
        const max = el.max || Math.max(state.value, el.start, 10);
        out.boxes = el.max && el.max <= 20 ? Array.from({ length: el.max }, (_, i) => ({ value: i + 1, filled: i < state.value })) : null;
        out.max = max;
        out.reached = el.thresholds.filter(t => state.value >= t.value).map(t => t.effect);
        out.thresholdsText = el.thresholds.map(t => `${t.value}: ${t.effect}`);
      }
      if (el.type === "trackDie") out.die = stepLabel(state.step);
      if (el.type === "pairedTest") out.pairRows = el.pairs.map((p, i) => ({ ...p, index: i, die: stepLabel(state.pairs[i].step), target: state.pairs[i].target }));
      if (el.type === "powerList") {
        out.powers = this.actor.items.filter(i => i.type === "power" && i.system.element === el.key).map(p => ({ id: p.id, name: p.name, usesLeft: p.system.usesLeft, uses: p.system.usesPerSession }));
        out.gated = el.abilityGate && !this.actor.items.some(i => i.type === "ability" && i.name.toLowerCase().startsWith(el.abilityGate.toLowerCase()));
      }
      return out;
    });
  }

  /* -------------------------------------------- */
  /*  Actions                                     */
  /* -------------------------------------------- */

  static #onRollResource(event, target) {
    return new RollDialog(this.actor, { resourceKey: target.dataset.key }).render(true);
  }

  static #onRollAbility(event, target) {
    const item = this.actor.items.get(target.closest("[data-item-id]")?.dataset.itemId);
    const resourceKey = item?.system.resource || undefined;
    return new RollDialog(this.actor, { resourceKey, abilityId: item?.id }).render(true);
  }

  static #onStepResource(event, target) {
    return this.actor.stepResource(target.dataset.key, Number(target.dataset.delta));
  }

  static async #onRestoreResources() {
    const updates = {};
    for (const [k, r] of Object.entries(this.actor.system.resources)) updates[`system.resources.${k}.step`] = r.max;
    return this.actor.update(updates);
  }

  static #onRecover(event, target) {
    return this.actor.recover(target.dataset.kind, target.closest("[data-item-id]")?.dataset.itemId);
  }

  static #onElementValue(event, target) {
    const key = target.closest("[data-element]").dataset.element;
    const el = getGenre().elements.find(e => e.key === key);
    const state = this.actor.elementState(el);
    let value = target.dataset.value !== undefined ? Number(target.dataset.value) : state.value + Number(target.dataset.delta);
    if (target.dataset.value !== undefined && value === state.value) value -= 1;
    value = Math.max(el.min ?? 0, el.max ? Math.min(el.max, value) : value);
    return this.actor.update({ [`system.elements.${key}.value`]: value });
  }

  static #onElementDie(event, target) {
    const key = target.closest("[data-element]").dataset.element;
    const el = getGenre().elements.find(e => e.key === key);
    const step = Math.max(-1, Math.min(4, this.actor.elementState(el).step + Number(target.dataset.delta)));
    return this.actor.update({ [`system.elements.${key}.step`]: step });
  }

  static #onRollTrack(event, target) {
    const key = target.closest("[data-element]").dataset.element;
    const el = getGenre().elements.find(e => e.key === key);
    return rollTrackDie({ actor: this.actor, element: el, step: this.actor.elementState(el).step, target: el.target, path: `system.elements.${key}.step` });
  }

  static async #onRollPaired(event, target) {
    const key = target.closest("[data-element]").dataset.element;
    const el = getGenre().elements.find(e => e.key === key);
    const index = Number(target.dataset.index);
    const modifier = await DialogV2.prompt({
      window: { title: el.pairs[index].name },
      classes: ["sanction"],
      content: `<div class="form-group"><label>${game.i18n.localize("SANCTION.Element.TargetModifier")}</label><input type="number" name="mod" value="0" step="1"></div>`,
      ok: { label: game.i18n.localize("SANCTION.Roll.Roll"), callback: (e, b) => Number(b.form.elements.mod.value) || 0 },
      rejectClose: false
    });
    if (modifier === null || modifier === undefined) return;
    return rollPairedTest({ actor: this.actor, element: el, index, modifier });
  }

  static #onPairStep(event, target) {
    const key = target.closest("[data-element]").dataset.element;
    const el = getGenre().elements.find(e => e.key === key);
    const index = Number(target.dataset.index);
    const field = target.dataset.field;
    const pairs = this.actor.elementState(el).pairs;
    const delta = Number(target.dataset.delta);
    if (field === "step") pairs[index].step = Math.max(-1, Math.min(4, pairs[index].step + delta));
    else pairs[index].target = Math.max(0, pairs[index].target + delta);
    return this.actor.update({ [`system.elements.${key}.pairs`]: pairs });
  }

  static async #onGainPower(event, target) {
    const key = target.closest("[data-element]").dataset.element;
    const el = getGenre().elements.find(e => e.key === key);
    if (!el.outcomes.length) return ui.notifications.warn(game.i18n.localize("SANCTION.Element.NoTable"));
    const { row } = await rollOnRows({ title: el.label, formula: el.formula || `1d${el.outcomes.length}`, rows: el.outcomes, actor: this.actor });
    if (!row) return;
    return this.actor.createEmbeddedDocuments("Item", [{
      name: row.name, type: "power",
      system: { element: el.key, usesPerSession: el.usesPerSession, usesLeft: el.usesPerSession, description: row.description }
    }]);
  }

  static #onFortuneStep(event, target) {
    const delta = Number(target.dataset.delta);
    return this.actor.update({ "system.fortune.value": Math.max(0, this.actor.system.fortune.value + delta) });
  }

  static async #onSpendXP(event, target) {
    const genre = getGenre();
    const adv = genre.advancement;
    const kind = target.dataset.kind;
    const actor = this.actor;
    if (kind === "award") return actor.update({ "system.experience.earned": actor.system.experience.earned + adv.award });
    if (kind === "ability") {
      const name = target.dataset.name ?? await DialogV2.prompt({
        window: { title: game.i18n.format("SANCTION.XP.LearnAbility", { term: genre.identity.terms.ability }) },
        classes: ["sanction"],
        content: `<div class="form-group"><input type="text" name="name" autofocus></div>`,
        ok: { callback: (e, b) => b.form.elements.name.value.trim() },
        rejectClose: false
      });
      if (!name) return;
      const r = genre.lifepath.restricted;
      if (genre.isRestricted(name) && genre.restrictedCount(actor.items.filter(i => i.type === "ability").map(i => i.name)) >= r.max) {
        return ui.notifications.warn(game.i18n.format("SANCTION.Creator.RestrictedLimit", { n: r.max, label: r.label || game.i18n.localize("SANCTION.Builder.Restricted") }));
      }
      if (!(await actor.spendExperience(adv.abilityCost))) return;
      return actor.createEmbeddedDocuments("Item", [{ name, type: "ability", system: { source: target.dataset.source ?? "" } }]);
    }
    if (kind === "hit") {
      const cost = hitCost(actor.system.hits.max, adv.hitsMultiplier);
      const cap = genre.harm.hitsCap ? genre.harm.hits * genre.harm.hitsCap : Infinity;
      if (actor.system.hits.max >= cap) return ui.notifications.warn(game.i18n.localize("SANCTION.XP.HitCap"));
      if (!(await actor.spendExperience(cost))) return;
      return actor.update({ "system.hits.max": actor.system.hits.max + 1, "system.hits.value": actor.system.hits.value + 1 });
    }
    if (kind === "resource") {
      const key = target.dataset.key;
      if (actor.resourceStep(key) >= 4) return ui.notifications.warn(game.i18n.localize("SANCTION.XP.MaxDie"));
      if (!(await actor.spendExperience(adv.resourceCost))) return;
      return actor.stepResource(key, 1);
    }
    if (kind === "fortune") {
      if (!(await actor.spendExperience(adv.fortuneCost))) return;
      if (genre.fortune.mode === "tally") return actor.update({ "system.fortune.value": actor.system.fortune.value + adv.fortuneAmount });
      const party = findParty(actor);
      if (party) return party.update({ "system.fortune.value": party.system.fortune.value + adv.fortuneAmount });
    }
  }

  static #onOpenCreator() {
    return new CharacterCreator(this.actor).render(true);
  }

  static #onRefresh(event, target) {
    return this.actor.refreshFor(target.dataset.cadence);
  }
}
