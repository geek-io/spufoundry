import { SPU } from "../config.mjs";
import { LineSheet, dots } from "./lines.mjs";
import { sorceryPool } from "./twb.mjs";

/**
 * Jadestorm. A Jadebearer has a Hook (bloodline, origin and philosophy), a Discipline and a Nether, and a Jade pool
 * that is rolled with a Skill to work Sorceries and Chains. Any 1 on the Jade dice costs Jade: a Sorcery's tier
 * (Gateway 1, Storm 2, Crown 3), or 1 for a Chain and for each gamble that follows it. Page numbers are the draft's.
 */

const tierOf = item => Object.keys(SPU.jadeTiers).find(t => new RegExp(t, "i").test(item.system.pillar ?? "")) ?? "";
const firstNumber = (textValue, fallback) => { const m = String(textValue ?? "").match(/\d+/); return m ? Number(m[0]) : fallback; };

export class JadestormCharacterSheet extends LineSheet {
  static LINE = "jadestorm";
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["jadestorm"],
    actions: { jadeCast: JadestormCharacterSheet.#onCast, jadeGamble: JadestormCharacterSheet.#onGamble, jadeStory: JadestormCharacterSheet.#onStory }
  };
  static { Object.assign(this, LineSheet.layout("jade", "lines/jade", "ra ra-gem")); }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const system = this.document.system;
    const loc = k => game.i18n.localize(k);
    context.jadeDots = dots(system.jade.value, 5).map(d => ({ ...d, locked: d.n > system.jade.max }));
    context.jadeMaxDots = dots(system.jade.max, 5);
    context.chains = context.magic.filter(m => m.kind === "chain");
    context.sorceries = context.magic.filter(m => m.kind !== "chain").map(m => {
      const tier = tierOf(m.item);
      return { ...m, tier, cost: SPU.jadeTiers[tier] ?? 1, tierLabel: tier ? loc(`SPU.Jade.tier.${tier}`) : m.item.system.pillar };
    }).sort((a, b) => (a.cost - b.cost) || a.item.name.localeCompare(b.item.name));
    const n = Math.min(5, system.jade.gambles + 1);
    context.gamble = { n, double: SPU.jadeGambleDouble[n - 1], left: Math.max(0, system.jade.value - system.jade.gambles) };
    return context;
  }

  /**
   * Work a Sorcery or activate a Chain: its Skill + Jade (draft pp.202, 222). A Sorcery carries the Complication of
   * its tier, and what is left of it after spending hits calls for the Dissonance table.
   */
  static async #onCast(event, target) {
    const item = LineSheet.item(this, target);
    if ( !item ) return;
    const loc = k => game.i18n.localize(k);
    const chain = /chain/i.test(item.system.pillar ?? "");
    const tier = tierOf(item);
    const cost = chain ? 1 : (SPU.jadeTiers[tier] ?? 1);
    const { skill } = sorceryPool(item.system.pool);
    if ( chain ) await this.document.update({ "system.jade.gambles": 0 });
    const result = await this.document.rollAction({
      skill, attribute: "", label: item.name, item,
      difficulty: Math.min(5, firstNumber(item.system.difficulty, 1)),
      complications: chain ? [] : [{ name: loc("SPU.Jade.dissonance"), rating: cost }],
      jade: { cost, kind: chain ? "chain" : "sorcery" }
    });
    if ( result ) await LineSheet.card(this.document, item.name, LineSheet.rows(item));
  }

  /** Gamble Jade after a Chain: the Jade pool alone, doubling on 9s, then on 8s from the fourth gamble (draft p.223). */
  static async #onGamble() {
    const system = this.document.system;
    if ( system.jade.value < 1 ) return ui.notifications.warn("SPU.Jade.empty", { localize: true });
    if ( system.jade.gambles >= system.jade.value ) return ui.notifications.warn("SPU.Jade.noMoreGambles", { localize: true });
    const n = Math.min(5, system.jade.gambles + 1);
    await this.document.update({ "system.jade.gambles": n });
    await this.document.rollAction({
      pool: 0, difficulty: 0, skipDialog: true,
      label: game.i18n.format("SPU.Jade.gambleLabel", { n }),
      double: SPU.jadeGambleDouble[n - 1],
      jade: { cost: 1, kind: "gamble", only: true }
    });
  }

  /** A new story fills the Jade pool again (draft p.194). */
  static async #onStory() {
    await this.document.update({ "system.jade.value": this.document.system.jade.max, "system.jade.gambles": 0 });
  }
}
