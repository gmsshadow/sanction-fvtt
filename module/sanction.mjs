/**
 * Sanction for Foundry VTT: universal rules for challenge-driven games.
 */
import { SANCTION, SYSTEM_ID } from "./config.mjs";
import { GenreData } from "./data/genre.mjs";
import { CharacterData, NpcData, PartyData, AbilityData, GearData, ConsequenceData, PowerData } from "./data/actors.mjs";
import { SanctionActor } from "./documents/actor.mjs";
import { SanctionItem } from "./documents/item.mjs";
import { CharacterSheet } from "./sheets/character-sheet.mjs";
import { NpcSheet } from "./sheets/npc-sheet.mjs";
import { PartySheet } from "./sheets/party-sheet.mjs";
import { SanctionItemSheet } from "./sheets/item-sheet.mjs";
import { registerHandlebarsHelpers, preloadTemplates } from "./helpers/handlebars.mjs";
import { registerSettings } from "./settings.mjs";
import { getGenre, refreshGenre, applyGenreTheme, activeGenreItem, setActiveGenre, term } from "./helpers/genre.mjs";
import { onRenderChatMessage } from "./chat.mjs";
import * as rolls from "./dice/rolls.mjs";
import * as steps from "./helpers/steps.mjs";
import { RollDialog } from "./apps/roll-dialog.mjs";
import { GenreBuilder } from "./apps/genre-builder.mjs";
import { CharacterCreator } from "./apps/character-creator.mjs";
import { onReady as landingOnReady, showWelcome, createLandingScene, importGenreFromPack, findModuleGenres } from "./landing.mjs";
import { generateGenreContent } from "./helpers/genre-content.mjs";

Hooks.once("init", () => {
  console.log(`${SYSTEM_ID} | Initialising Sanction`);
  CONFIG.SANCTION = SANCTION;

  CONFIG.Actor.dataModels = { character: CharacterData, npc: NpcData, party: PartyData };
  CONFIG.Item.dataModels = { genre: GenreData, ability: AbilityData, gear: GearData, consequence: ConsequenceData, power: PowerData };
  CONFIG.Actor.documentClass = SanctionActor;
  CONFIG.Item.documentClass = SanctionItem;
  CONFIG.Dice.rolls.push(rolls.SanctionRoll);

  CONFIG.Actor.trackableAttributes = {
    character: { bar: ["hits"], value: [] },
    npc: { bar: ["hits"], value: ["potency"] },
    party: { bar: ["fortune"], value: ["moment"] }
  };

  // Players state goals after the GM, but resolve first: characters sort ahead of NPCs.
  CONFIG.Combat.initiative = { formula: "1", decimals: 0 };

  const { Actors, Items } = foundry.documents.collections;
  Actors.registerSheet(SYSTEM_ID, CharacterSheet, { types: ["character"], makeDefault: true, label: "SANCTION.Sheet.Character" });
  Actors.registerSheet(SYSTEM_ID, NpcSheet, { types: ["npc"], makeDefault: true, label: "SANCTION.Sheet.NPC" });
  Actors.registerSheet(SYSTEM_ID, PartySheet, { types: ["party"], makeDefault: true, label: "SANCTION.Sheet.Party" });
  Items.registerSheet(SYSTEM_ID, SanctionItemSheet, { makeDefault: true, label: "SANCTION.Sheet.Item" });

  registerSettings();
  registerHandlebarsHelpers();
  preloadTemplates();

  game.sanction = {
    config: SANCTION,
    steps,
    rolls,
    getGenre,
    activeGenreItem,
    setActiveGenre,
    refreshGenre,
    term,
    generateGenreContent,
    createLandingScene,
    showWelcome,
    importGenreFromPack,
    findModuleGenres,
    apps: { RollDialog, GenreBuilder, CharacterCreator },
    /** Macro helpers. */
    takeAChance: (actor = null) => rolls.takeAChance({ actor }),
    rollDisposition: (actor = null) => rolls.rollDisposition(actor),
    rollHazard: (kind, actor = null) => rolls.rollHazard(kind, actor),
    openGenreBuilder: async () => {
      let item = activeGenreItem();
      if (!item) {
        item = await Item.create({ name: game.i18n.localize("SANCTION.Genre.NewName"), type: "genre" });
        await setActiveGenre(item.uuid);
      }
      return new GenreBuilder(item).render(true);
    },
    rollChallenge: (actor, resourceKey) => new RollDialog(actor, { resourceKey }).render(true)
  };
});

Hooks.once("setup", () => {
  // Combat: characters act before NPCs when resolving a Moment.
  const original = CONFIG.Combat.documentClass.prototype._sortCombatants;
  if (typeof original !== "function") return;
  CONFIG.Combat.documentClass.prototype._sortCombatants = function (a, b) {
    const pa = a.actor?.type === "character" ? 0 : 1;
    const pb = b.actor?.type === "character" ? 0 : 1;
    if (pa !== pb) return pa - pb;
    return original.call(this, a, b);
  };
});

Hooks.once("ready", async () => {
  refreshGenre({ render: false });
  applyGenreTheme();
  await landingOnReady();
});

Hooks.on("renderChatMessageHTML", onRenderChatMessage);

// Keep sheets in step with genre edits.
Hooks.on("updateItem", item => {
  if (item.type === "genre" && activeGenreItem()?.uuid === item.uuid) refreshGenre();
});

// Genre tools in the Items and Actors directories for the GM.
Hooks.on("renderItemDirectory", (app, html) => addDirectoryButton(html, "SANCTION.Builder.Open", "fa-screwdriver-wrench", () => game.sanction.openGenreBuilder()));
Hooks.on("renderActorDirectory", (app, html) => addDirectoryButton(html, "SANCTION.Party.Create", "fa-people-group", async () => {
  const party = game.actors.find(a => a.type === "party");
  if (party) return party.sheet.render(true);
  const created = await Actor.create({ name: game.i18n.localize("TYPES.Actor.party"), type: "party" });
  created?.sheet.render(true);
}));

function addDirectoryButton(html, label, icon, onClick) {
  if (!game.user.isGM) return;
  const root = html instanceof HTMLElement ? html : html[0];
  const footer = root?.querySelector(".directory-footer") ?? root?.querySelector(".header-actions");
  if (!footer || footer.querySelector(`[data-sanction-button="${label}"]`)) return;
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.sanctionButton = label;
  button.innerHTML = `<i class="fa-solid ${icon}"></i> ${game.i18n.localize(label)}`;
  button.addEventListener("click", ev => {
    ev.preventDefault();
    onClick();
  });
  footer.append(button);
}
