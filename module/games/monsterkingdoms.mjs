import { LineSheet, dots } from "./lines.mjs";
import { sorceryPool } from "./twb.mjs";

/**
 * Monster Kingdoms. A monster has a Kingdom (realm, heritage, house and doctrine), a Mantle and a Dusk, a sceptre
 * or two, a crown and infamy, which only crowns raise. Page numbers are the draft's.
 */

export class MonsterKingdomsCharacterSheet extends LineSheet {
  static LINE = "mk";
  /** @override */
  static DEFAULT_OPTIONS = { classes: ["mk"], actions: { mkWield: MonsterKingdomsCharacterSheet.#onWield } };
  static { Object.assign(this, LineSheet.layout("crowns", "lines/crowns", "ra ra-crown")); }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const system = this.document.system;
    context.infamyDots = dots(system.infamy.value, 5);
    context.sceptres = context.magic.filter(m => m.kind !== "crown").map(m => ({ ...m, action: m.rolls ? "mkWield" : "" }));
    context.crowns = context.magic.filter(m => m.kind === "crown");
    // Infamy adds Enhancement to Integrity defenses and to intrigue against those who know the monster, up to +3,
    // and brings a Terrifying Complication at 4 and 5 (draft p.170).
    const infamy = system.infamy.value;
    context.infamy = {
      enhancement: Math.min(3, infamy),
      terrifying: infamy >= 5 ? game.i18n.localize("SPU.Complication.2") : (infamy >= 4 ? game.i18n.localize("SPU.Complication.1") : ""),
      // One crown more than the monster's infamy raises it (draft p.170).
      crowns: context.crowns.length
    };
    return context;
  }

  /** Wield a sceptre: its Skill + Attribute against the target's Defense or Integrity, or 2 where there is none (draft p.209). */
  static async #onWield(event, target) {
    const item = LineSheet.item(this, target);
    if ( !item ) return;
    const { skill, attribute } = sorceryPool(item.system.pool);
    if ( !skill && !attribute ) return ui.notifications.warn("SPU.TWB.noPool", { localize: true });
    const result = await this.document.rollAction({ skill, attribute, difficulty: 2, label: item.name, item });
    if ( result ) await LineSheet.card(this.document, item.name, LineSheet.rows(item));
  }
}
