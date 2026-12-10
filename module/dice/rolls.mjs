/**
 * Every Sanction roll goes through here: Challenges, Call to Fail, Take a Chance, Resistance,
 * Supply Dice, track dice, paired tests, Hit Resolution and Disposition.
 * All dice share the Falter principle: 1-2 Falters, 3+ succeeds.
 */
import { SANCTION, SYSTEM_ID, TEMPLATES } from "../config.mjs";
import {
  stepFormula, stepLabel, resolveSteps, isFalter, takeAChanceSucceeds, stepAfterUsage,
  pairedTestOutcome, findRow, dieFormula, exhaustOutcome
} from "../helpers/steps.mjs";
import { getGenre } from "../helpers/genre.mjs";

const { renderTemplate } = foundry.applications.handlebars;

export class SanctionRoll extends Roll {
  /** The single die result, for one-die Sanction rolls. */
  get result() {
    return this.total;
  }
  get falter() {
    return isFalter(this.total);
  }
}

/* -------------------------------------------- */
/*  Chat output                                 */
/* -------------------------------------------- */

/**
 * Post a Sanction chat card.
 * @param {object} card     Template data: title, subtitle, die, total, outcome, sources, consequence, lines, buttons
 * @param {object} options  { actor, roll, rolls, flags, whisper }
 */
export async function postCard(card, { actor = null, roll = null, rolls = null, flags = {}, whisper = null, speaker = null } = {}) {
  const content = await renderTemplate(`${TEMPLATES}/chat/card.hbs`, { ...card, suits: SANCTION.suits });
  const data = {
    content,
    speaker: speaker ?? ChatMessage.getSpeaker({ actor }),
    flags: { [SYSTEM_ID]: flags }
  };
  if (rolls?.length) data.rolls = rolls;
  else if (roll) data.rolls = [roll];
  if (whisper) data.whisper = whisper;
  try {
    ChatMessage.applyMode(data);
  } catch (err) {
    // Roll modes moved or renamed: post publicly rather than fail.
  }
  return ChatMessage.create(data);
}

function outcomeLabel(falter) {
  return game.i18n.localize(falter ? "SANCTION.Roll.Falter" : "SANCTION.Roll.Success");
}

/* -------------------------------------------- */
/*  Challenge                                   */
/* -------------------------------------------- */

/**
 * Roll a Challenge. If the final die is below D4 a Call to Fail card is posted instead.
 * @param {object} ctx
 * @param {Actor} ctx.actor
 * @param {string} ctx.label           e.g. "Physical"
 * @param {number} ctx.baseStep
 * @param {{label:string, steps:number}[]} ctx.modifiers
 * @param {string} [ctx.consequence]   The stated Consequence of a Falter.
 * @param {string} [ctx.targetUuid]    A Threat being attacked or defended against.
 * @param {string} [ctx.resourceKey]
 * @param {string} [ctx.kind]          "challenge" | "attack" | "defend"
 */
export async function rollChallenge(ctx) {
  const { actor, label, baseStep, modifiers = [], consequence = "", targetUuid = "", resourceKey = "", kind = "challenge" } = ctx;
  const resolved = resolveSteps(baseStep, modifiers.map(m => m.steps));
  const sources = modifiers.filter(m => m.steps).map(m => ({ label: m.label, steps: m.steps, up: m.steps > 0 }));
  const flags = {
    type: "challenge", actorUuid: actor?.uuid ?? "", label, baseStep, modifiers, consequence, targetUuid,
    resourceKey, kind, step: resolved.step
  };

  if (resolved.callToFail) {
    flags.type = "callToFail";
    return postCard({
      title: label,
      subtitle: game.i18n.localize("SANCTION.Roll.CallToFail"),
      die: game.i18n.localize("SANCTION.Roll.BelowD4"),
      outcome: "calltofail",
      outcomeLabel: game.i18n.localize("SANCTION.Roll.CallToFail"),
      sources,
      baseDie: stepLabel(baseStep),
      consequence,
      hint: game.i18n.localize("SANCTION.Roll.CallToFailHint"),
      buttons: [
        { action: "ctfAccept", icon: "fa-solid fa-check", label: game.i18n.localize("SANCTION.Roll.TakeThePain") },
        { action: "ctfDecline", icon: "fa-solid fa-person-walking-arrow-loop-left", label: game.i18n.localize("SANCTION.Roll.DropOut") }
      ]
    }, { actor, flags });
  }

  const roll = await new SanctionRoll(stepFormula(resolved.step)).evaluate();
  return postChallengeCard({ actor, roll, flags, sources, resolved, label, baseStep, consequence, targetUuid, kind });
}

async function postChallengeCard({ actor, roll, flags, sources, resolved, label, baseStep, consequence, targetUuid, kind, rerollNote = "" }) {
  const falter = roll.falter;
  const genre = getGenre();
  const target = targetUuid ? await fromUuid(targetUuid) : null;
  flags.total = roll.total;
  flags.falter = falter;

  const buttons = [];
  if (genre.fortune.enabled) {
    buttons.push({ action: "fortune", icon: "fa-solid fa-clover", label: game.i18n.format("SANCTION.Roll.SpendFortune", { name: genre.fortune.name }) });
  }
  if (falter) {
    for (const el of genre.elements.filter(e => e.type === "counter" && e.recastFalter)) {
      buttons.push({ action: "recastFalter", icon: "fa-solid fa-star", label: game.i18n.format("SANCTION.Roll.Recast", { name: el.label }), data: { element: el.key } });
    }
    if (consequence) {
      buttons.push({ action: "applyConsequence", icon: "fa-solid fa-droplet", label: game.i18n.format("SANCTION.Roll.ApplyNamed", { name: consequence }), gm: true, data: { name: consequence } });
    }
    if (genre.harm.falterConsequence) {
      buttons.push({ action: "applyConsequence", icon: "fa-solid fa-face-grimace", label: game.i18n.format("SANCTION.Roll.ApplyNamed", { name: genre.harm.falterConsequence }), data: { name: genre.harm.falterConsequence, self: "1" } });
    }
    if (target?.type === "npc" && kind !== "challenge") {
      buttons.push({ action: "hitResolution", icon: "fa-solid fa-burst", label: game.i18n.format("SANCTION.Roll.HitResolutionFrom", { name: target.name }), gm: true });
    }
  } else if (target && kind === "attack") {
    buttons.push({ action: "damageTarget", icon: "fa-solid fa-heart-crack", label: game.i18n.format("SANCTION.Roll.DamageTarget", { name: target.name }), gm: true });
  }
  buttons.push({ action: "applyConsequence", icon: "fa-solid fa-plus", label: game.i18n.localize("SANCTION.Roll.ApplyConsequence"), gm: true });

  return postCard({
    title: label,
    subtitle: target ? game.i18n.format(kind === "defend" ? "SANCTION.Roll.DefendAgainst" : "SANCTION.Roll.Against", { name: target.name }) : "",
    die: stepLabel(resolved.step),
    baseDie: stepLabel(baseStep),
    capped: resolved.capped,
    total: roll.total,
    outcome: falter ? "falter" : "success",
    outcomeLabel: outcomeLabel(falter),
    sources,
    consequence,
    note: rerollNote,
    buttons
  }, { actor, roll, flags });
}

/** Re-roll a Challenge from its chat message after Fortune is spent. */
export async function rerollChallenge(message, note) {
  const flags = message.flags[SYSTEM_ID];
  const actor = flags.actorUuid ? await fromUuid(flags.actorUuid) : null;
  const resolved = resolveSteps(flags.baseStep, flags.modifiers.map(m => m.steps));
  const roll = await new SanctionRoll(stepFormula(resolved.step)).evaluate();
  const sources = flags.modifiers.filter(m => m.steps).map(m => ({ label: m.label, steps: m.steps, up: m.steps > 0 }));
  return postChallengeCard({
    actor, roll, flags: foundry.utils.deepClone(flags), sources, resolved, label: flags.label, baseStep: flags.baseStep,
    consequence: flags.consequence, targetUuid: flags.targetUuid, kind: flags.kind, rerollNote: note
  });
}

/* -------------------------------------------- */
/*  Simple dice                                 */
/* -------------------------------------------- */

/** Take a Chance: D6, 4+ succeeds. */
export async function takeAChance({ actor = null, label = "" } = {}) {
  const roll = await new SanctionRoll("1d6").evaluate();
  const ok = takeAChanceSucceeds(roll.total);
  return postCard({
    title: game.i18n.localize("SANCTION.Roll.TakeAChance"),
    subtitle: label,
    die: "D6",
    total: roll.total,
    outcome: ok ? "success" : "falter",
    outcomeLabel: outcomeLabel(!ok),
    hint: game.i18n.localize("SANCTION.Roll.TakeAChanceHint")
  }, { actor, roll, flags: { type: "chance", total: roll.total } });
}

/**
 * Roll a Resistance die after harm. A Falter lets the harm through.
 * @param {Actor} actor  The protected actor.
 * @param {number} step  Resistance step.
 * @param {number} modifier Steps (e.g. armour piercing -1).
 */
export async function rollResistance(actor, step, modifier = 0, label = "") {
  const final = step + modifier;
  if (final < 0) {
    return postCard({
      title: game.i18n.localize("SANCTION.Roll.Resistance"),
      subtitle: label,
      die: game.i18n.localize("SANCTION.Roll.BelowD4"),
      outcome: "falter",
      outcomeLabel: game.i18n.localize("SANCTION.Roll.NoDefence")
    }, { actor, flags: { type: "resistance" } });
  }
  const roll = await new SanctionRoll(stepFormula(final)).evaluate();
  return postCard({
    title: game.i18n.localize("SANCTION.Roll.Resistance"),
    subtitle: label,
    die: stepLabel(final),
    baseDie: modifier ? stepLabel(step) : "",
    total: roll.total,
    outcome: roll.falter ? "falter" : "success",
    outcomeLabel: game.i18n.localize(roll.falter ? "SANCTION.Roll.HarmGetsThrough" : "SANCTION.Roll.Resisted")
  }, { actor, roll, flags: { type: "resistance", total: roll.total } });
}

/** Roll an item's Supply Die. A Falter Steps it Down; a Falter on D4 empties it. */
export async function rollSupply(item) {
  const s = item.system;
  if (!s.hasSupply || s.supply < 0) {
    ui.notifications.warn(game.i18n.format("SANCTION.Gear.Depleted", { name: item.name }));
    return null;
  }
  const roll = await new SanctionRoll(stepFormula(s.supply)).evaluate();
  const next = stepAfterUsage(s.supply, roll.total);
  await item.update({ "system.supply": next });
  const note = next === s.supply
    ? game.i18n.localize("SANCTION.Gear.SupplyHolds")
    : next < 0 ? game.i18n.localize("SANCTION.Gear.SupplyEmpty") : game.i18n.format("SANCTION.Gear.SupplyDown", { die: stepLabel(next) });
  return postCard({
    title: item.name,
    subtitle: game.i18n.localize("SANCTION.Gear.SupplyDie"),
    die: stepLabel(s.supply),
    total: roll.total,
    outcome: roll.falter ? "falter" : "success",
    outcomeLabel: outcomeLabel(roll.falter),
    note
  }, { actor: item.actor, roll, flags: { type: "supply" } });
}

/**
 * Roll a track die element (e.g. Unravelling, Decorum, Ego). Falter Steps it Down.
 * @param {object} opts { actor, element, state, target, path }
 */
export async function rollTrackDie({ actor, element, step, target = 3, path }) {
  if (step < 0) {
    ui.notifications.warn(game.i18n.format("SANCTION.Element.Exhausted", { name: element.label }));
    return null;
  }
  const roll = await new SanctionRoll(stepFormula(step)).evaluate();
  // Against a counter (e.g. Ego vs highest Reputation) the counter is the threshold; otherwise the Falter principle applies.
  const falter = element.targetCounter ? roll.total < target : roll.total < Math.max(3, target);
  const next = falter ? Math.max(-1, step - 1) : step;
  const updates = path ? { [path]: next } : {};
  const lines = [];
  const rolls = [roll];
  if (element.targetCounter || target > 3) lines.push(game.i18n.format("SANCTION.Element.TargetLine", { target }));
  if (falter) lines.push(next < 0 ? game.i18n.format("SANCTION.Element.FellBelow", { name: element.label }) : game.i18n.format("SANCTION.Element.SteppedDown", { die: stepLabel(next) }));

  // The outcome table: looked up by the track roll, or by its own roll on a Falter ("1@die" uses the die before it Stepped Down).
  let outcomeRow = null;
  if (falter && element.outcomes?.length) {
    const formula = dieFormula(element.formula, step);
    if (formula) {
      const extra = await new Roll(formula).evaluate();
      rolls.push(extra);
      outcomeRow = findRow(element.outcomes, extra.total);
      lines.push(game.i18n.format("SANCTION.Element.OutcomeRoll", { formula, total: extra.total }));
    } else outcomeRow = findRow(element.outcomes, roll.total);
  }
  if (outcomeRow) lines.push(`<strong>${outcomeRow.name}</strong> ${outcomeRow.description}`);

  // Falling below D4 can count against a counter of past exhaustions (Shades' lapses in Decorum).
  if (falter && next < 0 && element.exhaustCounter && actor) {
    const counter = getGenre().elements.find(e => e.key === element.exhaustCounter);
    const previous = Number(actor.system.elements?.[element.exhaustCounter]?.value ?? counter?.start ?? 0);
    let check = null;
    if (previous > 0 && element.exhaustCheck) {
      check = await new Roll(element.exhaustCheck).evaluate();
      rolls.push(check);
    }
    const out = exhaustOutcome(previous, check?.total ?? null);
    updates[`system.elements.${element.exhaustCounter}.value`] = out.count;
    lines.push(game.i18n.format("SANCTION.Element.ExhaustCount", { name: counter?.label ?? element.exhaustCounter, n: out.count }));
    if (check) {
      lines.push(game.i18n.format("SANCTION.Element.ExhaustCheck", { formula: element.exhaustCheck, total: check.total, n: out.count }));
      if (out.worst) lines.push(`<strong>${element.exhaustNote || game.i18n.localize("SANCTION.Element.ExhaustWorst")}</strong>`);
      else lines.push(game.i18n.localize("SANCTION.Element.ExhaustSpared"));
    }
  }
  if (actor && Object.keys(updates).length) await actor.update(updates);
  return postCard({
    title: element.label,
    subtitle: actor?.name,
    die: stepLabel(step),
    total: roll.total,
    outcome: falter ? "falter" : "success",
    outcomeLabel: outcomeLabel(falter),
    lines
  }, { actor, rolls, flags: { type: "track", element: element.key } });
}

/** Paired dice test, e.g. Virtue against Sin. */
export async function rollPairedTest({ actor, element, index, modifier = 0 }) {
  const pair = element.pairs[index];
  const state = actor.system.elements?.[element.key]?.pairs?.[index] ?? {};
  const step = state.step ?? pair.step;
  const target = state.target ?? element.pairTarget;
  if (step < 0) return ui.notifications.warn(game.i18n.format("SANCTION.Element.Exhausted", { name: pair.name }));
  const roll = await new SanctionRoll(stepFormula(step)).evaluate();
  const out = pairedTestOutcome({ step, target, total: roll.total, modifier, resetTo: element.pairReset });
  const pairs = foundry.utils.deepClone(actor.system.elements?.[element.key]?.pairs ?? []);
  pairs[index] = { step: out.step, target: out.target };
  await actor.update({ [`system.elements.${element.key}.pairs`]: pairs });
  const lines = [game.i18n.format("SANCTION.Element.PairLine", { name: pair.pairName, target: target + Number(modifier || 0) })];
  if (!out.success) {
    lines.push(game.i18n.format("SANCTION.Element.PairRises", { name: pair.pairName, target: out.target }));
    if (out.steppedDown) lines.push(game.i18n.format("SANCTION.Element.SteppedDown", { die: stepLabel(out.step) }));
    if (pair.note) lines.push(pair.note);
  }
  return postCard({
    title: `${pair.name} / ${pair.pairName}`,
    subtitle: element.label,
    die: stepLabel(step),
    total: roll.total,
    outcome: out.success ? "success" : "falter",
    outcomeLabel: outcomeLabel(!out.success),
    lines
  }, { actor, roll, flags: { type: "paired" } });
}

/* -------------------------------------------- */
/*  GM tools                                    */
/* -------------------------------------------- */

/** Roll an NPC's Hit Resolution table and post the outcome with Apply buttons. */
export async function rollHitResolution(npc, { defenderUuid = "" } = {}) {
  const hr = npc.system.hitResolution;
  const roll = await new SanctionRoll(hr.formula || "1d8").evaluate();
  const row = findRow(hr.rows, roll.total);
  const effect = row?.effect ?? "";
  const harm = parseHarm(effect);
  const defender = defenderUuid ? await fromUuid(defenderUuid) : null;
  const buttons = [];
  if (harm.hits || harm.consequences.length) {
    buttons.push({
      action: "applyHarm", icon: "fa-solid fa-heart-crack", gm: true,
      label: defender ? game.i18n.format("SANCTION.Roll.ApplyTo", { name: defender.name }) : game.i18n.localize("SANCTION.Roll.ApplyToSelected"),
      data: { hits: harm.hits, consequences: harm.consequences.join("|") }
    });
  }
  const res = defender?.resistanceStep?.();
  if (defender && res !== undefined && res >= 0) {
    buttons.unshift({ action: "rollResistance", icon: "fa-solid fa-shield", label: game.i18n.format("SANCTION.Roll.RollResistanceFor", { name: defender.name }) });
  }
  return postCard({
    title: npc.name,
    subtitle: game.i18n.localize("SANCTION.NPC.HitResolution"),
    die: (hr.formula || "1d8").toUpperCase(),
    total: roll.total,
    outcome: "info",
    outcomeLabel: row ? `${SANCTION.suits[row.suit] ?? ""} ${row.action}` : "—",
    lines: row ? [effect] : [],
    buttons
  }, { actor: npc, roll, flags: { type: "hitResolution", defenderUuid, npcUuid: npc.uuid } });
}

/**
 * Pull Hits and named Consequences out of a Hit Resolution effect such as
 * "1 Hit, plus 2x Bleeding" or "Bruised".
 */
export function parseHarm(effect) {
  const text = String(effect ?? "");
  const hitsMatch = text.match(/(\d+)\s*Hits?\b/i);
  const hits = hitsMatch ? Number(hitsMatch[1]) : 0;
  const consequences = [];
  const genre = getGenre();
  for (const c of genre.harm.consequences) {
    if (!c.name) continue;
    const re = new RegExp(`(?:(\\d+)\\s*x\\s*)?\\b${c.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    const m = text.match(re);
    if (m) for (let i = 0; i < Number(m[1] ?? 1); i++) consequences.push(c.name);
  }
  // A lone capitalised word with no Hits (e.g. "Bruised") is a Consequence even if the genre doesn't list it.
  if (!hits && !consequences.length && /^[A-Z][a-z]+$/.test(text.trim()) && !/^Make/i.test(text)) consequences.push(text.trim());
  return { hits, consequences };
}

/** Disposition: three d10s, one each for Reaction, Attitude and Manner. */
export async function rollDisposition(actor = null) {
  const roll = await new SanctionRoll("1d10 + 1d10 + 1d10").evaluate();
  const [r, a, m] = roll.dice.map(d => d.total);
  const reaction = findRow(SANCTION.disposition, r)?.reaction;
  const attitude = findRow(SANCTION.disposition, a)?.attitude;
  const manner = findRow(SANCTION.disposition, m)?.manner;
  if (actor?.type === "npc" && actor.isOwner) {
    await actor.update({ "system.disposition": { reaction, attitude, manner } });
  }
  return postCard({
    title: game.i18n.localize("SANCTION.NPC.Disposition"),
    subtitle: actor?.name ?? "",
    die: "3 × D10",
    outcome: "info",
    outcomeLabel: `${reaction} · ${attitude} · ${manner}`,
    lines: [
      `${game.i18n.localize("SANCTION.NPC.Reaction")}: ${r} → <strong>${reaction}</strong>`,
      `${game.i18n.localize("SANCTION.NPC.Attitude")}: ${a} → <strong>${attitude}</strong>`,
      `${game.i18n.localize("SANCTION.NPC.Manner")}: ${m} → <strong>${manner}</strong>`
    ]
  }, { actor, roll, flags: { type: "disposition" }, whisper: game.users.filter(u => u.isGM).map(u => u.id) });
}

/** Roll on a genre table (lifepath, gear, power list) and post the result. */
export async function rollOnRows({ title, formula, rows, actor = null, render = r => r?.name ?? "" }) {
  const roll = await new SanctionRoll(formula || "1d6").evaluate();
  const row = findRow(rows, roll.total);
  await postCard({
    title,
    die: formula.toUpperCase(),
    total: roll.total,
    outcome: "info",
    outcomeLabel: row ? render(row) : "—"
  }, { actor, roll, flags: { type: "table" } });
  return { roll, row };
}

/** Hazard procedures from the core book, as one picker. */
export async function rollHazard(kind, actor = null) {
  switch (kind) {
    case "disease": {
      const nasty = await new SanctionRoll("1d6").evaluate();
      const s1 = await new SanctionRoll("1d8").evaluate();
      const s2 = await new SanctionRoll("1d8").evaluate();
      const dur = await new SanctionRoll(nasty.falter ? "6d6" : "3d6").evaluate();
      const unit = await new SanctionRoll("1d10").evaluate();
      const symptoms = [...new Set([s1.total, s2.total])].map(n => SANCTION.diseaseSymptoms[n - 1]);
      return postCard({
        title: game.i18n.localize("SANCTION.Hazard.Disease"),
        outcome: nasty.falter ? "falter" : "info",
        outcomeLabel: game.i18n.localize(nasty.falter ? "SANCTION.Hazard.Nasty" : "SANCTION.Hazard.Benign"),
        lines: [
          `${game.i18n.localize("SANCTION.Hazard.Symptoms")}: <strong>${symptoms.join(", ")}</strong>`,
          `${game.i18n.localize("SANCTION.Hazard.Duration")}: <strong>${dur.total} ${game.i18n.localize(unit.falter ? "SANCTION.Hazard.Days" : "SANCTION.Hazard.Hours")}</strong>`
        ]
      }, { actor, roll: nasty, flags: { type: "hazard" } });
    }
    case "ignition":
    case "burst": {
      const r = await new SanctionRoll("1d6").evaluate();
      const ignition = kind === "ignition";
      return postCard({
        title: game.i18n.localize(ignition ? "SANCTION.Hazard.Ignition" : "SANCTION.Hazard.Burst"),
        die: "D6", total: r.total,
        outcome: r.falter ? "falter" : "success",
        outcomeLabel: ignition
          ? game.i18n.localize(r.falter ? "SANCTION.Hazard.CatchFire" : "SANCTION.Hazard.FlameDies")
          : (r.falter ? "2 × Burnt" : "1 × Burnt")
      }, { actor, roll: r, flags: { type: "hazard" } });
    }
    default:
      return null;
  }
}
