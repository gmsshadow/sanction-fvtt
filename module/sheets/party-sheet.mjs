import { TEMPLATES } from "../config.mjs";
import { SanctionActorSheet } from "./base-actor-sheet.mjs";
import { getGenre } from "../helpers/genre.mjs";
import { stepLabel } from "../helpers/steps.mjs";
import { rollTrackDie, postCard } from "../dice/rolls.mjs";
import { defaultPoolSize } from "../helpers/fortune.mjs";

const PHASES = ["SetScene", "StateGoals", "ResolveActions", "ConfirmOutcomes"];

export class PartySheet extends SanctionActorSheet {
  static DEFAULT_OPTIONS = {
    classes: ["party"],
    position: { width: 640, height: 720 },
    actions: {
      openMember: PartySheet.#onOpenMember,
      removeMember: PartySheet.#onRemoveMember,
      fortuneStep: PartySheet.#onFortuneStep,
      fortuneReset: PartySheet.#onFortuneReset,
      elementValue: PartySheet.#onElementValue,
      elementDie: PartySheet.#onElementDie,
      rollTrack: PartySheet.#onRollTrack,
      moment: PartySheet.#onMoment,
      refreshAll: PartySheet.#onRefreshAll,
      awardAll: PartySheet.#onAwardAll
    }
  };

  static PARTS = {
    sheet: { template: `${TEMPLATES}/actor/party-sheet.hbs`, scrollable: [".party-body"] }
  };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const genre = getGenre();
    const sys = this.actor.system;
    context.members = sys.memberActors.map(a => ({
      uuid: a.uuid, name: a.name, img: a.img,
      hits: a.system.hits?.value ?? 0, maxHits: a.system.hits?.max ?? 0,
      ooa: a.system.outOfAction, dead: a.system.dead,
      resources: genre.resources.map(r => `${r.abbr || r.label} ${stepLabel(a.resourceStep?.(r.key) ?? 0)}`).join(" · "),
      consequences: a.items.filter(i => i.type === "consequence").map(c => `${c.name} ×${c.system.count}`).join(", ")
    }));
    context.fortune = { enabled: genre.fortune.enabled && genre.fortune.mode === "pool", name: genre.fortune.name, value: sys.fortune.value, max: sys.fortune.max };
    context.elements = genre.elementsFor("party").map(el => {
      const state = this.actor.elementState(el);
      return { ...el, state, die: stepLabel(state.step), target: this.#targetFor(el) };
    });
    context.moment = sys.moment;
    context.phases = PHASES.map((p, i) => ({ label: game.i18n.localize(`SANCTION.Moment.${p}`), active: i === sys.phase, n: i + 1 }));
    context.notesHTML = await this._enrich(sys.notes);
    return context;
  }

  /** A track die can roll against the highest counter value among the members (e.g. Ego vs Reputation). */
  #targetFor(el) {
    if (!el.targetCounter) return el.target;
    const genre = getGenre();
    const counter = genre.elements.find(e => e.key === el.targetCounter);
    if (!counter) return el.target;
    const values = this.actor.system.memberActors.map(a => a.elementState?.(counter)?.value ?? 0);
    return Math.max(0, ...values);
  }

  async _onDropActor(event, actor) {
    if (!this.isEditable || actor.type !== "character") return null;
    const members = new Set(this.actor.system.members);
    members.add(actor.uuid);
    return this.actor.update({ "system.members": [...members] });
  }

  static #onOpenMember(event, target) {
    fromUuidSync(target.closest("[data-uuid]").dataset.uuid)?.sheet.render(true);
  }

  static #onRemoveMember(event, target) {
    const uuid = target.closest("[data-uuid]").dataset.uuid;
    return this.actor.update({ "system.members": this.actor.system.members.filter(m => m !== uuid) });
  }

  static #onFortuneStep(event, target) {
    return this.actor.update({ "system.fortune.value": Math.max(0, this.actor.system.fortune.value + Number(target.dataset.delta)) });
  }

  static #onFortuneReset() {
    const size = defaultPoolSize();
    return this.actor.update({ "system.fortune.value": size, "system.fortune.max": size });
  }

  static #onElementValue(event, target) {
    const key = target.closest("[data-element]").dataset.element;
    const el = getGenre().elements.find(e => e.key === key);
    let value = this.actor.elementState(el).value + Number(target.dataset.delta);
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
    return rollTrackDie({ actor: this.actor, element: el, step: this.actor.elementState(el).step, target: this.#targetFor(el), path: `system.elements.${key}.step` });
  }

  static async #onMoment(event, target) {
    const sys = this.actor.system;
    const dir = target.dataset.dir;
    let { moment, phase } = sys;
    if (dir === "reset") { moment = 0; phase = 0; }
    else if (dir === "next") {
      if (moment === 0) { moment = 1; phase = 0; }
      else if (phase < 3) phase += 1;
      else { moment += 1; phase = 0; }
    } else if (dir === "prev") {
      if (phase > 0) phase -= 1;
      else if (moment > 1) { moment -= 1; phase = 3; }
    }
    await this.actor.update({ "system.moment": moment, "system.phase": phase });
    if (moment > 0 && dir !== "reset") {
      await postCard({
        title: game.i18n.format("SANCTION.Moment.Title", { n: moment }),
        outcome: "info",
        outcomeLabel: game.i18n.localize(`SANCTION.Moment.${PHASES[phase]}`),
        hint: game.i18n.localize(`SANCTION.Moment.${PHASES[phase]}Hint`)
      }, { actor: this.actor, flags: { type: "moment" } });
    }
  }

  static async #onRefreshAll(event, target) {
    const cadence = target.dataset.cadence;
    await this.actor.refreshFor(cadence);
    for (const a of this.actor.system.memberActors) if (a.isOwner) await a.refreshFor(cadence);
    ui.notifications.info(game.i18n.localize(`SANCTION.Refresh.${cadence}Done`));
  }

  static async #onAwardAll() {
    const award = getGenre().advancement.award;
    for (const a of this.actor.system.memberActors) {
      if (a.isOwner) await a.update({ "system.experience.earned": a.system.experience.earned + award });
    }
    ui.notifications.info(game.i18n.format("SANCTION.XP.Awarded", { award, abbr: getGenre().advancement.abbr }));
  }
}
