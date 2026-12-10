import { SPU, SYSTEM_ID } from "../config.mjs";
import { CharacterSheet } from "../sheets/actor-sheet.mjs";
import { Momentum } from "../momentum.mjs";
import { sorceryPool } from "./twb.mjs";

/**
 * The games read from draft manuscripts: Trinity Continuum: Steam Wars, Jadestorm and Monster Kingdoms. Each keeps
 * the shared Traits, Paths, Contacts and Biography pages and adds a page of its own. Page numbers are those of the
 * draft each was read from, and may move before the book is printed.
 */

export const tpl = path => `systems/${SYSTEM_ID}/templates/${path}.hbs`;
export const dots = (value, max) => Array.from({ length: max }, (_, i) => ({ n: i + 1, filled: i < value }));
const esc = value => Handlebars.escapeExpression(String(value ?? ""));

/** Shared behaviour of the three sheets. */
export class LineSheet extends CharacterSheet {
  /** The game's key in SPU.games, and the id of its own tab. */
  static LINE = "";
  static TAB = "";
  static ICON = "ra ra-crown";

  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["line"],
    position: { width: 800, height: 820 },
    actions: {
      lineGenerate: LineSheet.#onGenerate,
      lineSpellCreate: LineSheet.#onSpellCreate,
      lineShow: LineSheet.#onShow
    }
  };

  /** @override */
  static ARRAYS = ["contacts", "bonds", "generators"];

  /** The parts and tabs of a sheet whose own page is `tab`, drawn from `template`. */
  static layout(tab, template, icon) {
    return {
      PARTS: {
        header: { template: tpl("lines/header") },
        tabs: { template: "templates/generic/tab-navigation.hbs" },
        stats: { template: tpl("actor/stats"), scrollable: [""] },
        [tab]: { template: tpl(template), scrollable: [""] },
        features: { template: tpl("actor/features"), scrollable: [""] },
        social: { template: tpl("actor/social"), scrollable: [""] },
        biography: { template: tpl("actor/biography"), scrollable: [""] }
      },
      TABS: {
        primary: {
          tabs: [
            { id: "stats", icon: "ra ra-muscle-up" },
            { id: tab, icon },
            { id: "features", icon: "ra ra-trail" },
            { id: "social", icon: "ra ra-double-team" },
            { id: "biography", icon: "ra ra-quill-ink" }
          ],
          initial: "stats",
          labelPrefix: "SPU.Tab"
        }
      }
    };
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const system = this.document.system;
    const loc = k => game.i18n.localize(k);
    const key = this.constructor.LINE;

    // The three Paths are found by the kind written on each Path item.
    const paths = context.items.path ?? [];
    context.line = {
      key,
      title: loc(SPU.games[key].label),
      logo: SPU.games[key].logo,
      draft: loc("SPU.Line.draft"),
      momentum: { value: Momentum.value, max: Momentum.max },
      paths: SPU.linePaths[key].map(([id, re]) => ({
        label: loc(`SPU.Line.${key}.${id}`),
        value: paths.filter(p => re.test(p.system.category)).map(p => `${p.name}${p.system.major ? " ★" : ""}`).join(", ")
      }))
    };
    context.generators = system.generators.map((g, index) => ({ ...g, index }));
    // Magic kept as spell items of this game, with what each needs to be rolled.
    context.magic = (context.items.spell ?? []).filter(i => i.system.game === key).map(item => ({
      item,
      kind: (item.system.pillar ?? "").trim().toLowerCase(),
      rolls: Boolean(sorceryPool(item.system.pool).skill)
    })).sort((a, b) => a.item.name.localeCompare(b.item.name));
    return context;
  }

  static item(sheet, target) {
    return sheet.document.items.get(target.closest("[data-item-id]")?.dataset.itemId);
  }

  static async card(actor, title, body) {
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="spu-roll spu-item-card"><h4>${esc(title)}</h4>${body}</div>` });
  }

  /** What a spell item says about itself, for a chat card. */
  static rows(item) {
    const loc = k => game.i18n.localize(k);
    const s = item.system;
    return [
      [loc("SPU.Item.spell.pillar"), [s.pillar, s.block].filter(Boolean).join(" · ")],
      [loc("SPU.Item.prerequisites"), s.prerequisites],
      [loc("SPU.Item.spell.pool"), s.pool],
      [loc("SPU.Item.spell.difficulty"), s.difficulty],
      [loc("SPU.Item.spell.duration"), s.duration],
      [loc("SPU.Item.spell.tricks"), s.tricks]
    ].filter(([, v]) => v).map(([label, value]) => `<p><strong>${esc(label)}:</strong> ${esc(value)}</p>`).join("") + (s.description ?? "");
  }

  /** A Momentum Generator pays out: 1 Momentum for the party's pool. */
  static async #onGenerate(event, target) {
    const text = this.document.system.generators[Number(target.dataset.index)]?.text ?? "";
    if ( !(await Momentum.change(1)) ) return;
    await LineSheet.card(this.document, game.i18n.localize("SPU.Line.generator"), `<p>${esc(text)}</p><p class="spu-momentum-note">${game.i18n.localize("SPU.Momentum.addedNote")}</p>`);
  }

  static async #onSpellCreate(event, target) {
    const pillar = target.dataset.pillar ?? "";
    const name = game.i18n.format("SPU.Item.new", { type: pillar || game.i18n.localize("TYPES.Item.spell") });
    const [item] = await this.document.createEmbeddedDocuments("Item", [{ name, type: "spell", system: { game: this.constructor.LINE, pillar } }]);
    item?.sheet.render(true);
  }

  static async #onShow(event, target) {
    const item = LineSheet.item(this, target);
    if ( item ) await LineSheet.card(this.document, item.name, LineSheet.rows(item));
  }
}
