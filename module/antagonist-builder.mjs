/**
 * The Antagonist Builder: make a Storyguide character from any Storypath Ultra game's tier template, or drop an
 * existing one on it (from the world or a compendium) to scale it up or down a tier, change its traits and
 * Enhancements, give it a picture, and add, rename or remove Qualities, powers and spells from any game's
 * compendiums, or give its powers more uses.
 *
 * Nothing is saved until the Storyguide says so: a new antagonist is made in the world, an antagonist of the world
 * can be changed in place or copied, and one from a compendium is always copied into the world.
 */

import { SPU, SYSTEM_ID } from "./config.mjs";
import { tiersOf, detectTier, scaleTraits, tierTraits, retier, rulesetOf, parseEnhancements, enhancementText, POWER_NAMES } from "./antagonist-tiers.mjs";
import { itemFolder } from "./importer/folders.mjs";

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
      step: SPUAntagonistBuilder.#onStep,
      addEnhancement: SPUAntagonistBuilder.#onAddEnhancement,
      removeEnhancement: SPUAntagonistBuilder.#onRemoveEnhancement,
      stepEnhancement: SPUAntagonistBuilder.#onStepEnhancement,
      pickImage: SPUAntagonistBuilder.#onPickImage,
      tokenizer: SPUAntagonistBuilder.#onTokenizer,
      tokenizer2: SPUAntagonistBuilder.#onTokenizer2,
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
    side: { template: `systems/${SYSTEM_ID}/templates/apps/builder-side.hbs`, scrollable: [".spu-ab-library"] }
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
  /** Filters of the list of Qualities, powers and spells, kept across renders. */
  filters = { lib: "", type: "", ruleset: "", category: "", sort: "category" };
  #library = null;

  /* -------------------------------------------- */
  /*  The draft                                   */
  /* -------------------------------------------- */

  /** A fresh antagonist of a game at a tier. */
  #startNew(gameKey, index) {
    const tier = tiersOf(gameKey)[index] ?? tiersOf(gameKey)[0];
    const system = { game: gameKey, role: tier.label, drive: "", source: "", pools: { primary: { actions: "" }, secondary: { actions: "" }, desperation: { actions: "" } },
      enhancement: "", enhancements: [], defense: {}, integrity: {}, injuries: {}, armor: {}, extras: "", notes: "", soul: "" };
    for ( const [path, value] of Object.entries(tierTraits(tier)) ) foundry.utils.setProperty(system, path, value);
    this.#templateEnhancement(system, tier);
    const img = "icons/svg/mystery-man.svg";
    this.draft = { name: loc("SPU.Builder.newName"), img, type: "antagonist", system, items: [],
      prototypeToken: { name: loc("SPU.Builder.newName"), disposition: -1, texture: { src: img } } };
    this.origin = null;
    this.#loaded = null;
    this.tier = tiersOf(gameKey).indexOf(tier);
  }

  /** A template's Enhancement, for a new antagonist: one entry, its actions left for the Storyguide to name. */
  #templateEnhancement(system, tier) {
    system.enhancements = tier.enhancement ? [{ value: tier.enhancement, actions: "" }] : [];
    system.enhancement = enhancementText(system.enhancements);
  }

  /** Load an antagonist to scale or change. */
  async load(actorOrUuid) {
    const actor = typeof actorOrUuid === "string" ? await fromUuid(actorOrUuid) : actorOrUuid;
    if ( !actor || (actor.documentName !== "Actor") ) return ui.notifications.warn(loc("SPU.Builder.notActor"));
    if ( actor.type !== "antagonist" ) return ui.notifications.warn(loc("SPU.Builder.notAntagonist"));
    const data = actor.toObject();
    // Enhancements kept only as text (imported, or written on the sheet) become a list to work with.
    if ( !data.system.enhancements?.length ) data.system.enhancements = parseEnhancements(data.system.enhancement);
    this.draft = { name: data.name, img: data.img, type: "antagonist", system: data.system, prototypeToken: data.prototypeToken ?? {},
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
    if ( !this.origin ) this.#templateEnhancement(sys, to);
    sys.game = gameKey;
    this.tier = index;
  }

  /* -------------------------------------------- */
  /*  Rendering                                   */
  /* -------------------------------------------- */

  /**
   * Every Quality, power and spell in the world and the compendiums, the game each comes from, and the group its
   * book sorts it into: the importer's folders when it has them, else the same reading of its suite, Pillar or
   * printed group the importer uses.
   */
  async #loadLibrary() {
    if ( this.#library ) return this.#library;
    const out = [];
    const add = (uuid, name, img, type, sys, where, packTitle, folderPath) => {
      const ruleset = rulesetOf(packTitle, sys?.source) || "";
      const text = strip(sys?.description);
      let category = (folderPath ?? []).join(" › ");
      if ( !category ) { try { category = itemFolder({ type, name, system: sys ?? {} }).join(" › "); } catch { category = ""; } }
      out.push({ uuid, name, img, type, typeLabel: loc(`TYPES.Item.${type}`), where, ruleset,
        rulesetLabel: ruleset ? loc(SPU.games[ruleset].label) : "", category, suite: sys?.suite ?? "",
        hint: text.slice(0, 500) + (text.length > 500 ? "…" : ""),
        search: `${name} ${category} ${where}`.toLowerCase() });
    };
    for ( const i of game.items.filter(i => ITEM_TYPES.includes(i.type)) ) {
      add(i.uuid, i.name, i.img, i.type, i.system, loc("SPU.Builder.world"), "", i.getFlag(SYSTEM_ID, "folder"));
    }
    for ( const pack of game.packs ) {
      if ( (pack.documentName !== "Item") || !pack.testUserPermission(game.user, "OBSERVER") ) continue;
      const index = await pack.getIndex({ fields: ["folder", "system.source", "system.suite", "system.pillar", "system.block", "system.category", "system.description", `flags.${SYSTEM_ID}.folder`] });
      // A compendium's own folders, below the type's folder, are the book's groups.
      const pathOf = id => { const names = []; let f = id ? pack.folders.get(id) : null; while ( f ) { names.unshift(f.name); f = f.folder; } return names.slice(1); };
      for ( const e of index ) {
        if ( !ITEM_TYPES.includes(e.type) ) continue;
        add(e.uuid, e.name, e.img, e.type, e.system, pack.title, pack.title, e.flags?.[SYSTEM_ID]?.folder ?? pathOf(e.folder));
      }
    }
    return (this.#library = out.sort((a, b) => a.name.localeCompare(b.name)));
  }

  /** The library as the side list shows it: grouped by game and book group, or one list by name. */
  #libraryView(all) {
    const f = this.filters;
    const list = all.filter(e => (!f.type || (e.type === f.type)) && (!f.ruleset || (e.ruleset === f.ruleset)));
    const categories = [...new Set(list.map(e => e.category).filter(Boolean))].sort();
    if ( f.category && !categories.includes(f.category) ) f.category = "";
    const shown = list.filter(e => !f.category || (e.category === f.category));
    if ( f.sort !== "category" ) return { categories, groups: [{ label: "", items: shown }] };
    const groups = new Map();
    for ( const e of shown ) {
      const label = [e.rulesetLabel || loc("SPU.Builder.otherSource"), e.typeLabel, e.category].filter(Boolean).join(" › ");
      if ( !groups.has(label) ) groups.set(label, []);
      groups.get(label).push(e);
    }
    return { categories, groups: [...groups].sort((a, b) => a[0].localeCompare(b[0])).map(([label, items]) => ({ label, items })) };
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
      key: i._key, name: i.name, nameField: `itemName.${i._key}`, img: i.img, uses: i.system?.uses ?? 0, power: type === "power",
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
      enhancements: (sys.enhancements ?? []).map((e, i) => ({ index: i, value: e.value, actions: e.actions,
        valuePath: `system.enhancements.${i}.value`, actionsPath: `system.enhancements.${i}.actions`, off: e.value > 3 })),
      enhancementTotal: (sys.enhancements ?? []).reduce((n, e) => n + (Number(e.value) || 0), 0),
      enhancementOff: (sys.enhancements ?? []).reduce((n, e) => n + (Number(e.value) || 0), 0) > tier.enhancement,
      tokenSrc: this.draft.prototypeToken?.texture?.src || this.draft.img,
      tokenizer: Boolean(game.modules.get("vtta-tokenizer")?.active && globalThis.Tokenizer?.launch),
      tokenizer2: Boolean(game.modules.get("tokenizer-2")?.active && globalThis.Tokenizer2?.openEditorStandalone),
      groups: [
        group("quality", loc("SPU.Section.qualities"), guide(count("quality"), tier.qualities)),
        group("power", powerName, guide(count("power"), tier.powers)),
        group("spell", loc("SPU.Section.spells"), guide(count("spell"), null))
      ].filter(g => g.items.length || (g.type !== "spell")),
      powerName, isAtG: this.gameKey === "atg",
      changed: this.#loaded ? !foundry.utils.objectsEqual(this.#loaded, this.draft) : false,
      library: (view => ({ ...view, categories: view.categories.map(c => ({ value: c, label: c, selected: c === this.filters.category })) }))(this.#libraryView(await this.#loadLibrary())),
      rulesets: Object.entries(SPU.games).map(([k, g]) => ({ value: k, label: loc(g.label), selected: k === this.filters.ruleset })),
      types: ITEM_TYPES.map(t => ({ value: t, label: loc(`TYPES.Item.${t}`), selected: t === this.filters.type })),
      sorts: ["category", "name"].map(v => ({ value: v, label: loc(`SPU.Builder.sort.${v}`), selected: v === this.filters.sort })),
      filters: this.filters
    };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    const root = this.element;
    // The search box filters the list as you type; the other filters draw it again, grouped as asked.
    const search = root.querySelector("input.spu-ab-lib-search");
    const library = () => {
      const words = this.filters.lib.toLowerCase().split(/\s+/).filter(Boolean);
      let shown = 0;
      for ( const group of root.querySelectorAll(".spu-ab-library .spu-ab-group") ) {
        let inGroup = 0;
        for ( const li of group.querySelectorAll("li[data-uuid]") ) {
          const ok = words.every(w => li.dataset.search.includes(w)) && (shown < 400);
          li.hidden = !ok;
          if ( ok ) { shown++; inGroup++; }
        }
        group.hidden = !inGroup;
        if ( words.length && inGroup ) group.open = true;
      }
      const note = root.querySelector(".spu-ab-library-count");
      if ( note ) note.textContent = fmt("SPU.Builder.shown", { n: shown });
    };
    if ( search && !search.dataset.bound ) {
      search.dataset.bound = "1";
      const handle = event => { event.stopPropagation(); this.filters.lib = search.value; library(); };
      search.addEventListener("input", handle);
      search.addEventListener("change", handle);
    }
    for ( const select of root.querySelectorAll("select[data-filter]") ) {
      if ( select.dataset.bound ) continue;
      select.dataset.bound = "1";
      select.addEventListener("change", event => {
        // Filters of the list only: the form does not save them.
        event.stopPropagation();
        this.filters[select.dataset.filter] = select.value;
        if ( select.dataset.filter !== "category" ) this.filters.category = "";
        this.render({ parts: ["side"] });
      });
    }
    library();
    // A row of the list can be dragged onto the antagonist, as from the sidebar.
    for ( const li of root.querySelectorAll(".spu-ab-library li[data-uuid]") ) {
      li.addEventListener("dragstart", event => event.dataTransfer.setData("text/plain", JSON.stringify({ type: "Item", uuid: li.dataset.uuid })));
    }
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
    // Renamed Qualities, powers and spells.
    for ( const [key, name] of Object.entries(data.itemName ?? {}) ) {
      const item = this.draft.items.find(i => i._key === key);
      if ( item && String(name ?? "").trim() ) item.name = String(name).trim();
    }
    delete data.itemName;
    // The Enhancements come back as {0: …, 1: …}: a list again, and its summary line for the sheet.
    if ( data.system?.enhancements ) {
      const list = this.draft.system.enhancements ?? [];
      for ( const [i, e] of Object.entries(data.system.enhancements) ) {
        if ( !list[i] ) continue;
        list[i] = { value: Math.max(0, Math.floor(Number(e.value ?? list[i].value) || 0)), actions: String(e.actions ?? list[i].actions ?? "").trim() };
      }
      delete data.system.enhancements;
      this.draft.system.enhancement = enhancementText(list);
    }
    if ( data.name && this.draft.prototypeToken ) this.draft.prototypeToken.name = data.name;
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

  /** Another Enhancement, for the Storyguide to say which actions it is for. */
  static #onAddEnhancement() {
    const list = (this.draft.system.enhancements ??= []);
    list.push({ value: 1, actions: "" });
    this.draft.system.enhancement = enhancementText(list);
    this.render({ parts: ["main"] });
  }

  static #onRemoveEnhancement(event, target) {
    const list = this.draft.system.enhancements ?? [];
    list.splice(Number(target.closest("[data-index]").dataset.index), 1);
    this.draft.system.enhancement = enhancementText(list);
    this.render({ parts: ["main"] });
  }

  static #onStepEnhancement(event, target) {
    const e = this.draft.system.enhancements?.[Number(target.closest("[data-index]").dataset.index)];
    if ( !e ) return;
    e.value = Math.max(0, (Number(e.value) || 0) + Number(target.dataset.delta));
    this.draft.system.enhancement = enhancementText(this.draft.system.enhancements);
    this.render({ parts: ["main"] });
  }

  /** Set the portrait, and the token too while it still shows the portrait or the default picture. */
  #setImage(img, token) {
    const old = this.draft.img;
    this.draft.img = img;
    const pt = (this.draft.prototypeToken ??= {});
    pt.texture ??= {};
    const current = pt.texture.src;
    if ( token ) pt.texture.src = token;
    else if ( !current || (current === old) || /mystery-man/.test(current) ) pt.texture.src = img;
  }

  /** Choose the picture with Foundry's file browser. */
  static #onPickImage() {
    const FP = foundry.applications.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
    new FP({ type: "image", current: this.draft.img, callback: path => { this.#setImage(path); this.render({ parts: ["main"] }); } }).render(true);
  }

  /** Make the portrait and token with Tokenizer. */
  static #onTokenizer() {
    const api = globalThis.Tokenizer;
    if ( !api?.launch ) return ui.notifications.warn(loc("SPU.Builder.noTokenizer"));
    const pt = this.draft.prototypeToken ?? {};
    api.launch({
      name: this.draft.name, type: "npc", disposition: pt.disposition ?? -1, isWildCard: false,
      avatarFilename: this.draft.img, tokenFilename: pt.texture?.src || this.draft.img
    }, response => {
      if ( !response ) return;
      const tag = `?${Date.now()}`;
      const clean = p => (p ? `${String(p).split("?")[0]}${tag}` : null);
      this.#setImage(clean(response.avatarFilename) ?? this.draft.img, response.isWildCard ? null : clean(response.tokenFilename));
      this.render({ parts: ["main"] });
    });
  }

  /** Make the portrait and token with Tokenizer 2, which works without an actor to change. */
  static async #onTokenizer2() {
    const api = globalThis.Tokenizer2;
    if ( !api?.openEditorStandalone ) return ui.notifications.warn(loc("SPU.Builder.noTokenizer"));
    const result = await api.openEditorStandalone({
      name: this.draft.name, type: "antagonist", sourceImage: this.draft.img,
      disposition: this.draft.prototypeToken?.disposition ?? -1
    });
    if ( !result ) return;
    const avatar = Object.values(result.avatarUpdate ?? {})[0] ?? result.avatarPath ?? this.draft.img;
    this.#setImage(avatar, result.prototypeToken?.texture?.src ?? result.tokenPath ?? null);
    // The rest of the token Tokenizer 2 set up (its ring, its scale) goes with it.
    if ( result.prototypeToken ) this.draft.prototypeToken = foundry.utils.mergeObject(this.draft.prototypeToken ?? {}, result.prototypeToken, { inplace: false });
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
    // Every kept item may have a new name; a power may have more or fewer uses.
    const changed = data.items.filter(i => i._id).map(i => (i.type === "power")
      ? { _id: i._id, name: i.name, "system.uses": i.system?.uses ?? 0, "system.used": i.system?.used ?? 0 }
      : { _id: i._id, name: i.name });
    const update = { name: data.name, img: data.img, system: data.system };
    if ( data.prototypeToken?.texture?.src ) update.prototypeToken = data.prototypeToken;
    await actor.update(update);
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
