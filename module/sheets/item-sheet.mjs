import { TEMPLATES, SANCTION } from "../config.mjs";
import { getGenre, activeGenreItem, setActiveGenre } from "../helpers/genre.mjs";
import { stepLabel } from "../helpers/steps.mjs";
import { GenreBuilder } from "../apps/genre-builder.mjs";

const { ItemSheetV2 } = foundry.applications.sheets;
const { HandlebarsApplicationMixin } = foundry.applications.api;
const TextEditor = foundry.applications.ux.TextEditor.implementation;

export class SanctionItemSheet extends HandlebarsApplicationMixin(ItemSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["sanction", "sheet", "item"],
    position: { width: 520, height: "auto" },
    window: { resizable: true },
    form: { submitOnChange: true },
    actions: {
      openBuilder: SanctionItemSheet.#onOpenBuilder,
      activate: SanctionItemSheet.#onActivate,
      use: SanctionItemSheet.#onUse
    }
  };

  static PARTS = {
    header: { template: `${TEMPLATES}/item/header.hbs` },
    body: { template: `${TEMPLATES}/item/body.hbs` }
  };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const item = this.item;
    const genre = getGenre();
    Object.assign(context, {
      item,
      system: item.system,
      editable: this.isEditable,
      isGM: game.user.isGM,
      genre,
      type: item.type,
      [`is_${item.type}`]: true,
      typeLabel: game.i18n.localize(`TYPES.Item.${item.type}`),
      stepOptions: SANCTION.steps.map(s => ({ value: s.value, label: s.value < 0 ? "—" : s.label })),
      resourceOptions: [{ key: "", label: "—" }, ...genre.resources.map(r => ({ key: r.key, label: r.label }))],
      elementOptions: [{ key: "", label: "—" }, ...genre.elements.filter(e => e.type === "powerList").map(e => ({ key: e.key, label: e.label }))],
      descriptionHTML: await TextEditor.enrichHTML(item.system.description ?? "", { relativeTo: item, secrets: item.isOwner })
    });
    if (item.type === "genre") {
      const g = item.system;
      context.isActive = activeGenreItem()?.uuid === item.uuid;
      context.pitchHTML = await TextEditor.enrichHTML(g.identity.pitch ?? "", { relativeTo: item });
      context.summary = {
        resources: g.resources.map(r => r.label).join(", "),
        method: game.i18n.localize(SANCTION.creationMethods[g.creation.method]),
        hits: g.harm.hits,
        tables: g.lifepath.tables.map(t => `${t.label} (${t.entries.length})`).join(", "),
        abilities: g.allAbilities.length,
        elements: g.elements.map(e => `${e.label} (${game.i18n.localize(`SANCTION.Element.Type.${e.type}`)})`).join(", "),
        fortune: g.fortune.enabled ? `${g.fortune.name} (${game.i18n.localize(`SANCTION.Fortune.Mode.${g.fortune.mode}`)})` : game.i18n.localize("SANCTION.None"),
        advancement: `${g.advancement.name} (${g.advancement.abbr})`
      };
    }
    if (item.type === "consequence") {
      context.hitsCaused = item.system.hitsCaused;
    }
    if (item.type === "gear") {
      context.supplyLabel = stepLabel(item.system.supply);
    }
    return context;
  }

  static #onOpenBuilder() {
    return new GenreBuilder(this.item).render(true);
  }

  static async #onActivate() {
    if (!game.user.isGM) return;
    await setActiveGenre(this.item.uuid);
    ui.notifications.info(game.i18n.format("SANCTION.Genre.Activated", { name: this.item.name }));
    this.render();
  }

  static #onUse() {
    return this.item.use();
  }
}
