/**
 * The Challenge dialog: base die, toggled Step sources, live preview of the final die,
 * and a Call to Fail warning when the die drops below D4.
 */
import { TEMPLATES } from "../config.mjs";
import { getGenre } from "../helpers/genre.mjs";
import { resolveSteps, stepLabel } from "../helpers/steps.mjs";
import { rollChallenge } from "../dice/rolls.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class RollDialog extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(actor, { resourceKey = null, abilityId = null, gearId = null, label = null } = {}, options = {}) {
    super(options);
    this.actor = actor;
    const genre = getGenre();
    this.state = {
      resourceKey: resourceKey ?? genre.resources[0]?.key,
      kind: "challenge",
      situation: 0,
      consequence: "",
      checked: new Set([abilityId, gearId].filter(Boolean)),
      label
    };
    const targets = [...(game.user.targets ?? [])].map(t => t.actor).filter(a => a?.type === "npc");
    this.target = targets.length === 1 ? targets[0] : null;
    if (this.target) {
      this.state.kind = "attack";
      if (this.target.system.potency) this.state.checked.add("potency");
    }
  }

  static DEFAULT_OPTIONS = {
    id: "sanction-roll-{id}",
    tag: "form",
    classes: ["sanction", "sanction-roll-dialog"],
    window: { title: "SANCTION.Roll.DialogTitle", icon: "fa-solid fa-dice-d20", resizable: true },
    position: { width: 420, height: "auto" },
    form: { handler: RollDialog.#onSubmit, submitOnChange: false, closeOnSubmit: true },
    actions: {}
  };

  static PARTS = {
    form: { template: `${TEMPLATES}/apps/roll-dialog.hbs`, scrollable: [".sources"] }
  };

  get title() {
    return game.i18n.format("SANCTION.Roll.DialogTitleFor", { name: this.actor.name });
  }

  /** Every possible Step source for this roll. */
  _sources() {
    const genre = getGenre();
    const sources = [];
    for (const a of this.actor.items.filter(i => i.type === "ability")) {
      sources.push({ id: a.id, group: genre.identity.terms.abilities, label: a.name, steps: a.system.negative ? -1 : 1, hint: a.system.resource ? genre.resourceMap[a.system.resource]?.abbr : "" });
    }
    for (const g of this.actor.items.filter(i => i.type === "gear" && i.system.bonus)) {
      sources.push({ id: g.id, group: genre.identity.terms.gear, label: g.name, steps: g.system.bonus });
    }
    for (const c of this.actor.items.filter(i => i.type === "consequence" && i.system.stepDown)) {
      sources.push({ id: c.id, group: genre.identity.terms.consequences, label: `${c.name} ×${c.system.count}`, steps: -c.system.stepDown });
    }
    if (this.target) {
      sources.push({ id: "potency", group: game.i18n.localize("SANCTION.NPC.Threat"), label: game.i18n.format("SANCTION.Roll.PotencyOf", { name: this.target.name }), steps: this.target.system.potency, hint: this.target.system.potencyNote });
    }
    return sources.map(s => ({ ...s, checked: this.state.checked.has(s.id), stepText: s.steps > 0 ? `+${s.steps}` : `${s.steps}` }));
  }

  _modifiers() {
    const mods = this._sources().filter(s => s.checked).map(s => ({ label: s.label, steps: s.steps }));
    if (this.state.situation) mods.push({ label: game.i18n.localize("SANCTION.Roll.Situation"), steps: this.state.situation });
    return mods;
  }

  async _prepareContext() {
    const genre = getGenre();
    const base = this.actor.resourceStep(this.state.resourceKey);
    const resolved = resolveSteps(base, this._modifiers().map(m => m.steps));
    const sources = this._sources();
    const groups = {};
    for (const s of sources) (groups[s.group] ??= []).push(s);
    return {
      resources: genre.resources.map(r => ({ ...r, die: stepLabel(this.actor.resourceStep(r.key)), selected: r.key === this.state.resourceKey })),
      kinds: ["challenge", "attack", "defend"].map(k => ({ key: k, label: game.i18n.localize(`SANCTION.Roll.Kind.${k}`), selected: k === this.state.kind })),
      groups: Object.entries(groups).map(([label, items]) => ({ label, items })),
      state: this.state,
      target: this.target,
      baseDie: stepLabel(base),
      finalDie: resolved.callToFail ? game.i18n.localize("SANCTION.Roll.BelowD4") : stepLabel(resolved.step),
      net: resolved.net,
      callToFail: resolved.callToFail,
      capped: resolved.capped,
      consequences: genre.harm.consequences
    };
  }

  /** Keep state in sync and refresh the preview as the user toggles things. */
  _onChangeForm(formConfig, event) {
    super._onChangeForm?.(formConfig, event);
    const el = event.target;
    if (el.name === "resourceKey") this.state.resourceKey = el.value;
    else if (el.name === "kind") this.state.kind = el.value;
    else if (el.name === "situation") this.state.situation = Number(el.value) || 0;
    else if (el.name === "consequence") this.state.consequence = el.value;
    else if (el.dataset.source) {
      if (el.checked) this.state.checked.add(el.dataset.source);
      else this.state.checked.delete(el.dataset.source);
    }
    if (el.name !== "consequence") this.render();
  }

  static async #onSubmit(event, form, formData) {
    const data = formData.object;
    this.state.consequence = data.consequence ?? this.state.consequence;
    const genre = getGenre();
    const res = genre.resourceMap[this.state.resourceKey];
    await rollChallenge({
      actor: this.actor,
      label: this.state.label ?? res?.label ?? this.state.resourceKey,
      resourceKey: this.state.resourceKey,
      baseStep: this.actor.resourceStep(this.state.resourceKey),
      modifiers: this._modifiers(),
      consequence: this.state.consequence,
      targetUuid: this.target?.uuid ?? "",
      kind: this.state.kind
    });
  }
}
