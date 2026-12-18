import { SPU, SYSTEM_ID, choices } from "../config.mjs";
import { CharacterSheet } from "../sheets/actor-sheet.mjs";
import { Momentum } from "../momentum.mjs";
import { enhancements, requires } from "../data/item.mjs";

/**
 * At the Gates: the Soul (Echelon and Energy), Arts with their techniques, and spells on cooldown.
 * Page numbers refer to the At the Gates core rulebook.
 */

const f = foundry.data.fields;
const text = (label, hint) => new f.StringField({ required: true, blank: true, initial: "", label, ...(hint ? { hint } : {}) });
const tpl = path => `systems/${SYSTEM_ID}/templates/${path}.hbs`;
const dots = (value, max) => Array.from({ length: max }, (_, i) => ({ n: i + 1, filled: i < value }));
const esc = value => Handlebars.escapeExpression(String(value ?? ""));

/* -------------------------------------------- */
/*  Data                                        */
/* -------------------------------------------- */

/** A technique of an Art. It can have a Readiness and a Desperation effect (p.168). */
export class TechniqueData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      source: text("SPU.Item.source", "SPU.Item.sourceHint"),
      art: text("SPU.Item.technique.art"),
      prerequisites: text("SPU.Item.prerequisites"),
      requires: requires(),
      cost: text("SPU.Item.technique.cost", "SPU.Item.technique.costHint"),
      readiness: text("SPU.Item.technique.readiness", "SPU.Item.technique.readinessHint"),
      desperation: text("SPU.Item.technique.desperation", "SPU.Item.technique.desperationHint"),
      enhancements: enhancements(),
      description: new f.HTMLField({ label: "SPU.Item.description" })
    };
  }
}

/** A spell: a Pillar and Block, a cooldown, and up to four advancements (p.187). */
export class SpellData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    const int = (label, hint) => new f.NumberField({ required: true, nullable: false, integer: true, initial: 1, min: 1, max: 5, label, hint });
    return {
      source: text("SPU.Item.source", "SPU.Item.sourceHint"),
      game: new f.StringField({ required: true, initial: "atg", choices: Object.fromEntries(SPU.spellGames.map(g => [g, SPU.games[g].label])), label: "SPU.Sheet.game" }),
      pillar: text("SPU.Item.spell.pillar"),
      block: text("SPU.Item.spell.block", "SPU.Item.spell.blockHint"),
      cooldown: new f.StringField({ required: true, initial: "elevated", choices: choices(SPU.spellCooldowns, "SPU.Cooldown"), label: "SPU.Item.spell.cooldown" }),
      echelon: int("SPU.Item.spell.echelon", "SPU.Item.spell.echelonHint"),
      level: int("SPU.Item.spell.level", "SPU.Item.spell.levelHint"),
      used: new f.BooleanField({ initial: false, label: "SPU.Item.spell.used" }),
      advancement2: text("SPU.Item.spell.advancement2"),
      advancement3: text("SPU.Item.spell.advancement3"),
      advancement4: text("SPU.Item.spell.advancement4"),
      advancement5: text("SPU.Item.spell.advancement5"),
      cost: text("SPU.Item.spell.cost", "SPU.Item.spell.costHint"),
      attunements: text("SPU.Item.spell.attunements"),
      active: new f.BooleanField({ initial: false, label: "SPU.Item.spell.active" }),
      advances: new f.HTMLField({ label: "SPU.Item.spell.advances" }),
      style: new f.StringField({ required: true, initial: "simple", choices: choices(SPU.sorceryStyles, "SPU.SorceryStyle"), label: "SPU.Item.spell.style" }),
      rating: new f.NumberField({ required: true, nullable: false, integer: true, initial: 1, min: 1, max: 5, label: "SPU.Item.rating" }),
      prerequisites: text("SPU.Item.prerequisites"),
      requires: requires(),
      pool: text("SPU.Item.spell.pool", "SPU.Item.spell.poolHint"),
      tricks: text("SPU.Item.spell.tricks"),
      // Jadestorm: what a Sorcery or Chain is rolled against, and how long it lasts.
      difficulty: text("SPU.Item.spell.difficulty"),
      duration: text("SPU.Item.spell.duration"),
      enhancements: enhancements(),
      description: new f.HTMLField({ label: "SPU.Item.description" })
    };
  }
}

/** Each game uses its own part of a spell; the item sheet leaves out the rest. */
SpellData.GAME_FIELDS = {
  atg: ["pillar", "block", "cooldown", "echelon", "level", "used", "advancement2", "advancement3", "advancement4", "advancement5"],
  curseborne: ["cost", "attunements", "active", "advances"],
  twb: ["pillar", "style", "rating", "prerequisites", "pool", "tricks"],
  jadestorm: ["pillar", "prerequisites", "pool", "difficulty", "duration"],
  mk: ["pillar", "block", "prerequisites", "pool", "tricks"]
};
/** Fields that read best below the description: a spell's advancements. */
SpellData.AFTER = ["advancement2", "advancement3", "advancement4", "advancement5"];
SpellData.hiddenFields = system => Object.entries(SpellData.GAME_FIELDS)
  .filter(([line]) => line !== system.game).flatMap(([, keys]) => keys)
  .filter(key => !SpellData.GAME_FIELDS[system.game]?.includes(key));

/* -------------------------------------------- */
/*  What a character may learn                  */
/* -------------------------------------------- */

/** "The Art of Succor", "Succor Art", "Pillar of Anima" and "Anima" all come down to the name. */
const coreName = text => String(text ?? "").toLowerCase().replace(/\b(the|art|of|pillar)\b/g, "").replace(/[^a-z]/g, "");
const names = text => String(text ?? "").split(/,|;|\bor\b|\band\b/i).map(t => t.trim()).filter(Boolean);

/**
 * The Arts a character's Paths teach and the Pillars they may draw spells from (At the Gates pp.91, 114, 116).
 * Arts come from each Path's Art field (profession, Side Job, advanced profession). Pillars are the ones written
 * on the sheet, or failing that, every Pillar the character's Paths offer.
 */
export function atgAccess(actor) {
  const paths = actor.items.filter(i => i.type === "path");
  const arts = [...new Set(paths.flatMap(p => names(p.system.art)))];
  const chosen = names(actor.system.magic?.pillar);
  const offered = [...new Set(paths.flatMap(p => names(p.system.magic)))];
  return { arts, pillars: chosen.length ? chosen : offered, chosen: chosen.length > 0 };
}

/** Why this character cannot learn this item, or "" when it can (or when there is nothing to check it against). */
export function atgRestriction(actor, item) {
  if ( !game.settings.get(SYSTEM_ID, "atgLimits") ) return "";
  const { arts, pillars } = atgAccess(actor);
  if ( (item.type === "technique") && arts.length && !arts.some(a => coreName(a) === coreName(item.system.art)) ) {
    return game.i18n.format("SPU.AtG.wrongArt", { name: item.name, art: item.system.art || "—", arts: arts.join(", ") });
  }
  if ( (item.type === "spell") && (item.system.game === "atg") && pillars.length && !pillars.some(p => coreName(p) === coreName(item.system.pillar)) ) {
    return game.i18n.format("SPU.AtG.wrongPillar", { name: item.name, pillar: item.system.pillar || "—", pillars: pillars.join(", ") });
  }
  return "";
}

/* -------------------------------------------- */
/*  Sheet                                       */
/* -------------------------------------------- */

/** The At the Gates character sheet, laid out after the sheet in the book. */
export class AtGCharacterSheet extends CharacterSheet {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["atg"],
    position: { width: 800, height: 820 },
    actions: {
      spellCast: AtGCharacterSheet.#onSpellCast,
      spellRefresh: AtGCharacterSheet.#onSpellRefresh,
      spellReset: AtGCharacterSheet.#onSpellReset,
      spellKeystone: AtGCharacterSheet.#onSpellKeystone,
      techniqueUse: AtGCharacterSheet.#onTechniqueUse
    }
  };

  /** @override */
  static PARTS = {
    header: { template: tpl("atg/header") },
    tabs: { template: "templates/generic/tab-navigation.hbs" },
    sheet: { template: tpl("atg/sheet"), scrollable: [""] },
    arts: { template: tpl("atg/arts"), scrollable: [""] },
    features: { template: tpl("actor/features"), scrollable: [""] },
    social: { template: tpl("actor/social"), scrollable: [""] },
    biography: { template: tpl("actor/biography"), scrollable: [""] }
  };

  /** @override */
  static TABS = {
    primary: {
      tabs: [
        { id: "sheet", icon: "ra ra-muscle-up" },
        { id: "arts", icon: "ra ra-crystal-wand" },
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

    // The three Paths of an At the Gates character are found by the kind written on each Path item.
    const paths = context.items.path ?? [];
    const named = kind => paths.filter(p => new RegExp(kind, "i").test(p.system.category)).map(p => p.name).join(", ");
    const advanced = named("advanced");
    context.atg = {
      heritage: named("heritage"),
      upbringing: named("upbringing"),
      profession: paths.filter(p => /profession/i.test(p.system.category) && !/advanced/i.test(p.system.category)).map(p => p.name).join(", "),
      advancedProfession: advanced,
      logo: SPU.games.atg.logo,
      momentum: { value: Momentum.value, max: Momentum.max, ready: Momentum.ready, desperate: Momentum.desperate },
      keystoneFree: Boolean(system.magic.keystone) && !system.soul.keystoneUsed,
      echelonDots: dots(system.soul.echelon, 5),
      energyHalf: Math.floor(system.soul.max / 2)
    };

    const access = atgAccess(this.document);
    context.atg.arts = access.arts.join(", ");
    context.atg.pillars = access.pillars.join(", ");
    context.techniques = (context.items.technique ?? []).map(item => ({ item, art: item.system.art }));
    const order = SPU.spellCooldowns;
    context.spells = (context.items.spell ?? []).filter(i => i.system.game === "atg").map(item => ({
      item,
      cooldown: loc(`SPU.Cooldown.${item.system.cooldown}`),
      keystone: Boolean(system.magic.keystone) && (item.system.block.trim().toLowerCase() === system.magic.keystone.trim().toLowerCase()),
      locked: item.system.echelon > system.soul.echelon,
      levelDots: dots(item.system.level, 5),
      advancements: [2, 3, 4, 5].map(n => ({ n, text: item.system[`advancement${n}`], known: item.system.level >= n })).filter(a => a.text)
    })).sort((a, b) => (order.indexOf(a.item.system.cooldown) - order.indexOf(b.item.system.cooldown)) || a.item.name.localeCompare(b.item.name));
    context.enriched.advantages = await this._enrich(system.advantages);
    return context;
  }

  /* -------------------------------------------- */

  /**
   * Techniques must come from an Art the character's Paths teach, and spells from her Pillars. The Gamemaster can
   * hold Shift while dropping to add one anyway, or turn the check off in the system settings.
   * @override
   */
  async _onDropItem(event, item) {
    if ( this.document.uuid === item.parent?.uuid ) return super._onDropItem(event, item);
    const problem = atgRestriction(this.document, item);
    if ( problem && !(game.user.isGM && event.shiftKey) ) {
      ui.notifications.warn(`${problem} ${game.user.isGM ? game.i18n.localize("SPU.AtG.overrideHint") : ""}`.trim());
      return null;
    }
    const created = await super._onDropItem(event, item);
    // A profession that opens a single Pillar sets it, if the sheet names none yet.
    if ( created && (item.type === "path") && !this.document.system.magic.pillar ) {
      const offered = names(item.system.magic);
      if ( offered.length === 1 ) await this.document.update({ "system.magic.pillar": offered[0] });
    }
    return created;
  }

  static #item(sheet, target) {
    return sheet.document.items.get(target.closest("[data-item-id]")?.dataset.itemId);
  }

  /** Post an item to chat as a card. */
  static async #card(actor, item, rows = []) {
    const lines = rows.filter(([, value]) => value).map(([label, value]) => `<p><strong>${esc(label)}:</strong> ${esc(value)}</p>`).join("");
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="spu-roll atg-card"><h4>${esc(item.name)}</h4>${lines}${item.system.description ?? ""}</div>`
    });
  }

  /** Cast a spell: it goes on cooldown until its period ends or 1 Energy refreshes it (p.187). */
  static async #onSpellCast(event, target) {
    const item = AtGCharacterSheet.#item(this, target);
    if ( !item ) return;
    if ( item.system.used ) return ui.notifications.warn(game.i18n.format("SPU.AtG.onCooldown", { name: item.name }));
    const loc = k => game.i18n.localize(k);
    const known = [2, 3, 4, 5].filter(n => (item.system.level >= n) && item.system[`advancement${n}`]);
    await AtGCharacterSheet.#card(this.document, item, [
      [loc("SPU.Item.spell.cooldown"), loc(`SPU.Cooldown.${item.system.cooldown}`)],
      [loc("SPU.Item.spell.block"), [item.system.pillar, item.system.block].filter(Boolean).join(" · ")],
      ...known.map(n => ["•".repeat(n), item.system[`advancement${n}`]])
    ]);
    await item.update({ "system.used": true });
  }

  /** Spend 1 Energy to make a spell castable again. */
  static async #onSpellRefresh(event, target) {
    const item = AtGCharacterSheet.#item(this, target);
    if ( !item?.system.used ) return;
    const soul = this.document.system.soul;
    if ( soul.energy < 1 ) return ui.notifications.warn("SPU.AtG.noEnergy", { localize: true });
    const energy = soul.energy - 1;
    await this.document.update({ "system.soul.energy": energy });
    await item.update({ "system.used": false });
    // Running low wakes the Soul: Refreshed at half Energy, Inspired at none (p.164).
    if ( energy === 0 ) ui.notifications.info("SPU.AtG.energyEmpty", { localize: true });
    else if ( energy === Math.floor(soul.max / 2) ) ui.notifications.info("SPU.AtG.energyHalf", { localize: true });
  }

  /** Once a session, a spell of the Keystone Block comes back without spending Energy (p.187). */
  static async #onSpellKeystone(event, target) {
    const item = AtGCharacterSheet.#item(this, target);
    const system = this.document.system;
    if ( !item?.system.used || system.soul.keystoneUsed ) return;
    if ( item.system.block.trim().toLowerCase() !== system.magic.keystone.trim().toLowerCase() ) return;
    await this.document.update({ "system.soul.keystoneUsed": true });
    await item.update({ "system.used": false });
  }

  /** A new round, scene or session ends the cooldowns that last that long. */
  static async #onSpellReset(event, target) {
    if ( (target.dataset.period === "session") && this.document.system.soul.keystoneUsed ) await this.document.update({ "system.soul.keystoneUsed": false });
    const periods = { round: ["dynamic"], scene: ["dynamic", "elevated"], session: ["dynamic", "elevated", "iconic"] }[target.dataset.period] ?? [];
    const updates = this.document.items.filter(i => (i.type === "spell") && i.system.used && periods.includes(i.system.cooldown))
      .map(i => ({ _id: i.id, "system.used": false }));
    if ( updates.length ) await this.document.updateEmbeddedDocuments("Item", updates);
  }

  static async #onTechniqueUse(event, target) {
    const item = AtGCharacterSheet.#item(this, target);
    if ( !item ) return;
    const loc = k => game.i18n.localize(k);
    // The pool is read when the technique is declared: empty is Desperation and costs nothing,
    // half full or more is Readiness, and paying the cost afterwards does not undo Readiness (p.168).
    const cost = Number(item.system.cost.match(/(\d+)\s*Momentum/i)?.[1] ?? 0);
    const desperate = Momentum.desperate;
    const ready = Momentum.ready;
    let paid = "";
    if ( cost && desperate ) paid = loc("SPU.AtG.costWaived");
    else if ( cost ) {
      if ( !(await Momentum.spend(cost)) ) return;
      paid = game.i18n.format("SPU.AtG.costPaid", { n: cost });
    }
    await AtGCharacterSheet.#card(this.document, item, [
      [loc("SPU.Item.technique.art"), item.system.art],
      [loc("SPU.Item.technique.cost"), [item.system.cost, paid].filter(Boolean).join(" — ")],
      [loc("SPU.AtG.readinessApplies"), ready ? item.system.readiness : ""],
      [loc("SPU.AtG.desperationApplies"), desperate ? item.system.desperation : ""]
    ]);
  }
}
