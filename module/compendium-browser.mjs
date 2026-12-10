/**
 * The Compendium Browser: every Item and antagonist in the world's compendiums in one searchable list. Filter by
 * kind, type, compendium, folder (the book's own grouping the importer files them into), kind of Trick and an
 * antagonist's tier; open an entry with a click, or drag it onto a sheet, the sidebar or the canvas.
 */

import { SYSTEM_ID } from "./config.mjs";
import { TRICK_TYPES, classifyTrick, trickTypeLabel, trickCostRange } from "./tricks.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const PAGE = 200;
const strip = h => String(h ?? "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

export class SPUCompendiumBrowser extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "spu-compendium-browser",
    classes: ["spu", "spu-compendium-browser"],
    window: { title: "SPU.Browser.title", icon: "fa-solid fa-book-open-reader", resizable: true },
    position: { width: 900, height: 760 },
    actions: {
      open: SPUCompendiumBrowser.#onOpen,
      more: SPUCompendiumBrowser.#onMore,
      reset: SPUCompendiumBrowser.#onReset,
      reload: SPUCompendiumBrowser.#onReload
    }
  };

  static PARTS = {
    filters: { template: `systems/${SYSTEM_ID}/templates/apps/browser-filters.hbs` },
    results: { template: `systems/${SYSTEM_ID}/templates/apps/browser-results.hbs`, scrollable: [".spu-cb-list"] }
  };

  /** Open the one browser window. */
  static open() {
    this.instance ??= new this();
    return this.instance.render({ force: true });
  }

  static DEFAULTS = { kind: "Item", search: "", text: false, type: "", pack: "", folder: "", trickType: "", role: "", sort: "name" };
  state = { ...SPUCompendiumBrowser.DEFAULTS };
  shown = PAGE;
  /** The entries of each kind, read from the compendium indexes once. */
  #entries = { Item: null, Actor: null };

  /** Forget what was read of one kind, after a compendium changed; read again when it is next shown. */
  forget(kind) {
    this.#entries[kind] = null;
    if ( this.rendered && (this.state.kind === kind) ) this.#refresh();
  }

  #refresh = foundry.utils.debounce(() => this.render(), 500);

  /** Read every compendium of a kind the user may see. */
  async #load(kind) {
    if ( this.#entries[kind] ) return this.#entries[kind];
    const fields = kind === "Item"
      ? ["img", "folder", "system.category", "system.cost", "system.requires", "system.description", "system.source", `flags.${SYSTEM_ID}.folder`]
      : ["img", "folder", "system.role", "system.game", "system.notes", "system.source", `flags.${SYSTEM_ID}.folder`];
    const out = [];
    for ( const pack of game.packs ) {
      if ( (pack.documentName !== kind) || !pack.testUserPermission(game.user, "OBSERVER") ) continue;
      let index;
      try { index = await pack.getIndex({ fields }); }
      catch (err) { console.warn(`Storypath Ultra | Could not read the compendium ${pack.collection}`, err); continue; }
      const pathOf = id => { const names = []; let f = id ? pack.folders.get(id) : null; while ( f ) { names.unshift(f.name); f = f.folder; } return names; };
      for ( const e of index ) {
        if ( (kind === "Actor") && (e.type !== "antagonist") && !game.user.isGM ) continue;
        const sys = e.system ?? {};
        const folder = pathOf(e.folder);
        const row = {
          uuid: e.uuid, name: e.name, img: e.img, type: e.type, kind,
          typeLabel: game.i18n.localize(`TYPES.${kind}.${e.type}`),
          pack: pack.collection, packLabel: pack.title,
          folder: folder.join(" › "), folderLabel: folder.join(" › "),
          role: sys.role ?? "", source: sys.source ?? "",
          text: strip(kind === "Item" ? sys.description : sys.notes).toLowerCase()
        };
        if ( e.type === "trick" ) {
          row.trickType = classifyTrick(e.name, sys).type;
          const r = trickCostRange(sys.cost);
          row.extra = sys.cost || (r.variable ? game.i18n.localize("SPU.Card.costChosen") : "");
        }
        else if ( kind === "Actor" ) row.extra = sys.role ?? "";
        out.push(row);
      }
    }
    out.sort((a, b) => a.name.localeCompare(b.name));
    return (this.#entries[kind] = out);
  }

  /** The entries that pass the filters, and the choices each filter offers. */
  #filter(all) {
    const s = this.state;
    const words = s.search.toLowerCase().split(/\s+/).filter(Boolean);
    const byType = all.filter(e => !s.type || (e.type === s.type));
    const byPack = byType.filter(e => !s.pack || (e.pack === s.pack));
    const byFolder = byPack.filter(e => !s.folder || (e.folder === s.folder) || e.folder.startsWith(`${s.folder} › `));
    const list = byFolder.filter(e => (!s.trickType || (e.trickType === s.trickType)) && (!s.role || (e.role === s.role))
      && words.every(w => e.name.toLowerCase().includes(w) || (s.text && e.text.includes(w))));
    const sorters = {
      name: (a, b) => a.name.localeCompare(b.name),
      type: (a, b) => a.typeLabel.localeCompare(b.typeLabel) || a.name.localeCompare(b.name),
      pack: (a, b) => a.packLabel.localeCompare(b.packLabel) || a.folder.localeCompare(b.folder) || a.name.localeCompare(b.name),
      folder: (a, b) => a.folder.localeCompare(b.folder) || a.name.localeCompare(b.name)
    };
    list.sort(sorters[s.sort] ?? sorters.name);
    // Each folder and every folder above it, so a whole part ("Daemons") can be picked as well as one of its own.
    const folders = new Set();
    for ( const e of byPack ) {
      const parts = e.folder ? e.folder.split(" › ") : [];
      for ( let n = 1; n <= parts.length; n++ ) folders.add(parts.slice(0, n).join(" › "));
    }
    return {
      list,
      types: [...new Set(all.map(e => e.type))].map(t => ({ value: t, label: game.i18n.localize(`TYPES.${s.kind}.${t}`) })).sort((a, b) => a.label.localeCompare(b.label)),
      packs: [...new Map(byType.map(e => [e.pack, e.packLabel]))].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label)),
      folders: [...folders].sort().map(f => ({ value: f, label: `${"— ".repeat(f.split(" › ").length - 1)}${f.split(" › ").at(-1)}` })),
      roles: [...new Set(byFolder.map(e => e.role).filter(Boolean))].sort().map(r => ({ value: r, label: r }))
    };
  }

  async _prepareContext() {
    const s = this.state;
    const all = await this.#load(s.kind);
    const f = this.#filter(all);
    const mark = (list, value) => list.map(o => ({ ...o, selected: o.value === value }));
    return {
      ...s,
      kinds: mark([{ value: "Item", label: game.i18n.localize("SPU.Browser.items") }, { value: "Actor", label: game.i18n.localize("SPU.Browser.antagonists") }], s.kind),
      types: mark(f.types, s.type), packs: mark(f.packs, s.pack), folders: mark(f.folders, s.folder), roles: mark(f.roles, s.role),
      trickTypes: mark(TRICK_TYPES.map(t => ({ value: t, label: trickTypeLabel(t) })), s.trickType),
      sorts: mark(["name", "type", "pack", "folder"].map(v => ({ value: v, label: game.i18n.localize(`SPU.Browser.sort.${v}`) })), s.sort),
      showTrick: (s.kind === "Item") && ((s.type === "trick") || !s.type),
      showRole: s.kind === "Actor",
      rows: f.list.slice(0, this.shown), total: f.list.length, all: all.length, more: f.list.length > this.shown,
      count: game.i18n.format("SPU.Browser.count", { n: f.list.length, of: all.length }),
      empty: !all.length
    };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    const root = this.element;
    // Filters: typing searches as you go; every other control applies at once.
    for ( const input of root.querySelectorAll(".spu-cb-filters [data-filter]") ) {
      if ( input.dataset.bound ) continue;
      input.dataset.bound = "1";
      const apply = () => {
        const key = input.dataset.filter;
        const value = input.type === "checkbox" ? input.checked : input.value;
        if ( this.state[key] === value ) return;
        this.state[key] = value;
        // A new kind of document, type or compendium starts the narrower filters over.
        if ( key === "kind" ) Object.assign(this.state, { type: "", pack: "", folder: "", trickType: "", role: "" });
        if ( ["type", "pack"].includes(key) ) this.state.folder = "";
        this.shown = PAGE;
        this.render({ parts: ["kind", "type", "pack"].includes(key) ? ["filters", "results"] : ["results"] });
      };
      if ( input.type === "search" ) input.addEventListener("input", foundry.utils.debounce(apply, 200));
      else input.addEventListener("change", apply);
    }
    // Drag an entry onto a sheet, the sidebar or the canvas.
    for ( const row of root.querySelectorAll(".spu-cb-row[data-uuid]") ) {
      row.addEventListener("dragstart", event => {
        event.dataTransfer.setData("text/plain", JSON.stringify({ type: row.dataset.kind, uuid: row.dataset.uuid }));
      });
    }
  }

  static async #onOpen(event, target) {
    const doc = await fromUuid(target.closest("[data-uuid]")?.dataset.uuid);
    doc?.sheet?.render(true);
  }

  static #onMore() {
    this.shown += PAGE;
    this.render({ parts: ["results"] });
  }

  static #onReset() {
    this.state = { ...SPUCompendiumBrowser.DEFAULTS, kind: this.state.kind };
    this.shown = PAGE;
    this.render();
  }

  /** Read the compendiums again, after an import or a change. */
  static #onReload() {
    this.#entries = { Item: null, Actor: null };
    this.render();
  }
}

/** The button that opens the browser, at the top of the Compendium Packs sidebar. */
export function addBrowserButton(app, element) {
  const root = element instanceof HTMLElement ? element : element?.[0];
  if ( !root || root.querySelector(".spu-browser-button") ) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "spu-browser-button";
  button.innerHTML = `<i class="fa-solid fa-book-open-reader" inert></i> <span>${game.i18n.localize("SPU.Browser.button")}</span>`;
  button.addEventListener("click", () => SPUCompendiumBrowser.open());
  const host = root.querySelector(".header-actions") ?? root.querySelector(".directory-header");
  host?.append(button);
}

/** A compendium's contents change: read them again next time. */
export function setupBrowser() {
  const stale = doc => { if ( doc.pack ) SPUCompendiumBrowser.instance?.forget(doc.documentName); };
  for ( const kind of ["Item", "Actor"] ) {
    for ( const hook of [`create${kind}`, `update${kind}`, `delete${kind}`] ) Hooks.on(hook, stale);
  }
}
