import { SPU, SYSTEM_ID } from "../config.mjs";
import { skillTooltip, attributeTooltip } from "../skill-notes.mjs";
import { contactTagOptions } from "../character-builder/rules.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;
const tpl = path => `systems/${SYSTEM_ID}/templates/${path}.hbs`;
const dots = (value, max) => Array.from({ length: max }, (_, i) => ({ n: i + 1, filled: i < value }));
const boxes = (value, max, offset = 0) => Array.from({ length: max }, (_, i) => ({ n: offset + i + 1, filled: (offset + i) < value }));

/** Shared behaviour of the Storypath Ultra actor sheets. */
export class SPUActorSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["spu", "sheet", "actor"],
    position: { width: 760, height: 780 },
    window: { resizable: true },
    form: { submitOnChange: true },
    actions: {
      setDots: SPUActorSheet.#onSetDots,
      setTrack: SPUActorSheet.#onSetTrack,
      roll: SPUActorSheet.#onRoll,
      itemCreate: SPUActorSheet.#onItemCreate,
      itemEdit: SPUActorSheet.#onItemEdit,
      itemDelete: SPUActorSheet.#onItemDelete,
      itemToggle: SPUActorSheet.#onItemToggle,
      rowAdd: SPUActorSheet.#onRowAdd,
      rowDelete: SPUActorSheet.#onRowDelete,
      contactTag: SPUActorSheet.#onContactTag,
      powerUse: SPUActorSheet.#onPowerUse,
      powerReset: SPUActorSheet.#onPowerReset
    }
  };

  /** Array fields edited row by row on the sheet. */
  static ARRAYS = [];

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.document;
    const items = {};
    for ( const item of actor.items ) (items[item.type] ??= []).push(item);
    for ( const list of Object.values(items) ) list.sort((a, b) => (a.sort - b.sort) || a.name.localeCompare(b.name));
    return Object.assign(context, {
      actor,
      system: actor.system,
      items,
      desc: await this._descriptions(actor.items),
      editable: this.isEditable,
      owner: actor.isOwner,
      games: Object.fromEntries(Object.entries(SPU.games).map(([k, g]) => [k, game.i18n.localize(g.label)])),
      logo: SPU.logo
    });
  }

  /**
   * A short line of each item's description for its row on the sheet, with the whole text to open below it.
   * @returns {Promise<Object<string, {snippet: string, html: string}>>}
   */
  async _descriptions(items) {
    const out = {};
    const div = document.createElement("div");
    for ( const item of items ) {
      const raw = item.system.description ?? "";
      div.innerHTML = raw;
      const text = div.textContent.replace(/\s+/g, " ").trim();
      if ( !text ) continue;
      out[item.id] = {
        snippet: text.length > 150 ? `${text.slice(0, 150).replace(/\s+\S*$/, "")}…` : text,
        html: await foundry.applications.ux.TextEditor.implementation.enrichHTML(raw, { secrets: item.isOwner, relativeTo: item })
      };
    }
    return out;
  }

  /** @override */
  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    // Right-click an item on the sheet to edit it, show it in chat, copy or delete it.
    this._createContextMenu(this._getItemContextOptions, "[data-item-id]", {
      hookName: "getSPUItemContextOptions", parentClassHooks: false, fixed: true
    });
  }

  /** @override */
  async _onRender(context, options) {
    // Every item row can be dragged: to another sheet, to the sidebar, or to reorder it.
    for ( const row of this.element.querySelectorAll("[data-item-id]") ) row.classList.add("draggable");
    await super._onRender(context, options);
  }

  /** The entries of the right-click menu on an item. */
  _getItemContextOptions() {
    const itemOf = li => this.document.items.get(li.closest("[data-item-id]")?.dataset.itemId);
    const editable = () => this.isEditable;
    return [
      { label: "SPU.Sheet.edit", icon: "fa-solid fa-pen-to-square", onClick: (event, li) => itemOf(li)?.sheet.render(true) },
      { label: "SPU.Sheet.toChat", icon: "fa-solid fa-comment", onClick: (event, li) => SPUActorSheet.postItem(this.document, itemOf(li)) },
      { label: "SPU.Sheet.duplicate", icon: "fa-solid fa-copy", visible: editable, onClick: (event, li) => {
        const item = itemOf(li);
        if ( !item ) return;
        const data = item.toObject();
        delete data._id;
        data.name = game.i18n.format("SPU.Sheet.copyOf", { name: item.name });
        this.document.createEmbeddedDocuments("Item", [data]);
      } },
      { label: "SPU.Sheet.delete", icon: "fa-solid fa-trash", visible: editable, onClick: (event, li) => itemOf(li)?.deleteDialog() }
    ];
  }

  /** Show an item's name, source and description in chat. */
  static async postItem(actor, item) {
    if ( !item ) return;
    const esc = v => Handlebars.escapeExpression(String(v ?? ""));
    const source = item.system.source ? `<p class="spu-momentum-note">${esc(item.system.source)}</p>` : "";
    const html = await foundry.applications.ux.TextEditor.implementation.enrichHTML(item.system.description ?? "", { relativeTo: item });
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="spu-roll spu-item-card"><h4>${esc(item.name)}</h4>${html}${source}</div>`
    });
  }

  /** Enrich an HTML field for display inside its editor. */
  _enrich(html) {
    return foundry.applications.ux.TextEditor.implementation.enrichHTML(html ?? "", {
      secrets: this.document.isOwner, relativeTo: this.document, rollData: this.document.getRollData()
    });
  }

  /** @override */
  _processFormData(event, form, formData) {
    const data = super._processFormData(event, form, formData);
    // Rows arrive as {0: {...}, 1: {...}}; arrays must be saved whole.
    for ( const key of this.constructor.ARRAYS ) {
      const rows = data.system?.[key];
      if ( rows && !Array.isArray(rows) ) data.system[key] = Object.values(rows);
    }
    return data;
  }

  /* -------------------------------------------- */
  /*  Actions                                     */
  /* -------------------------------------------- */

  /** Click a dot to set the rating; click the current rating to lower it by one. */
  static async #onSetDots(event, target) {
    const group = target.closest("[data-path]");
    const n = Number(target.dataset.n);
    const current = Number(group.dataset.value);
    const min = Number(group.dataset.min ?? 0);
    const value = Math.max(min, n === current ? n - 1 : n);
    await this.document.update({ [group.dataset.path]: value });
  }

  /** Click an injury or armor box to mark damage up to it; click the last marked box to clear it. */
  static async #onSetTrack(event, target) {
    const path = target.dataset.path;
    const n = Number(target.dataset.n);
    const current = Number(foundry.utils.getProperty(this.document, path) ?? 0);
    await this.document.update({ [path]: n === current ? n - 1 : n });
  }

  static async #onRoll(event, target) {
    const { skill, attribute, pool, enhancement, label } = target.dataset;
    const config = { label };
    if ( pool !== undefined ) config.pool = Number(pool);
    if ( enhancement !== undefined ) config.enhancement = Number(enhancement);
    if ( skill ) config.skill = skill;
    if ( attribute ) config.attribute = attribute;
    // Rolled from an item's row: its Enhancements start picked.
    const row = target.closest("[data-item-id]");
    if ( row ) config.item = this.document.items.get(row.dataset.itemId);
    await this.document.rollAction(config);
  }

  static async #onItemCreate(event, target) {
    const type = target.dataset.type;
    const name = game.i18n.format("SPU.Item.new", { type: game.i18n.localize(`TYPES.Item.${type}`) });
    const system = target.dataset.kind ? { kind: target.dataset.kind } : {};
    if ( (type === "spell") && SPU.spellGames.includes(this.document.system.game) ) system.game = this.document.system.game;
    const [item] = await this.document.createEmbeddedDocuments("Item", [{ name, type, system }]);
    item?.sheet.render(true);
  }

  static #item(sheet, target) {
    return sheet.document.items.get(target.closest("[data-item-id]")?.dataset.itemId);
  }

  static #onItemEdit(event, target) {
    SPUActorSheet.#item(this, target)?.sheet.render(true);
  }

  static async #onItemDelete(event, target) {
    await SPUActorSheet.#item(this, target)?.deleteDialog();
  }

  static async #onItemToggle(event, target) {
    const item = SPUActorSheet.#item(this, target);
    const path = target.dataset.path;
    if ( item ) await item.update({ [path]: !foundry.utils.getProperty(item, path) });
  }

  /** Spend one use of a power that has a number of uses per scene. Shift-click gives one back. */
  static async #onPowerUse(event, target) {
    const item = SPUActorSheet.#item(this, target);
    if ( !item?.system.uses ) return;
    const used = Math.max(0, Math.min(item.system.uses, item.system.used + (event.shiftKey ? -1 : 1)));
    await item.update({ "system.used": used });
  }

  /** A new scene: every power has its uses back. */
  static async #onPowerReset() {
    const updates = this.document.items.filter(i => (i.type === "power") && i.system.used).map(i => ({ _id: i.id, "system.used": 0 }));
    if ( updates.length ) await this.document.updateEmbeddedDocuments("Item", updates);
  }

  static async #onRowAdd(event, target) {
    const key = target.dataset.array;
    const rows = this.document.system.toObject()[key];
    rows.push({});
    await this.document.update({ [`system.${key}`]: rows });
  }

  /** A tag picked from the list is added to the contact's tags; picked again, it is taken off. */
  static async #onContactTag(event, target) {
    const rows = this.document.system.toObject().contacts, row = rows[Number(target.dataset.index)], tag = target.dataset.tag;
    if ( !row || !tag ) return;
    const tags = String(row.tags ?? "").split(",").map(x => x.trim()).filter(Boolean);
    const at = tags.findIndex(x => x.toLowerCase() === tag.toLowerCase());
    if ( at >= 0 ) tags.splice(at, 1); else tags.push(tag);
    row.tags = tags.join(", ");
    await this.document.update({ "system.contacts": rows });
  }

  static async #onRowDelete(event, target) {
    const key = target.dataset.array;
    const rows = this.document.system.toObject()[key];
    rows.splice(Number(target.dataset.index), 1);
    await this.document.update({ [`system.${key}`]: rows });
  }
}

/* -------------------------------------------- */

export class CharacterSheet extends SPUActorSheet {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["character"]
  };

  /** @override */
  static ARRAYS = ["contacts", "bonds"];

  /** @override */
  static PARTS = {
    header: { template: tpl("actor/header") },
    tabs: { template: "templates/generic/tab-navigation.hbs" },
    stats: { template: tpl("actor/stats"), scrollable: [""] },
    features: { template: tpl("actor/features"), scrollable: [""] },
    social: { template: tpl("actor/social"), scrollable: [""] },
    biography: { template: tpl("actor/biography"), scrollable: [""] }
  };

  /** @override */
  static TABS = {
    primary: {
      tabs: [
        { id: "stats", icon: "ra ra-muscle-up" },
        { id: "features", icon: "ra ra-trail" },
        { id: "social", icon: "ra ra-double-team" },
        { id: "biography", icon: "ra ra-quill-ink" }
      ],
      initial: "stats",
      labelPrefix: "SPU.Tab"
    }
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const system = this.document.system;
    const loc = k => game.i18n.localize(k);

    context.arenas = SPU.arenas.map(arena => ({
      id: arena,
      label: loc(`SPU.Arena.${arena}`),
      attributes: Object.entries(SPU.attributes).filter(([, a]) => a === arena).map(([key]) => ({
        key,
        label: loc(`SPU.Attribute.${key}`),
        value: system.attributes[key].value,
        // What the Attribute measures, and the Skill actions this character's game pairs with it.
        tooltip: attributeTooltip(key, system.game),
        dots: dots(system.attributes[key].value, 5)
      }))
    }));

    context.skills = SPU.skills.map(key => ({
      key,
      label: loc(`SPU.Skill.${key}`),
      value: system.skills[key].value,
      path: system.skills[key].path,
      // What the Skill covers in this character's game, with that book's examples.
      tooltip: skillTooltip(key, system.game),
      dots: dots(system.skills[key].value, 5)
    })).sort((a, b) => a.label.localeCompare(b.label));

    context.armorBoxes = boxes(system.armor.value, system.armor.max);
    context.injuryLevels = system.injuries.levels.map(level => ({
      ...level,
      label: loc(`SPU.Injury.${level.id}`),
      hint: loc(`SPU.InjuryHint.${level.id}`),
      boxes: boxes(system.injuries.value, level.boxes, level.start)
    }));

    const equipment = context.items.equipment ?? [];
    context.equipment = SPU.equipmentKinds.map(kind => ({
      kind,
      label: loc(`SPU.EquipmentKinds.${kind}`),
      items: equipment.filter(i => i.system.kind === kind)
    }));
    context.paths = (context.items.path ?? []).map(item => ({
      item,
      skills: Array.from(item.system.skills).map(s => loc(`SPU.Skill.${s}`)).join(", "),
      // What a Path gives besides Skills: At the Gates' Art and Pillars, Curseborne's Secret Spell, starting gear.
      notes: [
        item.system.art ? [loc("SPU.Item.path.art"), item.system.art] : null,
        item.system.magic ? [loc("SPU.Item.path.magic"), item.system.magic] : null,
        item.system.secretSpell ? [loc("SPU.Item.path.secretSpell"), item.system.secretSpell] : null,
        item.system.equipment ? [loc("SPU.Item.path.equipment"), item.system.equipment] : null
      ].filter(Boolean).map(([label, text]) => ({ label, text }))
    }));
    // Edges and Powers are not part of At the Gates or The World Below (which has Theses and Syntheses instead).
    const line = system.game;
    context.show = { edges: !["atg", "twb"].includes(line) || Boolean(context.items.edge?.some(i => i.system.kind === "edge")), powers: !["atg", "twb"].includes(line) || Boolean(context.items.power?.length) };
    context.edges = (context.items.edge ?? []).filter(i => (line !== "twb") || (i.system.kind === "edge"));

    context.contacts = system.contacts.map((c, index) => ({ ...c, index }));
    // Every tag the games suggest for a contact, for the list beside each contact's tags.
    context.contactTags = contactTagOptions((key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key)));
    context.bonds = system.bonds.map((b, index) => ({ ...b, index }));
    context.enriched = {
      biography: await this._enrich(system.biography),
      notes: await this._enrich(system.notes)
    };
    context.fields = system.schema.fields;
    return context;
  }

  /** @override */
  async _preparePartContext(partId, context, options) {
    context = await super._preparePartContext(partId, context, options);
    if ( context.tabs?.[partId] ) context.tab = context.tabs[partId];
    return context;
  }
}

/* -------------------------------------------- */

export class AntagonistSheet extends SPUActorSheet {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["antagonist"],
    position: { width: 600, height: 720 },
    actions: { openBuilder: AntagonistSheet.#onOpenBuilder }
  };

  /** @override */
  _getHeaderControls() {
    const controls = super._getHeaderControls();
    // Scale this antagonist up or down, or change its Qualities and powers, in the Antagonist Builder.
    if ( game.user.isGM ) controls.unshift({ icon: "fa-solid fa-dragon", label: "SPU.Builder.open", action: "openBuilder" });
    return controls;
  }

  static #onOpenBuilder() {
    game.spu.antagonistBuilder(this.document);
  }

  /** @override */
  static PARTS = {
    body: { template: tpl("actor/antagonist"), scrollable: [""] }
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const system = this.document.system;
    context.pools = ["primary", "secondary", "desperation"].map(key => ({
      key,
      label: game.i18n.localize(`SPU.Pool.${key}`),
      value: system.pools[key].value,
      actions: system.pools[key].actions
    }));
    context.injuryBoxes = boxes(system.injuries.value, system.injuries.max);
    context.armorBoxes = boxes(system.armor.value, system.armor.max);
    context.enriched = { notes: await this._enrich(system.notes) };
    context.fields = system.schema.fields;
    // Qualities, powers (arts, Antitheses, Dread Powers) and spells each have their own list.
    const loc = k => game.i18n.localize(k);
    const all = [...this.document.items].sort((a, b) => (a.sort - b.sort) || a.name.localeCompare(b.name));
    const powerLabel = { atg: "SPU.Antagonist.arts", twb: "SPU.Antagonist.antitheses", curseborne: "SPU.Antagonist.dreadPowers", jadestorm: "SPU.Antagonist.moves", mk: "SPU.Antagonist.direPowers" }[system.game] ?? "SPU.Section.powers";
    context.groups = [
      { key: "quality", label: loc("SPU.Section.qualities"), items: all.filter(i => i.type === "quality") },
      { key: "power", label: loc(powerLabel), items: all.filter(i => i.type === "power"), uses: true },
      { key: "spell", label: loc("SPU.Section.spells"), items: all.filter(i => i.type === "spell") },
      { key: "other", label: loc("SPU.Antagonist.other"), items: all.filter(i => !["quality", "power", "spell"].includes(i.type)), add: false }
    ].filter(g => g.items.length || (g.add !== false));
    context.gameLogo = SPU.games[system.game]?.logo ?? SPU.logo;
    return context;
  }

  /** @override */
  async _onRender(context, options) {
    // The colours of the antagonist's game.
    for ( const key of Object.keys(SPU.games) ) this.element.classList.toggle(key, key === this.document.system.game);
    await super._onRender(context, options);
  }
}
