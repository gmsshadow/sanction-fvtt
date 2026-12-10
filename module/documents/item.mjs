import { rollSupply, rollResistance, postCard } from "../dice/rolls.mjs";

export const DEFAULT_ITEM_ICONS = {
  genre: "icons/svg/book.svg",
  ability: "icons/svg/aura.svg",
  gear: "icons/svg/item-bag.svg",
  consequence: "icons/svg/blood.svg",
  power: "icons/svg/sun.svg"
};

export class SanctionItem extends Item {
  /** @override */
  async _preCreate(data, options, user) {
    const allowed = await super._preCreate(data, options, user);
    if (allowed === false) return false;
    if (!data.img || data.img === Item.DEFAULT_ICON) {
      const img = DEFAULT_ITEM_ICONS[this.type];
      if (img) this.updateSource({ img });
    }
  }

  /** Roll whatever this item rolls: a Supply Die, Resistance, or post the item to chat. */
  async use() {
    const s = this.system;
    if (this.type === "gear" && s.hasSupply) return rollSupply(this);
    if (this.type === "gear" && s.hasResistance) return rollResistance(this.actor, s.resistance, 0, this.name);
    if (this.type === "power" && s.usesPerSession > 0) {
      if (s.usesLeft <= 0) return ui.notifications.warn(game.i18n.format("SANCTION.Power.NoUses", { name: this.name }));
      await this.update({ "system.usesLeft": s.usesLeft - 1 });
    }
    return postCard({
      title: this.name,
      outcome: "info",
      outcomeLabel: game.i18n.localize(`TYPES.Item.${this.type}`),
      lines: s.description ? [s.description] : []
    }, { actor: this.actor, flags: { type: "item" } });
  }
}
