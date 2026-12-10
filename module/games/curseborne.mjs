import { SPU, SYSTEM_ID } from "../config.mjs";
import { CharacterSheet } from "../sheets/actor-sheet.mjs";

/**
 * Curseborne: Entanglement, held curse dice, Damnation, Torments, Motifs and spells paid for in curse dice.
 * Page numbers refer to the Curseborne core rulebook.
 */

const tpl = path => `systems/${SYSTEM_ID}/templates/${path}.hbs`;
const dots = (value, max) => Array.from({ length: max }, (_, i) => ({ n: i + 1, filled: i < value }));
const esc = value => Handlebars.escapeExpression(String(value ?? ""));

/** Read "Hold 3 curse dice" or "Bleed 1 curse die" into {mode, dice}. */
export function curseCost(text) {
  const match = String(text ?? "").match(/\b(hold|bleed)\s+(\d+)/i);
  return match ? { mode: match[1].toLowerCase(), dice: Number(match[2]) } : { mode: "", dice: 0 };
}

/** The Curseborne character sheet, laid out after the sheet in the book. */
export class CurseborneCharacterSheet extends CharacterSheet {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["curseborne"],
    position: { width: 800, height: 820 },
    actions: {
      curseStory: CurseborneCharacterSheet.#onCurseStory,
      curseSpellCreate: CurseborneCharacterSheet.#onSpellCreate,
      curseCast: CurseborneCharacterSheet.#onCast,
      curseEnd: CurseborneCharacterSheet.#onEnd
    }
  };

  /** @override */
  static PARTS = {
    header: { template: tpl("curseborne/header") },
    tabs: { template: "templates/generic/tab-navigation.hbs" },
    sheet: { template: tpl("curseborne/sheet"), scrollable: [""] },
    magic: { template: tpl("curseborne/magic"), scrollable: [""] },
    features: { template: tpl("actor/features"), scrollable: [""] },
    social: { template: tpl("actor/social"), scrollable: [""] },
    biography: { template: tpl("actor/biography"), scrollable: [""] }
  };

  /** @override */
  static TABS = {
    primary: {
      tabs: [
        { id: "sheet", icon: "ra ra-muscle-up" },
        { id: "magic", icon: "ra ra-burning-eye" },
        { id: "features", icon: "ra ra-trail" },
        { id: "social", icon: "ra ra-double-team" },
        { id: "biography", icon: "ra ra-quill-ink" }
      ],
      initial: "sheet",
      labelPrefix: "SPU.Tab"
    }
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const system = this.document.system;

    // The three Paths of an Accursed are found by the kind written on each Path item.
    const paths = context.items.path ?? [];
    const named = kind => paths.filter(p => new RegExp(kind, "i").test(p.system.category)).map(p => p.name).join(", ");
    const dice = system.curse.dice;
    context.cb = {
      logo: SPU.games.curseborne.logo,
      lineage: named("lineage"),
      family: named("family"),
      role: named("role"),
      entanglementDots: dots(system.curse.entanglement, 10),
      diceBoxes: dots(dice, system.curse.max),
      damned: dice === 0
    };
    // The Secret Spells a character's Lineage and Family teach (p.51).
    const secret = new Set(paths.map(p => String(p.system.secretSpell ?? "").replace(/,?\s*p\.?\s*\d+.*$/i, "").trim().toLowerCase()).filter(Boolean));
    context.spells = (context.items.spell ?? []).filter(i => i.system.game === "curseborne").map(item => {
      const cost = curseCost(item.system.cost);
      return {
        item, cost,
        secret: secret.has(item.name.trim().toLowerCase()),
        hold: cost.mode === "hold",
        short: dice < cost.dice,
        advances: item.system.advances
      };
    }).sort((a, b) => a.item.name.localeCompare(b.item.name));
    context.enriched.damnation = await this._enrich(system.damnation);
    context.enriched.inheritance = await this._enrich(system.inheritance);
    for ( const s of context.spells ) s.advances = await this._enrich(s.advances);
    return context;
  }

  /* -------------------------------------------- */

  static #item(sheet, target) {
    return sheet.document.items.get(target.closest("[data-item-id]")?.dataset.itemId);
  }

  /** At the start of a story every Accursed holds 1 curse die (p.244). */
  static async #onCurseStory() {
    await this.document.update({ "system.curse.dice": 1 });
  }

  static async #onSpellCreate() {
    const name = game.i18n.format("SPU.Item.new", { type: game.i18n.localize("TYPES.Item.spell") });
    const [item] = await this.document.createEmbeddedDocuments("Item", [{ name, type: "spell", system: { game: "curseborne" } }]);
    item?.sheet.render(true);
  }

  /** Cast a spell: its curse dice are bled, or must stay held for as long as it lasts (p.248). */
  static async #onCast(event, target) {
    const item = CurseborneCharacterSheet.#item(this, target);
    if ( !item ) return;
    const loc = k => game.i18n.localize(k);
    const { mode, dice } = curseCost(item.system.cost);
    const held = this.document.system.curse.dice;
    if ( held < dice ) return ui.notifications.warn(game.i18n.format("SPU.Curse.notEnough", { need: dice, have: held }));
    let paid = "";
    if ( mode === "bleed" ) {
      await this.document.update({ "system.curse.dice": held - dice });
      paid = game.i18n.format("SPU.Curse.bled", { n: dice, left: held - dice });
    }
    else if ( mode === "hold" ) {
      await item.update({ "system.active": true });
      paid = game.i18n.format("SPU.Curse.holding", { n: dice });
    }
    const rows = [
      [loc("SPU.Item.spell.cost"), [item.system.cost, paid].filter(Boolean).join(" — ")],
      [loc("SPU.Item.spell.attunements"), item.system.attunements]
    ].filter(([, v]) => v).map(([label, value]) => `<p><strong>${esc(label)}:</strong> ${esc(value)}</p>`).join("");
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this.document }),
      content: `<div class="spu-roll cb-card"><h4>${esc(item.name)}</h4>${rows}${item.system.description ?? ""}<p class="spu-momentum-note">${loc("SPU.Curse.alteredReminder")}</p></div>`
    });
  }

  /** Stop holding a spell. */
  static async #onEnd(event, target) {
    await CurseborneCharacterSheet.#item(this, target)?.update({ "system.active": false });
  }
}
