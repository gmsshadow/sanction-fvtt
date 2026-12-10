import { getGenre } from "../helpers/genre.mjs";
import { promptConsequence } from "../chat.mjs";
import { takeAChance } from "../dice/rolls.mjs";

const { ActorSheetV2 } = foundry.applications.sheets;
const { HandlebarsApplicationMixin } = foundry.applications.api;
const TextEditor = foundry.applications.ux.TextEditor.implementation;

/**
 * Shared behaviour for every Sanction actor sheet: edit/play lock, item controls, Consequences.
 */
export class SanctionActorSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  /** Play mode hides editing controls; edit mode shows them. */
  _editMode = false;

  static DEFAULT_OPTIONS = {
    classes: ["sanction", "sheet", "actor"],
    form: { submitOnChange: true },
    window: { resizable: true },
    actions: {
      toggleEdit: SanctionActorSheet.#onToggleEdit,
      itemEdit: SanctionActorSheet.#onItemEdit,
      itemDelete: SanctionActorSheet.#onItemDelete,
      itemUse: SanctionActorSheet.#onItemUse,
      itemCreate: SanctionActorSheet.#onItemCreate,
      consequenceAdd: SanctionActorSheet.#onConsequenceAdd,
      consequenceStep: SanctionActorSheet.#onConsequenceStep,
      setHits: SanctionActorSheet.#onSetHits,
      takeAChance: SanctionActorSheet.#onTakeAChance
    }
  };

  get isEditMode() {
    return this._editMode && this.isEditable;
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const genre = getGenre();
    Object.assign(context, {
      actor: this.actor,
      system: this.actor.system,
      source: this.actor.system._source,
      genre,
      terms: genre.identity.terms,
      editable: this.isEditable,
      editMode: this.isEditMode,
      owner: this.actor.isOwner,
      isGM: game.user.isGM,
      tabs: this.constructor.TABS?.primary ? this._prepareTabs("primary") : {}
    });
    return context;
  }

  /** Sorted Consequences with pips that show when the next Hit lands. */
  _prepareConsequences() {
    return this.actor.items.filter(i => i.type === "consequence")
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(item => {
        const count = item.system.count;
        const size = Math.max(7, count + (count % 2 === 0 ? 1 : 2));
        const pips = Array.from({ length: size }, (_, i) => {
          const n = i + 1;
          return { n, filled: n <= count, hit: !item.system.noHits && n >= 3 && n % 2 === 1 };
        });
        return { item, id: item.id, name: item.name, count, pips, lethal: item.system.lethal, lingering: item.system.lingering, noHits: item.system.noHits, hits: item.system.hitsCaused };
      });
  }

  async _enrich(html) {
    return TextEditor.enrichHTML(html ?? "", { secrets: this.actor.isOwner, relativeTo: this.actor });
  }

  async _onRender(context, options) {
    await super._onRender?.(context, options);
    this.element.classList.toggle("edit-mode", this.isEditMode);
    // Clicking a hit box where the value already is clears it back by one.
    for (const input of this.element.querySelectorAll("input[data-select-on-focus]")) {
      input.addEventListener("focus", ev => ev.currentTarget.select());
    }
  }

  /** Stack dropped Consequences by name instead of duplicating them. */
  async _onDropItem(event, item) {
    if (!this.actor.isOwner) return null;
    if (item.type === "consequence" && item.parent !== this.actor) {
      return this.actor.addConsequence(item.name, item.system.count || 1);
    }
    if (item.type === "genre") {
      ui.notifications.warn(game.i18n.localize("SANCTION.Genre.NotOnActor"));
      return null;
    }
    return super._onDropItem(event, item);
  }

  /* -------------------------------------------- */
  /*  Actions                                     */
  /* -------------------------------------------- */

  static #onToggleEdit() {
    this._editMode = !this._editMode;
    this.render();
  }

  static #itemFrom(target) {
    const id = target.closest("[data-item-id]")?.dataset.itemId;
    return this.actor.items.get(id);
  }

  static #onItemEdit(event, target) {
    SanctionActorSheet.#itemFrom.call(this, target)?.sheet.render(true);
  }

  static async #onItemDelete(event, target) {
    const item = SanctionActorSheet.#itemFrom.call(this, target);
    if (!item) return;
    return item.deleteDialog?.() ?? item.delete();
  }

  static #onItemUse(event, target) {
    return SanctionActorSheet.#itemFrom.call(this, target)?.use();
  }

  static async #onItemCreate(event, target) {
    const type = target.dataset.type;
    const name = game.i18n.format("SANCTION.NewItem", { type: game.i18n.localize(`TYPES.Item.${type}`) });
    const [item] = await this.actor.createEmbeddedDocuments("Item", [{ name, type }]);
    item?.sheet.render(true);
  }

  static async #onConsequenceAdd() {
    const choice = await promptConsequence();
    if (choice) await this.actor.addConsequence(choice.name, choice.count);
  }

  static async #onConsequenceStep(event, target) {
    const item = SanctionActorSheet.#itemFrom.call(this, target);
    if (!item) return;
    const delta = Number(target.dataset.delta);
    if (delta > 0) return this.actor.addConsequence(item.name, delta);
    const next = item.system.count + delta;
    return next <= 0 ? item.delete() : item.update({ "system.count": next });
  }

  static async #onSetHits(event, target) {
    if (!this.isEditable) return;
    const value = Number(target.dataset.value);
    const current = this.actor.system.hits.value;
    return this.actor.update({ "system.hits.value": value === current ? value - 1 : value });
  }

  static #onTakeAChance() {
    return takeAChance({ actor: this.actor });
  }
}
