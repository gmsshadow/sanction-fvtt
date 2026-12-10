import { getGenre } from "../helpers/genre.mjs";
import { hitsCrossed, stepLabel, clampStep } from "../helpers/steps.mjs";
import { postCard, takeAChance } from "../dice/rolls.mjs";
import { defaultPoolSize } from "../helpers/fortune.mjs";

const { DialogV2 } = foundry.applications.api;

export class SanctionActor extends Actor {

  /** @override */
  async _preCreate(data, options, user) {
    const allowed = await super._preCreate(data, options, user);
    if (allowed === false) return false;
    const genre = getGenre();
    const updates = {};
    if (this.type === "character") {
      updates["prototypeToken.actorLink"] = true;
      updates["prototypeToken.disposition"] = CONST.TOKEN_DISPOSITIONS.FRIENDLY;
      if (!data.system?.resources || !Object.keys(data.system.resources).length) {
        const base = genre.creation.method === "lifepath" ? 0 : genre.creation.baseStep;
        updates["system.resources"] = Object.fromEntries(genre.resources.map(r => [r.key, { step: base, max: base }]));
      }
      if (data.system?.hits === undefined) updates["system.hits"] = { value: genre.harm.hits, max: genre.harm.hits };
      if (data.system?.fortune === undefined && genre.fortune.mode === "tally") updates["system.fortune.value"] = genre.fortune.tally;
      if (data.system?.elements === undefined) updates["system.elements"] = initialElementState(genre.elementsFor("character"));
    } else if (this.type === "party") {
      updates["prototypeToken.actorLink"] = true;
      updates["ownership.default"] = CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER;
      if (data.system?.fortune === undefined) {
        const size = defaultPoolSize();
        updates["system.fortune"] = { value: size, max: size };
      }
      if (data.system?.elements === undefined) updates["system.elements"] = initialElementState(genre.elementsFor("party"));
      if (!data.img) updates.img = "icons/svg/village.svg";
    } else if (this.type === "npc") {
      updates["prototypeToken.disposition"] = CONST.TOKEN_DISPOSITIONS.HOSTILE;
      if (!data.system?.hitResolution) {
        updates["system.hitResolution"] = foundry.utils.deepClone({ formula: genre.harm.hitResolution.formula, rows: genre.harm.hitResolution.rows });
      }
    }
    this.updateSource(updates);
  }

  /* -------------------------------------------- */
  /*  Accessors                                   */
  /* -------------------------------------------- */

  resourceStep(key) {
    return this.system.resources?.[key]?.step ?? 0;
  }

  /** Best Resistance this actor has: NPC stat, or the best equipped gear for a character. -1 if none. */
  resistanceStep() {
    if (this.type === "npc") return this.system.resistance;
    const gear = this.items.filter(i => i.type === "gear" && i.system.hasResistance && i.system.equipped);
    return gear.length ? Math.max(...gear.map(g => g.system.resistance)) : -1;
  }

  /** Current state of a genre element on this actor, filled from its definition. */
  elementState(el) {
    const s = this.system.elements?.[el.key] ?? {};
    return {
      value: s.value ?? el.start,
      step: s.step ?? el.step,
      uses: s.uses ?? el.usesPerSession,
      pairs: el.pairs.map((p, i) => ({ step: s.pairs?.[i]?.step ?? p.step, target: s.pairs?.[i]?.target ?? el.pairTarget }))
    };
  }

  get consequences() {
    return this.items.filter(i => i.type === "consequence");
  }

  /* -------------------------------------------- */
  /*  Harm                                        */
  /* -------------------------------------------- */

  /**
   * Add a named Consequence, stacking with any existing one of the same name.
   * Crossing the 3rd, 5th, 7th... of one name costs a Hit.
   */
  async addConsequence(name, count = 1, { silent = false } = {}) {
    name = String(name ?? "").trim();
    if (!name || count <= 0) return null;
    const genre = getGenre();
    const def = genre.consequence(name);
    let item = this.consequences.find(c => c.name.toLowerCase() === name.toLowerCase());
    let before = 0;
    if (item) {
      before = item.system.count;
      await item.update({ "system.count": before + count });
    } else {
      [item] = await this.createEmbeddedDocuments("Item", [{
        name: def?.name ?? name,
        type: "consequence",
        img: "icons/svg/blood.svg",
        system: {
          count,
          lethal: def?.lethal ?? true,
          lingering: def?.lingering ?? false,
          noHits: def?.noHits ?? false,
          description: def?.description ?? ""
        }
      }]);
    }
    const after = before + count;
    const lines = [game.i18n.format("SANCTION.Consequence.Added", { name: item.name, count: after })];
    const crossed = item.system.noHits ? 0 : hitsCrossed(before, after);
    if (!silent) {
      await postCard({
        title: this.name,
        outcome: "falter",
        outcomeLabel: `${item.name} ×${after}`,
        lines: crossed ? [...lines, game.i18n.format("SANCTION.Consequence.CostsHits", { hits: crossed })] : lines
      }, { actor: this, flags: { type: "harm" } });
    }
    if (crossed) {
      if (!item.system.lethal) {
        await postCard({
          title: this.name,
          outcome: "info",
          outcomeLabel: game.i18n.localize("SANCTION.Consequence.SubdueCheck"),
          hint: game.i18n.localize("SANCTION.Consequence.SubdueHint")
        }, { actor: this, flags: { type: "harm" } });
        if (this.hasPlayerOwner || game.user.isGM) await takeAChance({ actor: this, label: game.i18n.localize("SANCTION.Consequence.SubdueCheck") });
      } else {
        await this.loseHits(crossed);
      }
    }
    return item;
  }

  /** Apply harm: Hits then Consequences. */
  async applyHarm({ hits = 0, consequences = [] } = {}) {
    if (hits) await this.loseHits(hits);
    for (const c of consequences) await this.addConsequence(c, 1);
  }

  /**
   * Lose Hits. A character at 0 Hits is Out of Action; further harm Steps Down Resources (player's choice),
   * and any Resource below D4 means death.
   */
  async loseHits(n) {
    n = Math.max(0, Number(n) || 0);
    if (!n) return;
    const current = this.system.hits.value;
    const absorbed = Math.min(current, n);
    let overflow = n - absorbed;
    await this.update({ "system.hits.value": current - absorbed });
    const lines = [game.i18n.format("SANCTION.Harm.LostHits", { hits: absorbed, left: current - absorbed })];
    if (current - absorbed <= 0) lines.push(game.i18n.localize("SANCTION.Harm.OutOfAction"));
    if (this.type === "character" && overflow > 0) {
      while (overflow-- > 0) {
        const key = await this.#chooseResourceToLose();
        if (!key) break;
        const next = this.resourceStep(key) - 1;
        await this.update({ [`system.resources.${key}.step`]: Math.max(-1, next) });
        const label = getGenre().resourceMap[key]?.label ?? key;
        lines.push(game.i18n.format("SANCTION.Harm.ResourceLost", { resource: label, die: stepLabel(next) }));
        if (next < 0) {
          await this.update({ "system.dead": true });
          lines.push(`<strong>${game.i18n.localize("SANCTION.Harm.Dead")}</strong>`);
          break;
        }
      }
    }
    await postCard({
      title: this.name,
      outcome: "falter",
      outcomeLabel: game.i18n.localize("SANCTION.Harm.Harm"),
      lines
    }, { actor: this, flags: { type: "harm" } });
  }

  async #chooseResourceToLose() {
    const genre = getGenre();
    const options = genre.resources.map(r => `<option value="${r.key}">${r.label} (${stepLabel(this.resourceStep(r.key))})</option>`).join("");
    return DialogV2.prompt({
      window: { title: game.i18n.format("SANCTION.Harm.ChooseResource", { name: this.name }) },
      classes: ["sanction"],
      content: `<p>${game.i18n.localize("SANCTION.Harm.ChooseResourceHint")}</p><div class="form-group"><select name="key">${options}</select></div>`,
      ok: { label: game.i18n.localize("SANCTION.Harm.StepDown"), callback: (e, b) => b.form.elements.key.value },
      rejectClose: false
    });
  }

  /* -------------------------------------------- */
  /*  Recovery                                    */
  /* -------------------------------------------- */

  /**
   * @param {"break"|"sleep"|"night"} kind
   *   break: recover one Consequence (up to 20 minutes); sleep: 2 hours = 1 Hit; night: 8 hours = all Hits and Consequences.
   */
  async recover(kind, consequenceId = null) {
    const lines = [];
    if (kind === "break") {
      const item = consequenceId ? this.items.get(consequenceId) : this.consequences.find(c => !c.system.lingering);
      if (!item) return ui.notifications.info(game.i18n.localize("SANCTION.Recover.NothingToRecover"));
      if (item.system.count > 1) await item.update({ "system.count": item.system.count - 1 });
      else await item.delete();
      lines.push(game.i18n.format("SANCTION.Recover.ConsequenceRecovered", { name: item.name }));
    } else if (kind === "sleep") {
      const hits = Math.min(this.system.hits.max, this.system.hits.value + 1);
      await this.update({ "system.hits.value": hits });
      lines.push(game.i18n.format("SANCTION.Recover.HitRecovered", { hits }));
    } else if (kind === "night") {
      await this.update({ "system.hits.value": this.system.hits.max });
      const clear = this.consequences.filter(c => !c.system.lingering).map(c => c.id);
      if (clear.length) await this.deleteEmbeddedDocuments("Item", clear);
      lines.push(game.i18n.localize("SANCTION.Recover.NightDone"));
      const lingering = this.consequences.filter(c => c.system.lingering);
      if (lingering.length) lines.push(game.i18n.format("SANCTION.Recover.Lingering", { names: lingering.map(c => c.name).join(", ") }));
    }
    return postCard({ title: this.name, outcome: "success", outcomeLabel: game.i18n.localize(`SANCTION.Recover.${kind}`), lines }, { actor: this, flags: { type: "recover" } });
  }

  /** Reset genre elements and Fortune that refresh on this cadence ("session" or "adventure"). */
  async refreshFor(cadence) {
    const genre = getGenre();
    const scope = this.type === "party" ? "party" : "character";
    const updates = {};
    for (const el of genre.elementsFor(scope)) {
      if (el.type === "powerList" && cadence === "session") updates[`system.elements.${el.key}.uses`] = el.usesPerSession;
      if (el.refresh !== cadence && !(el.refresh === "session" && cadence === "adventure")) continue;
      if (el.type === "pool" || el.type === "counter") updates[`system.elements.${el.key}.value`] = el.start;
      if (el.type === "trackDie") updates[`system.elements.${el.key}.step`] = el.step;
    }
    const fortuneDue = genre.fortune.refresh === cadence || cadence === "adventure";
    if (fortuneDue && genre.fortune.enabled) {
      if (this.type === "character" && genre.fortune.mode === "tally") updates["system.fortune.value"] = genre.fortune.tally;
      if (this.type === "party" && genre.fortune.mode === "pool") updates["system.fortune.value"] = this.system.fortune.max || defaultPoolSize();
    }
    if (cadence === "adventure" && genre.harm.falterConsequence && this.type === "character") {
      const clear = this.consequences.filter(c => c.name.toLowerCase() === genre.harm.falterConsequence.toLowerCase()).map(c => c.id);
      if (clear.length) await this.deleteEmbeddedDocuments("Item", clear);
    }
    if (this.type === "character" && cadence === "session") {
      for (const p of this.items.filter(i => i.type === "power")) await p.update({ "system.usesLeft": p.system.usesPerSession });
    }
    if (Object.keys(updates).length) await this.update(updates);
  }

  /* -------------------------------------------- */
  /*  Advancement                                 */
  /* -------------------------------------------- */

  async spendExperience(cost) {
    const value = this.system.experience.value;
    if (value < cost) {
      ui.notifications.warn(game.i18n.format("SANCTION.XP.NotEnough", { cost, name: getGenre().advancement.abbr }));
      return false;
    }
    await this.update({ "system.experience.spent": this.system.experience.spent + cost });
    return true;
  }

  async stepResource(key, delta) {
    const next = clampStep(this.resourceStep(key) + delta);
    return this.update({ [`system.resources.${key}.step`]: next, [`system.resources.${key}.max`]: Math.max(next, this.system.resources?.[key]?.max ?? 0) });
  }
}

export function initialElementState(elements) {
  const state = {};
  for (const el of elements) {
    state[el.key] = { value: el.start, step: el.step, uses: el.usesPerSession, pairs: el.pairs.map(p => ({ step: p.step, target: el.pairTarget })) };
  }
  return state;
}
