/**
 * Fortune: a shared Pool on the Party actor, or a personal Tally on each character.
 */
import { getGenre } from "./genre.mjs";

/** The Party actor a character belongs to, else the first Party in the world. */
export function findParty(actor = null) {
  const parties = game.actors.filter(a => a.type === "party");
  if (actor) {
    const mine = parties.find(p => p.system.members.includes(actor.uuid));
    if (mine) return mine;
  }
  return parties[0] ?? null;
}

/**
 * Spend one Fortune for an actor. Returns a short label of where it came from, or null.
 */
export async function spendFortune(actor) {
  const genre = getGenre();
  if (!genre.fortune.enabled) return null;
  if (genre.fortune.mode === "tally") {
    const value = actor.system.fortune?.value ?? 0;
    if (value <= 0) {
      ui.notifications.warn(game.i18n.format("SANCTION.Fortune.None", { name: genre.fortune.name }));
      return null;
    }
    await actor.update({ "system.fortune.value": value - 1 });
    return actor.name;
  }
  const party = findParty(actor);
  if (!party) {
    ui.notifications.warn(game.i18n.localize("SANCTION.Fortune.NoParty"));
    return null;
  }
  if (!party.isOwner) {
    ui.notifications.warn(game.i18n.localize("SANCTION.Fortune.PartyNotOwned"));
    return null;
  }
  const value = party.system.fortune.value;
  if (value <= 0) {
    ui.notifications.warn(game.i18n.format("SANCTION.Fortune.None", { name: genre.fortune.name }));
    return null;
  }
  await party.update({ "system.fortune.value": value - 1 });
  return party.name;
}

/** Pool size: one per person at the table, including the GM. */
export function defaultPoolSize() {
  return game.users.filter(u => u.active).length || game.users.size;
}
