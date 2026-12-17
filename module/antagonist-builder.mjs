/**
 * The Antagonist Builder: make a Storyguide character from any Storypath Ultra game's tier template, or take an
 * existing one (from the world or a compendium) and scale it up or down a tier, change its traits, and add or
 * remove Qualities, powers and spells from any game's compendiums, or give its powers more uses.
 *
 * Nothing is saved until the Storyguide says so: a new antagonist is made in the world, an antagonist of the world
 * can be changed in place or copied, and one from a compendium is always copied into the world.
 */

import { SPU, SYSTEM_ID } from "./config.mjs";
import { tiersOf, detectTier, scaleTraits, tierTraits, retier, rulesetOf, POWER_NAMES } from "./antagonist-tiers.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const loc = k => game.i18n.localize(k);
const fmt = (k, d) => game.i18n.format(k, d);
const strip = h => String(h ?? "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const ITEM_TYPES = ["quality", "power", "spell"];
const PATHS = {
  primary: "system.pools.primary.value", secondary: "system.pools.secondary.value", desperation: "system.pools.desperation.value",
  defense: "system.defense.value", integrity: "system.integrity.value", injuries: "system.injuries.max", armor: "system.armor.max",
  initiative: "system.initiativePool"
};

export class SPUAntagonistBuilder extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "spu-antagonist-builder",
    tag: "form",
    classes: ["spu", "spu-antagonist-builder"],
    window: { title: "SPU.Builder.title", icon: "fa-solid fa-dragon", resizable: true },
    position: { width: 1000, height: 820 },
    form: { handler: SPUAntagonistBuilder.#onForm, submitOnChange: true, closeOnSubmit: false },
    actions: {
      startNew: SPUAntagonistBuilder.#onStartNew,
      pickSource: SPUAntagonistBuilder.#onPickSource,
      step: SPUAntagonistBuilder.#onStep,
      uses: SPUAntagonistBuilder.#onUses,
      addItem: SPUAntagonistBuilder.#onAddItem,
      removeItem: SPUAntagonistBuilder.#onRemoveItem,
      revert: SPUAntagonistBuilder.#onRevert,
      save: SPUAntagonistBuilder.#onSave,
      saveCopy: SPUAntagonistBuilder.#onSaveCopy
    }
  };

  static PARTS = {
    main: { template: `systems/${SYSTEM_ID}/templates/apps/builder-main.hbs`, scrollable: [".spu-ab-main"] },
    side: { template: `systems/${SYSTEM_ID}/templates/apps/builder-side.hbs`, scrollable: [".spu-ab-npcs", ".spu-ab-library"] }
  };

  /**
   * Open the builder, empty or with an antagonist to work on.
   * @param {Actor|string} [actor]  An antagonist, or its UUID.
   */
  static async open(actor) {
    this.instance ??= new this();
    if ( actor ) await this.instance.load(actor);
    return this.instance.render({ force: true });
  }

  constructor(options) {
    super(options);
    this.#startNew("core", 1);
  }

  /** The antagonist being built: plain data, not saved until the Storyguide says so. */
  draft;
  /** Where the draft came from: {uuid, name, where, editable}, or null for a new one. */
  origin = null;
  /** The draft as it was loaded, to revert to. */
  #loaded = null;
  /** The tier the draft is at, as an index on its game's ladder. */
  tier = 1;
  /** Filters of the two side lists, kept across renders. */
  filters = { npc: "", lib: "", type: "", ruleset: "" };
  #npcs = null;
  #library = null;

  /* -------------------------------------------- */
  /*  The draft                                   */
  /* -------------------------------------------- */

  /** A fresh antagonist of a game at a tier. */
  #startNew(gameKey, index) {
    const tier = tiersOf(gameKey)[index] ?? tiersOf(gameKey)[0];
    const system = { game: gameKey, role: tier.label, drive: "", source: "", pools: { primary: { actions: "" }, secondary: { actions: "" }, desperation: { actions: "" } },
      enhancement: tier.enhancement ? `+${tier.enhancement}` : "", defense: {}, integrity: {}, injuries: {}, armor: {}, extras: "", notes: "", soul: "" };
    for ( const [path, value] of Object.entries(tierTraits(tier)) ) foundry.utils.setProperty(system, path, value);
    this.draft = { name: loc("SPU.Builder.newName"), img: "icons/svg/mystery-man.svg", type: "antagonist", system, items: [] };
    this.origin = null;
    this.#loaded = null;
    this.tier = tiersOf(gameKey).indexOf(tier);
  }

  /** Load an antagonist to scale or change. */
  async load(actorOrUuid) {
    const actor = typeof actorOrUuid === "string" ? await fromUuid(actorOrUuid) : actorOrUuid;
    if ( !actor || (actor.documentName !== "Actor") ) return ui.notifications.warn(loc("SPU.Builder.notActor"));
    if ( actor.type !== "antagonist" ) return ui.notifications.warn(loc("SPU.Builder.notAntagonist"));
    const data = actor.toObject();
    this.draft = { name: data.name, img: data.img, type: "antagonist", system: data.system, prototypeToken: data.prototypeToken,
      items: data.items.map(i => ({ ...i, _key: i._id })) };
    this.origin = { uuid: actor.uuid, name: actor.name, img: actor.img, editable: !actor.pack && actor.isOwner,
      where: actor.pack ? (game.packs.get(actor.pack)?.title ?? actor.pack) : loc("SPU.Builder.world") };
    this.#loaded = foundry.utils.deepClone(this.draft);
    this.tier = detectTier(this.draft.system.game, this.draft.system, this.draft.name).index;
  }

  get gameKey() { return this.draft.system.game in SPU.games ? this.draft.system.game : "core"; }
  get tiers() { return tiersOf(this.gameKey); }

  /** Move the draft to another tier: a new antagonist takes the template; a loaded one is scaled. */
  #toTier(index, gameKey = this.gameKey, fromGame = this.gameKey) {
    const fromTiers = tiersOf(fromGame);
    const toTiers = tiersOf(gameKey);
    index = Math.max(0, Math.min(toTiers.length - 1, index));
    const from = fromTiers[Math.min(this.tier, fromTiers.length - 1)];
    const to = toTiers[index];
    const sys = this.draft.system;
    const changes = this.origin ? scaleTraits(sys, from, to) : tierTraits(to);
    for ( const [path, value] of Object.entries(changes) ) foundry.utils.setProperty(sys, path, value);
    // The tier's name follows wherever the old one was written.
    const role = retier(sys.role, from.label, to.label);
    sys.role = (role === sys.role) && !this.origin ? to.label : role;
    this.draft.name = retier(this.draft.name, from.label, to.label);
    if ( !this.origin ) sys.enhancement = to.enhancement ? `+${to.enhancement}` : "";
    sys.game = gameKey;
    this.tier = index;
  }

  /* -------------------------------------------- */
  /*  Rendering                                   */
  /* -------------------------------------------- */

  /** Every antagonist the Storyguide could start from: the world's and the compendiums'. */
  async #loadNpcs() {
    if ( this.#npcs ) return this.#npcs;
    const out = [];
    const add = (uuid, name, img, sys, where, ruleset) => {
      const g = sys?.game in SPU.games ? sys.game : (ruleset || "core");
      const tier = detectTier(g, sys ?? {}, name);
      out.push({ uuid, name, img, where, game: g, gameLabel: loc(SPU.games[g].label), tier: tier.named ?? tier.tier.label,
        search: `${name} ${where} ${loc(SPU.games[g].label)} ${tier.tier.label}`.toLowerCase() });
    };
    for ( const a of game.actors.filter(a => a.type === "antagonist") ) add(a.uuid, a.name, a.img, a.system, loc("SPU.Builder.world"));
    for ( const pack of game.packs ) {
      if ( (pack.documentName !== "Actor") || !pack.testUserPermission(game.user, "OBSERVER") ) continue;
      const index = await pack.getIndex({ fields: ["system.game", "system.role", "system.pools.primary.value"] });
      for ( const e of index ) if ( e.type === "antagonist" ) add(e.uuid, e.name, e.img, e.system, pack.title, rulesetOf(pack.title));
    }
    return (this.#npcs = out.sort((a, b) => a.name.localeCompare(b.name)));
  }

  /** Every Quality, power and spell in the world and the compendiums, and the game each comes from. */
  async #loadLibrary() {
    if ( this.#library ) return this.#library;
    const out = [];
    const add = (uuid, name, img, type, sys, where, packTitle = "") => {
      const ruleset = rulesetOf(packTitle, sys?.source) || "";
      const text = strip(sys?.description);
      out.push({ uuid, name, img, type, typeLabel: loc(`TYPES.Item.${type}`), where, ruleset,
        rulesetLabel: ruleset ? loc(SPU.games[ruleset].label) : "", suite: sys?.suite ?? "", uses: sys?.uses ?? 0,
        hint: text.slice(0, 500) + (text.length > 500 ? "…" : ""),
        search: `${name} ${sys?.suite ?? ""} ${where}`.toLowerCase() });
    };
    for ( const i of game.items.filter(i => ITEM_TYPES.includes(i.type)) ) add(i.uuid, i.name, i.img, i.type, i.system, loc("SPU.Builder.world"));
    for ( const pack of game.packs ) {
      if ( (pack.documentName !== "Item") || !pack.testUserPermission(game.user, "OBSERVER") ) continue;
      const index = await pack.getIndex({ fields: ["system.source", "system.suite", "system.uses", "system.description"] });
      for ( const e of index ) if ( ITEM_TYPES.includes(e.type) ) add(e.uuid, e.name, e.img, e.type, e.system, pack.title, pack.title);
    }
    return (this.#library = out.sort((a, b) => a.name.localeCompare(b.name)));
  }

  async _prepareContext() {
    const sys = this.draft.system;
    const tiers = this.tiers;
    const tier = tiers[this.tier] ?? tiers[0];
    const range = ([a, b]) => (a === b ? `${a}` : `${a}–${b}`);
    const outside = (v, [a, b]) => (Number(v) < a) || (Number(v) > b);
    const trait = (key, value, r, min = 0) => ({
      key, path: PATHS[key], value, label: loc(`SPU.Builder.trait.${key}`), range: r ? range(r) : "", min,
      off: r ? outside(value, r) : false
    });
    const items = this.draft.items;
    const count = type => items.filter(i => i.type === type).length;
    const guide = (n, r) => ({ n, range: r ? range(r) : "", off: r ? outside(n, r) : false });
    const powerName = loc(`SPU.Builder.powerNames.${this.gameKey}`);
    const group = (type, label, g) => ({ type, label, guide: g, items: items.filter(i => i.type === type).map(i => ({
      key: i._key, name: i.name, img: i.img, uses: i.system?.uses ?? 0, power: type === "power",
      detail: i.system?.suite || "", hint: strip(i.system?.description).slice(0, 400), added: !i._id
    })) });
    return {
      draft: this.draft, sys, origin: this.origin,
      games: Object.entries(SPU.games).map(([k, g]) => ({ value: k, label: loc(g.label), selected: k === this.gameKey })),
      tiers: tiers.map((x, i) => ({ value: i, label: x.label, selected: i === this.tier })),
      tier, tierLine: fmt("SPU.Builder.template", { pools: `${tier.primary}/${tier.secondary}/${tier.desperation}`, enh: tier.enhancement,
        def: range(tier.defense), int: range(tier.integrity), inj: range(tier.injuries), arm: range(tier.armor) }),
      pools: ["primary", "secondary", "desperation"].map(k => ({ ...trait(k, sys.pools[k].value, [tier[k], tier[k]], 1), actions: sys.pools[k].actions, actionsPath: `system.pools.${k}.actions` })),
      traits: [
        trait("defense", sys.defense.value, tier.defense, 1), trait("integrity", sys.integrity.value, tier.integrity, 1),
        trait("injuries", sys.injuries.max, tier.injuries, 1), trait("armor", sys.armor.max, tier.armor, 0)
      ],
      initiative: { value: sys.initiativePool ?? "", placeholder: sys.pools.desperation.value },
      enhancementGuide: fmt("SPU.Builder.enhancementGuide", { n: tier.enhancement }),
      groups: [
        group("quality", loc("SPU.Section.qualities"), guide(count("quality"), tier.qualities)),
        group("power", powerName, guide(count("power"), tier.powers)),
        group("spell", loc("SPU.Section.spells"), guide(count("spell"), null))
      ].filter(g => g.items.length || (g.type !== "spell")),
      powerName, isAtG: this.gameKey === "atg",
      changed: this.#loaded ? !foundry.utils.objectsEqual(this.#loaded, this.draft) : false,
      npcs: await this.#loadNpcs(),
      library: await this.#loadLibrary(),
      rulesets: Object.entries(SPU.games).map(([k, g]) => ({ value: k, label: loc(g.label), selected: k === this.filters.ruleset })),
      types: ITEM_TYPES.map(t => ({ value: t, label: loc(`TYPES.Item.${t}`), selected: t === this.filters.type })),
      filters: this.filters
    };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    const root = this.element;
    // The two lists on the side filter as you type, without a new render.
    const bind = (selector, key, apply) => {
      const el = root.querySelector(selector);
      if ( !el || el.dataset.bound ) return;
      el.dataset.bound = "1";
      const handle = event => {
        // These filter the lists only: the form does not save them.
        event.stopPropagation();
        this.filters[key] = el.value;
        apply();
      };
      el.addEventListener("change", handle);
      if ( el.tagName !== "SELECT" ) el.addEventListener("input", handle);
    };
    const npcs = () => {
      const words = this.filters.npc.toLowerCase().split(/\s+/).filter(Boolean);
      let shown = 0;
      for ( const li of root.querySelectorAll(".spu-ab-npcs li") ) {
        const ok = words.every(w => li.dataset.search.includes(w)) && (shown < 200);
        li.hidden = !ok;
        if ( ok ) shown++;
      }
    };
    const library = () => {
      const words = this.filters.lib.toLowerCase().split(/\s+/).filter(Boolean);
      const { type, ruleset } = this.filters;
      let shown = 0;
      for ( const li of root.querySelectorAll(".spu-ab-library li") ) {
        const ok = (!type || (li.dataset.type === type)) && (!ruleset || (li.dataset.ruleset === ruleset))
          && words.every(w => li.dataset.search.includes(w)) && (shown < 300);
        li.hidden = !ok;
        if ( ok ) shown++;
      }
      const note = root.querySelector(".spu-ab-library-count");
      if ( note ) note.textContent = fmt("SPU.Builder.shown", { n: shown });
    };
    bind("input.spu-ab-npc-search", "npc", npcs);
    bind("input.spu-ab-lib-search", "lib", library);
    bind("select.spu-ab-lib-type", "type", library);
    bind("select.spu-ab-lib-ruleset", "ruleset", library);
    npcs();
    library();
    // An antagonist dropped on the window is loaded; a Quality, power or spell is added.
    if ( !root.dataset.dropBound ) {
      root.dataset.dropBound = "1";
      root.addEventListener("dragover", event => event.preventDefault());
      root.addEventListener("drop", event => this.#onDrop(event));
    }
  }

  async #onDrop(event) {
    event.preventDefault();
    let data;
    try { data = JSON.parse(event.dataTransfer.getData("text/plain")); } catch { return; }
    if ( !data?.uuid ) return;
    if ( data.type === "Actor" ) { await this.load(data.uuid); return this.render(); }
    if ( data.type === "Item" ) return this.#add(data.uuid);
  }

  /* -------------------------------------------- */
  /*  Actions                                     */
  /* -------------------------------------------- */

  /** A field changed: write it into the draft. A new game or tier moves the antagonist there. */
  static #onForm(event, form, formData) {
    const data = foundry.utils.expandObject(formData.object);
    const gameKey = data.builderGame ?? this.gameKey;
    const tier = Number(data.builderTier ?? this.tier);
    delete data.builderGame;
    delete data.builderTier;
    if ( data.system?.initiativePool === "" ) data.system.initiativePool = null;
    foundry.utils.mergeObject(this.draft, data);
    if ( gameKey !== this.gameKey ) {
      // The same step on the new game's ladder.
      const from = this.gameKey;
      const index = Math.round(this.tier * (tiersOf(gameKey).length - 1) / Math.max(1, tiersOf(from).length - 1));
      this.#toTier(index, gameKey, from);
    }
    else if ( tier !== this.tier ) this.#toTier(tier);
    this.render({ parts: ["main"] });
  }

  static #onStartNew() {
    this.#startNew(this.gameKey, this.tier);
    this.render();
  }

  static async #onPickSource(event, target) {
    await this.load(target.closest("[data-uuid]").dataset.uuid);
    this.render();
  }

  static #onRevert() {
    if ( !this.#loaded ) return;
    this.draft = foundry.utils.deepClone(this.#loaded);
    this.tier = detectTier(this.gameKey, this.draft.system, this.draft.name).index;
    this.render({ parts: ["main"] });
  }

  /** The + and − beside a trait. */
  static #onStep(event, target) {
    const path = target.dataset.path.replace(/^system\./, "");
    const sys = this.draft.system;
    const min = Number(target.dataset.min ?? 0);
    let value = foundry.utils.getProperty(sys, path);
    // An Initiative pool left blank follows the Desperation Pool; stepping it starts from there.
    if ( (value === null) || (value === undefined) || (value === "") ) value = sys.pools.desperation.value;
    foundry.utils.setProperty(sys, path, Math.max(min, Number(value) + Number(target.dataset.delta)));
    if ( path === "injuries.max" ) sys.injuries.value = Math.min(sys.injuries.value ?? 0, sys.injuries.max);
    if ( path === "armor.max" ) sys.armor.value = Math.min(sys.armor.value ?? 0, sys.armor.max);
    this.render({ parts: ["main"] });
  }

  /** More or fewer uses of a power each scene; none means it can be used freely. */
  static #onUses(event, target) {
    const item = this.draft.items.find(i => i._key === target.closest("[data-key]").dataset.key);
    if ( !item ) return;
    item.system.uses = Math.max(0, Number(item.system.uses ?? 0) + Number(target.dataset.delta));
    item.system.used = Math.min(item.system.used ?? 0, item.system.uses || 0);
    this.render({ parts: ["main"] });
  }

  static #onRemoveItem(event, target) {
    const key = target.closest("[data-key]").dataset.key;
    this.draft.items = this.draft.items.filter(i => i._key !== key);
    this.render({ parts: ["main"] });
  }

  static #onAddItem(event, target) {
    return this.#add(target.closest("[data-uuid]").dataset.uuid);
  }

  /** Add a copy of a Quality, power or spell to the draft. */
  async #add(uuid) {
    const doc = await fromUuid(uuid);
    if ( !doc || (doc.documentName !== "Item") ) return;
    if ( this.draft.items.some(i => (i.type === doc.type) && (i.name === doc.name)) ) {
      return ui.notifications.info(fmt("SPU.Builder.already", { name: doc.name }));
    }
    const data = doc.toObject();
    delete data._id;
    delete data.folder;
    delete data.sort;
    data._key = foundry.utils.randomID();
    data._stats = { compendiumSource: doc.uuid };
    this.draft.items.push(data);
    this.render({ parts: ["main"] });
  }

  /** The draft as Actor data, without the builder's own keys. */
  #actorData() {
    const d = foundry.utils.deepClone(this.draft);
    d.items = d.items.map(({ _key, ...i }) => i);
    if ( !d.name?.trim() ) d.name = loc("SPU.Builder.newName");
    return d;
  }

  /** Save into the antagonist that was loaded from the world. */
  static async #onSave() {
    if ( !this.origin?.editable ) return SPUAntagonistBuilder.#onSaveCopy.call(this);
    const actor = await fromUuid(this.origin.uuid);
    if ( !actor ) return SPUAntagonistBuilder.#onSaveCopy.call(this);
    const data = this.#actorData();
    const kept = new Set(data.items.filter(i => i._id).map(i => i._id));
    const gone = actor.items.filter(i => !kept.has(i.id)).map(i => i.id);
    const added = data.items.filter(i => !i._id);
    const changed = data.items.filter(i => i._id && (i.type === "power")).map(i => ({ _id: i._id, "system.uses": i.system?.uses ?? 0, "system.used": i.system?.used ?? 0 }));
    await actor.update({ name: data.name, img: data.img, system: data.system });
    if ( gone.length ) await actor.deleteEmbeddedDocuments("Item", gone);
    if ( changed.length ) await actor.updateEmbeddedDocuments("Item", changed);
    if ( added.length ) await actor.createEmbeddedDocuments("Item", added);
    await this.load(actor);
    ui.notifications.info(fmt("SPU.Builder.saved", { name: actor.name }));
    this.render();
  }

  /** Make a new antagonist in the world from the draft. */
  static async #onSaveCopy() {
    const data = this.#actorData();
    delete data._id;
    if ( this.origin ) data._stats = { compendiumSource: this.origin.uuid.startsWith("Compendium.") ? this.origin.uuid : null };
    for ( const i of data.items ) delete i._id;
    const actor = await getDocumentClass("Actor").create(data);
    if ( !actor ) return;
    ui.notifications.info(fmt("SPU.Builder.created", { name: actor.name }));
    actor.sheet.render(true);
    await this.load(actor);
    this.#npcs = null;
    this.render();
  }
}

/** The button that opens the builder, at the top of the Actors sidebar, for the Storyguide. */
export function addBuilderButton(app, element) {
  if ( !game.user.isGM ) return;
  const root = element instanceof HTMLElement ? element : element?.[0];
  if ( !root || root.querySelector(".spu-builder-button") ) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "spu-builder-button";
  button.innerHTML = `<i class="fa-solid fa-dragon" inert></i> <span>${loc("SPU.Builder.button")}</span>`;
  button.addEventListener("click", () => SPUAntagonistBuilder.open());
  (root.querySelector(".header-actions") ?? root.querySelector(".directory-header"))?.append(button);
}

export { POWER_NAMES };
