/**
 * Chat card buttons. Cards carry their context in message flags; buttons carry small extras in data attributes.
 */
import { SYSTEM_ID } from "./config.mjs";
import { getGenre } from "./helpers/genre.mjs";
import { rerollChallenge, rollHitResolution, rollResistance, postCard } from "./dice/rolls.mjs";
import { spendFortune } from "./helpers/fortune.mjs";

const { DialogV2 } = foundry.applications.api;

export function onRenderChatMessage(message, html) {
  const flags = message.flags?.[SYSTEM_ID];
  if (!flags) return;
  for (const btn of html.querySelectorAll("[data-sanction-action]")) {
    if (btn.dataset.gm && !game.user.isGM) {
      btn.remove();
      continue;
    }
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      onCardButton(message, btn).catch(err => {
        console.error(err);
        ui.notifications.error(err.message);
      });
    });
  }
  if (flags.resolved) html.querySelector(".sanction-card")?.classList.add("resolved");
}

async function onCardButton(message, btn) {
  const flags = message.flags[SYSTEM_ID];
  const action = btn.dataset.sanctionAction;
  const actor = flags.actorUuid ? await fromUuid(flags.actorUuid) : ChatMessage.getSpeakerActor(message.speaker);

  switch (action) {
    case "fortune": {
      if (flags.rerolled) return ui.notifications.warn(game.i18n.localize("SANCTION.Roll.AlreadyRerolled"));
      if (!actor?.isOwner) return ui.notifications.warn(game.i18n.localize("SANCTION.Roll.NotYours"));
      const spent = await spendFortune(actor);
      if (!spent) return;
      await message.setFlag(SYSTEM_ID, "rerolled", true);
      return rerollChallenge(message, game.i18n.format("SANCTION.Roll.RerolledWith", { name: getGenre().fortune.name, source: spent }));
    }

    case "recastFalter": {
      if (!actor?.isOwner) return ui.notifications.warn(game.i18n.localize("SANCTION.Roll.NotYours"));
      if (flags.recast) return;
      const key = btn.dataset.element;
      const el = getGenre().elements.find(e => e.key === key);
      const current = Number(actor.system.elements?.[key]?.value ?? el?.start ?? 0);
      const max = el?.max || Infinity;
      if (current >= max) return ui.notifications.warn(game.i18n.format("SANCTION.Element.AtMax", { name: el?.label }));
      await actor.update({ [`system.elements.${key}.value`]: current + 1 });
      await message.setFlag(SYSTEM_ID, "recast", true);
      return postCard({
        title: flags.label,
        outcome: "success",
        outcomeLabel: game.i18n.localize("SANCTION.Roll.Success"),
        note: game.i18n.format("SANCTION.Roll.RecastNote", { name: el?.label ?? key, value: current + 1 })
      }, { actor, flags: { type: "recast" } });
    }

    case "applyConsequence": {
      let targets = btn.dataset.self ? [actor] : targetActors(actor);
      targets = targets.filter(a => a?.isOwner);
      if (!targets.length) return ui.notifications.warn(game.i18n.localize("SANCTION.Roll.NoTarget"));
      let name = btn.dataset.name;
      let count = 1;
      if (!name) {
        const choice = await promptConsequence();
        if (!choice) return;
        ({ name, count } = choice);
      }
      for (const t of targets) await t.addConsequence?.(name, count);
      return;
    }

    case "damageTarget": {
      const target = await fromUuid(flags.targetUuid);
      if (target) await target.applyHarm({ hits: 1 });
      return;
    }

    case "hitResolution": {
      const npc = await fromUuid(flags.targetUuid);
      if (npc) return rollHitResolution(npc, { defenderUuid: flags.actorUuid });
      return;
    }

    case "applyHarm": {
      const hits = Number(btn.dataset.hits || 0);
      const consequences = (btn.dataset.consequences || "").split("|").filter(Boolean);
      const defender = flags.defenderUuid ? await fromUuid(flags.defenderUuid) : null;
      const targets = defender ? [defender] : targetActors(null);
      if (!targets.length) return ui.notifications.warn(game.i18n.localize("SANCTION.Roll.NoTarget"));
      for (const t of targets) await t.applyHarm({ hits, consequences });
      return;
    }

    case "rollResistance": {
      const defender = flags.defenderUuid ? await fromUuid(flags.defenderUuid) : null;
      if (!defender) return;
      return rollResistance(defender, defender.resistanceStep(), 0, defender.name);
    }

    case "ctfAccept":
    case "ctfDecline": {
      if (!actor?.isOwner && !game.user.isGM) return;
      const accepted = action === "ctfAccept";
      await message.setFlag(SYSTEM_ID, "resolved", true);
      return postCard({
        title: flags.label,
        outcome: accepted ? "calltofail" : "info",
        outcomeLabel: game.i18n.localize(accepted ? "SANCTION.Roll.AcceptedPain" : "SANCTION.Roll.DroppedOut"),
        consequence: accepted ? flags.consequence : ""
      }, { actor, flags: { type: "ctfResult" } });
    }
  }
}

/** Selected tokens' actors, else the user's targets, else the fallback. */
export function targetActors(fallback) {
  const controlled = canvas?.tokens?.controlled?.map(t => t.actor).filter(a => a) ?? [];
  if (controlled.length) return controlled;
  const targeted = [...(game.user.targets ?? [])].map(t => t.actor).filter(a => a);
  if (targeted.length) return targeted;
  return fallback ? [fallback] : [];
}

/** Ask for a Consequence name and count, offering the genre's suggestions. */
export async function promptConsequence() {
  const options = getGenre().harm.consequences.map(c => `<option value="${c.name}">`).join("");
  const content = `
    <div class="form-group"><label>${game.i18n.localize("SANCTION.Consequence.Name")}</label>
      <input type="text" name="name" list="sanction-consequence-list" autofocus>
      <datalist id="sanction-consequence-list">${options}</datalist></div>
    <div class="form-group"><label>${game.i18n.localize("SANCTION.Consequence.Count")}</label>
      <input type="number" name="count" value="1" min="1" step="1"></div>`;
  return DialogV2.prompt({
    window: { title: game.i18n.localize("SANCTION.Roll.ApplyConsequence") },
    classes: ["sanction"],
    content,
    ok: {
      label: game.i18n.localize("SANCTION.Apply"),
      callback: (event, button) => {
        const name = button.form.elements.name.value.trim();
        const count = Number(button.form.elements.count.value) || 1;
        return name ? { name, count } : null;
      }
    },
    rejectClose: false
  });
}
