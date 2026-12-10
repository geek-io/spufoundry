import { SPU, SYSTEM_ID } from "../config.mjs";
import { CharacterSheet } from "../sheets/actor-sheet.mjs";
import { Momentum } from "../momentum.mjs";

/**
 * The World Below: Dawn, Dialectic and Calling, Momentum Generators, Theses and Syntheses, and Sorcery
 * channelled through the Kaos of the place. Page numbers refer to The World Below core rulebook.
 */

const tpl = path => `systems/${SYSTEM_ID}/templates/${path}.hbs`;
const dots = (value, max) => Array.from({ length: max }, (_, i) => ({ n: i + 1, filled: i < value }));
const esc = value => Handlebars.escapeExpression(String(value ?? ""));
const flat = text => String(text ?? "").toLowerCase().replace(/[^a-z]/g, "");

/** Find the Skill and Attribute named in "Close Combat + Might" or "Culture ••, Composure ••". */
export function sorceryPool(text) {
  const loc = k => flat(game.i18n.localize(k));
  const found = flat(text);
  const at = name => { const i = found.indexOf(name); return i < 0 ? Infinity : i; };
  const first = (keys, prefix) => keys.map(k => ({ k, i: at(loc(`${prefix}.${k}`)) })).filter(x => x.i < Infinity).sort((a, b) => a.i - b.i)[0]?.k ?? "";
  return { skill: first(SPU.skills, "SPU.Skill"), attribute: first(Object.keys(SPU.attributes), "SPU.Attribute") };
}

/** The World Below character sheet, laid out after the sheet in the book. */
export class TWBCharacterSheet extends CharacterSheet {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["twb"],
    position: { width: 800, height: 820 },
    actions: {
      twbGenerate: TWBCharacterSheet.#onGenerate,
      twbContactAdd: TWBCharacterSheet.#onContactAdd,
      twbSorceryCreate: TWBCharacterSheet.#onSorceryCreate,
      twbCast: TWBCharacterSheet.#onCast,
      twbShow: TWBCharacterSheet.#onShow
    }
  };

  /** @override */
  static ARRAYS = ["contacts", "bonds", "generators"];

  /** @override */
  static PARTS = {
    header: { template: tpl("twb/header") },
    tabs: { template: "templates/generic/tab-navigation.hbs" },
    sheet: { template: tpl("twb/sheet"), scrollable: [""] },
    sorcery: { template: tpl("twb/sorcery"), scrollable: [""] },
    features: { template: tpl("actor/features"), scrollable: [""] },
    social: { template: tpl("twb/social"), scrollable: [""] },
    biography: { template: tpl("actor/biography"), scrollable: [""] }
  };

  /** @override */
  static TABS = {
    primary: {
      tabs: [
        { id: "sheet", icon: "ra ra-muscle-up" },
        { id: "sorcery", icon: "ra ra-fire-symbol" },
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
    const loc = k => game.i18n.localize(k);

    // The parts of a character's Dawn, and their Dialectic and Calling, are found by the kind written on each Path item.
    const paths = context.items.path ?? [];
    const named = kind => paths.filter(p => new RegExp(kind, "i").test(p.system.category)).map(p => p.name).join(", ");
    context.twb = {
      logo: SPU.games.twb.logo,
      kaos: game.settings.get(SYSTEM_ID, "kaosLevel"),
      momentum: { value: Momentum.value, max: Momentum.max },
      paths: [
        ["ancestry", named("ancestry")], ["community", named("community|settlement")], ["dogma", named("dogma")],
        ["guild", named("guild")], ["dialectic", named("dialectic")], ["calling", named("calling")]
      ].map(([key, value]) => ({ label: loc(`SPU.TWB.${key}`), value }))
    };
    context.generators = system.generators.map((g, index) => ({ ...g, index }));

    const talents = (context.items.edge ?? []).map(item => ({ item, dots: dots(item.system.rating, item.system.rating) }));
    context.theses = talents.filter(t => t.item.system.kind !== "synthesis");
    context.syntheses = talents.filter(t => t.item.system.kind === "synthesis");

    context.sorceries = (context.items.spell ?? []).filter(i => i.system.game === "twb").map(item => ({
      item,
      dots: dots(item.system.rating, item.system.rating),
      style: loc(`SPU.SorceryStyle.${item.system.style}`),
      rolls: Boolean(sorceryPool(item.system.pool || item.system.prerequisites).skill)
    })).sort((a, b) => a.item.system.pillar.localeCompare(b.item.system.pillar) || a.item.name.localeCompare(b.item.name));

    // Contacts are kept apart by the Path they come from.
    const rows = system.contacts.map((c, index) => ({ ...c, index }));
    const groups = ["dawn", "dialectic", "calling"].map(key => ({ key, label: loc(`SPU.TWB.contacts.${key}`), path: loc(`SPU.TWB.${key}`), rows: rows.filter(c => flat(c.path).includes(key)) }));
    const placed = new Set(groups.flatMap(g => g.rows.map(c => c.index)));
    const other = rows.filter(c => !placed.has(c.index));
    if ( other.length ) groups.push({ key: "other", label: loc("SPU.TWB.contacts.other"), path: "", rows: other });
    context.contactGroups = groups;
    return context;
  }

  /* -------------------------------------------- */

  static #item(sheet, target) {
    return sheet.document.items.get(target.closest("[data-item-id]")?.dataset.itemId);
  }

  static async #card(actor, title, body) {
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="spu-roll twb-card"><h4>${esc(title)}</h4>${body}</div>` });
  }

  /** A Momentum Generator pays out: 1 Momentum for the party's pool (p.84). */
  static async #onGenerate(event, target) {
    const text = this.document.system.generators[Number(target.dataset.index)]?.text ?? "";
    if ( !(await Momentum.change(1)) ) return;
    await TWBCharacterSheet.#card(this.document, game.i18n.localize("SPU.TWB.generator"), `<p>${esc(text)}</p><p class="spu-momentum-note">${game.i18n.localize("SPU.Momentum.addedNote")}</p>`);
  }

  static async #onContactAdd(event, target) {
    const rows = this.document.system.toObject().contacts;
    rows.push({ path: target.dataset.path ?? "" });
    await this.document.update({ "system.contacts": rows });
  }

  static async #onSorceryCreate() {
    const name = game.i18n.format("SPU.Item.new", { type: game.i18n.localize("SPU.TWB.sorcery") });
    const [item] = await this.document.createEmbeddedDocuments("Item", [{ name, type: "spell", system: { game: "twb" } }]);
    item?.sheet.render(true);
  }

  static #rows(item) {
    const loc = k => game.i18n.localize(k);
    const s = item.system;
    return [
      [loc("SPU.Item.spell.pillar"), [s.pillar, loc(`SPU.SorceryStyle.${s.style}`), "•".repeat(s.rating)].filter(Boolean).join(" · ")],
      [loc("SPU.Item.spell.pool"), s.pool],
      [loc("SPU.Item.spell.tricks"), s.tricks]
    ].filter(([, v]) => v).map(([label, value]) => `<p><strong>${esc(label)}:</strong> ${esc(value)}</p>`).join("");
  }

  /** Show a Sorcery in chat without rolling: most supplemental Sorceries ride on another action's roll. */
  static async #onShow(event, target) {
    const item = TWBCharacterSheet.#item(this, target);
    if ( item ) await TWBCharacterSheet.#card(this.document, item.name, `${TWBCharacterSheet.#rows(item)}${item.system.description ?? ""}`);
  }

  /** Channel a Sorcery: its Skill + Attribute at Difficulty 1, with the Kaos of the place weighing in (p.202). */
  static async #onCast(event, target) {
    const item = TWBCharacterSheet.#item(this, target);
    if ( !item ) return;
    const { skill, attribute } = sorceryPool(item.system.pool || item.system.prerequisites);
    if ( !skill && !attribute ) return ui.notifications.warn("SPU.TWB.noPool", { localize: true });
    const result = await this.document.rollAction({ skill, attribute, difficulty: 1, label: item.name, item, sorcery: { wisdom: item.system.pillar } });
    if ( result ) await TWBCharacterSheet.#card(this.document, item.name, `${TWBCharacterSheet.#rows(item)}${item.system.description ?? ""}`);
  }
}
