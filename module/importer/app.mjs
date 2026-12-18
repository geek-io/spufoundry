import { SYSTEM_ID } from "../config.mjs";
import { ITEM_TYPES, LAYOUTS, parseText, isJSON } from "./parse.mjs";
import { openPDF, extractPDF } from "./pdf-reader.mjs";
import { readEnhancements, ENHANCED_TYPES } from "../enhancement-reader.mjs";
import { looksLike as looksLikeAtG, BOOK as ATG_BOOK } from "./books/atg.mjs";
import { looksLike as looksLikeCurseborne, BOOK as CURSEBORNE_BOOK } from "./books/curseborne.mjs";
import { looksLike as looksLikeTWB, BOOK as TWB_BOOK } from "./books/twb.mjs";
import { looksLike as looksLikeCore, BOOK as CORE_BOOK } from "./books/core.mjs";

/** The books with a reader of their own, in the order they are tried. */
import { looksLike as looksLikeSteamWars, BOOK as SW_BOOK } from "./books/steamwars.mjs";
import { looksLike as looksLikeJadestorm, BOOK as JADESTORM_BOOK } from "./books/jadestorm.mjs";
import { looksLike as looksLikeMonsterKingdoms, BOOK as MK_BOOK } from "./books/monsterkingdoms.mjs";
const BOOKS = [["atg", looksLikeAtG, ATG_BOOK], ["curseborne", looksLikeCurseborne, CURSEBORNE_BOOK], ["twb", looksLikeTWB, TWB_BOOK], ["core", looksLikeCore, CORE_BOOK],
  ["sw", looksLikeSteamWars, SW_BOOK], ["jadestorm", looksLikeJadestorm, JADESTORM_BOOK], ["mk", looksLikeMonsterKingdoms, MK_BOOK]];
import { makeRow, validateRow, resolveEmbedded, markExisting, runImport, rowsToJSON, destinationChoices, folderPath } from "./service.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/**
 * Import items and antagonists from text, JSON or a PDF. Nothing is created until the preview has been
 * checked: every entry can be renamed, given another type, or left out first.
 */
export class SPUImporter extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "spu-importer",
    classes: ["spu", "spu-importer"],
    window: { title: "SPU.Importer.title", icon: "fa-solid fa-file-import", resizable: true },
    position: { width: 860, height: 820 },
    actions: {
      preview: SPUImporter.#onPreview,
      create: SPUImporter.#onCreate,
      json: SPUImporter.#onJSON,
      clear: SPUImporter.#onClear,
      cancel: SPUImporter.#onCancel,
      all: SPUImporter.#onAll
    }
  };

  static PARTS = { main: { template: `systems/${SYSTEM_ID}/templates/apps/importer.hbs`, scrollable: [""] } };

  /** Open the one importer window. */
  static open() {
    if ( !game.user.isGM ) return ui.notifications.warn("SPU.Importer.gmOnly", { localize: true });
    this.instance ??= new this();
    return this.instance.render({ force: true });
  }

  state = {
    text: "", book: "", layout: "auto", kind: "auto", headings: "auto", tricks: true, sections: true, byType: true,
    pages: "", offset: "auto", columns: "auto", Item: "newpack", Actor: "newpack", JournalEntry: "newpack"
  };
  /** The PDF last loaded, kept open so other pages can be read without loading the file again. */
  #pdf = null;
  #pdfName = "";
  rows = null;
  notes = [];
  error = "";
  notice = "";
  busy = false;
  progress = "";
  #abort = null;

  get destinations() { return { Item: this.state.Item, Actor: this.state.Actor, JournalEntry: this.state.JournalEntry }; }

  async _prepareContext() {
    const s = this.state;
    const pick = (list, value) => list.map(([v, label]) => ({ value: v, label: game.i18n.localize(label), selected: v === value }));
    const typeChoices = ITEM_TYPES.map(t => [t, `TYPES.Item.${t}`]);
    // A page can be made an item, and an item a page of the journal, by choosing another type.
    const rowChoices = [...typeChoices, ["page", "SPU.Importer.pageType"]];
    const rows = this.rows?.map(r => ({
      ...r,
      actor: r.kind === "Actor",
      types: pick(rowChoices, r.kind === "Page" ? "page" : r.type),
      typeLabel: game.i18n.localize(r.kind === "Page" ? "SPU.Importer.pageType" : `TYPES.${r.kind}.${r.type}`),
      statusLabel: game.i18n.localize(`SPU.Importer.status.${r.errors.length ? "invalid" : r.status}`),
      statusClass: r.errors.length ? "invalid" : r.status,
      summary: this.#summary(r),
      folderLabel: s.byType ? folderPath(r).join(" › ") : "",
      description: SPUImporter.#safe(r.kind === "Actor" ? r.system.notes : r.system.description),
      itemNames: r.items.map(i => ({ name: i.name, type: game.i18n.localize(`TYPES.Item.${i.type}`), filled: Boolean(i.system?.description) }))
    }));
    const ready = rows?.filter(r => r.include && !r.errors.length && (r.status === "new")).length ?? 0;
    return {
      ...s, rows, notes: this.notes, error: this.error, notice: this.notice, busy: this.busy, progress: this.progress,
      kinds: pick([["auto", "SPU.Importer.kind.auto"], ["antagonist", "SPU.Importer.kind.antagonist"], ...typeChoices], s.kind),
      layouts: pick(LAYOUTS.map(l => [l, `SPU.Importer.layout.${l}`]), s.layout),
      pdfName: this.#pdfName, pdfPages: this.#pdf?.total ?? 0,
      headingModes: pick([["auto", "SPU.Importer.headings.auto"], ["short", "SPU.Importer.headings.short"], ["hash", "SPU.Importer.headings.hash"]], s.headings),
      columnModes: pick([["auto", "SPU.Importer.columns.auto"], ["single", "SPU.Importer.columns.single"], ["two", "SPU.Importer.columns.two"]], s.columns),
      itemDestinations: this.#grouped(destinationChoices("Item", s.Item)),
      actorDestinations: this.#grouped(destinationChoices("Actor", s.Actor)),
      journalDestinations: this.#grouped(destinationChoices("JournalEntry", s.JournalEntry)),
      count: rows?.length ?? 0, ready,
      canCreate: !this.busy && (ready > 0),
      createLabel: game.i18n.format("SPU.Importer.create", { count: ready })
    };
  }

  /** Rules text for the preview, with anything unsafe from an imported file removed. */
  static #safe(html) {
    if ( !html ) return "";
    if ( foundry.utils.cleanHTML ) return foundry.utils.cleanHTML(String(html));
    const div = document.createElement("div");
    div.textContent = String(html).replace(/<[^>]+>/g, " ");
    return div.innerHTML;
  }

  /** Read the options and the text box as they are on screen right now. */
  #capture() {
    for ( const el of this.element?.querySelectorAll("[data-field]") ?? [] ) this.state[el.dataset.field] = SPUImporter.#value(el);
  }

  static #value(el) {
    if ( el.type === "checkbox" ) return el.checked;
    if ( el.type === "number" ) return Number(el.value) || 0;
    return el.value;
  }

  /** The offset as the PDF reader wants it: "auto" or a number. */
  get #offset() {
    const v = String(this.state.offset ?? "").trim();
    return (!v || /^auto$/i.test(v)) ? "auto" : (Number(v) || 0);
  }

  /** Split choices into the plain ones and named groups for <optgroup>. */
  #grouped(choices) {
    const groups = new Map();
    for ( const c of choices.filter(c => c.group) ) groups.set(c.group, [...(groups.get(c.group) ?? []), c]);
    return { plain: choices.filter(c => !c.group), groups: [...groups].map(([label, options]) => ({ label, options })) };
  }

  /** The short line of facts shown beside a row. */
  #summary(row) {
    const s = row.system;
    if ( row.kind === "Page" ) return "";
    if ( row.type === "character" ) {
      const a = s.attributes ?? {};
      const arena = keys => keys.map(k => a[k]?.value ?? "?").join("");
      return [s.concept, `${arena(["intellect", "cunning", "resolve"])}/${arena(["might", "dexterity", "stamina"])}/${arena(["presence", "manipulation", "composure"])}`, game.i18n.localize(`SPU.Game.${s.game}`)].filter(Boolean).join(" · ");
    }
    if ( row.kind === "Actor" ) {
      const p = s.pools ?? {};
      return [`${p.primary?.value ?? "?"}/${p.secondary?.value ?? "?"}/${p.desperation?.value ?? "?"}`, `Def ${s.defense?.value ?? "?"}`, `Inj ${s.injuries?.max ?? "?"}`, s.role].filter(Boolean).join(" · ");
    }
    // The Enhancements its text gives, as they will be set up on the item.
    const gives = ENHANCED_TYPES.includes(row.type) && !s.enhancements?.length ? readEnhancements(s.description).map(e => `+${e.value}${e.stacking ? ` ${game.i18n.localize("SPU.Importer.stacks")}` : ""}`) : [];
    return [...Object.entries(s).filter(([k, v]) => !["description", "source", "enhancements"].includes(k) && (v !== "") && (v !== null) && (v !== false))
      .map(([k, v]) => `${k}: ${String(v).length > 60 ? `${String(v).slice(0, 60)}…` : v}`),
      ...(gives.length ? [`${game.i18n.localize("SPU.Item.enhancements")}: ${gives.join(", ")}`] : [])].join(" · ");
  }

  _onRender(context, options) {
    super._onRender(context, options);
    const root = this.element;
    for ( const field of root.querySelectorAll("[data-field]") ) {
      field.addEventListener("change", async event => {
        const el = event.currentTarget;
        const key = el.dataset.field;
        this.state[key] = SPUImporter.#value(el);
        // Other pages, columns or numbering of the PDF already loaded: read it again.
        if ( this.#pdf && ["pages", "columns", "offset"].includes(key) && !this.busy ) return this.#readPDF();
        // A new destination or book changes what counts as already imported.
        if ( this.rows && ["Item", "Actor", "JournalEntry", "book"].includes(key) ) {
          for ( const r of this.rows ) validateRow(r, this.state.book);
          await markExisting(this.rows, this.state.book, this.destinations);
          this.render();
        }
      });
    }
    for ( const field of root.querySelectorAll("[data-row]") ) {
      field.addEventListener("change", async event => {
        const el = event.currentTarget;
        const row = this.rows?.[Number(el.dataset.row)];
        if ( !row ) return;
        const prop = el.dataset.prop;
        if ( prop === "include" ) row.include = el.checked;
        else if ( prop === "name" ) row.name = el.value;
        else if ( prop === "page" ) row.page = el.value.trim();
        else if ( (prop === "type") && (row.kind !== "Actor") ) {
          if ( el.value === "page" ) { row.kind = "Page"; row.type = "text"; }
          else { row.kind = "Item"; row.type = el.value; }
        }
        validateRow(row, this.state.book);
        await markExisting(this.rows, this.state.book, this.destinations);
        this.render();
      });
    }
    root.querySelector("input[type=file]")?.addEventListener("change", event => this.#loadFile(event.currentTarget.files[0]));
    // A file can also be dropped anywhere on the window.
    if ( this._dropTarget !== root ) {
      this._dropTarget = root;
      root.addEventListener("dragover", event => { if ( event.dataTransfer?.types?.includes("Files") ) event.preventDefault(); });
      root.addEventListener("drop", event => {
        const file = event.dataTransfer?.files?.[0];
        if ( !file ) return;
        event.preventDefault();
        this.#loadFile(file);
      });
    }
  }

  #setProgress(message) {
    this.progress = message;
    const node = this.element?.querySelector(".importer-progress");
    if ( node ) node.textContent = message;
  }

  /** Read a dropped or chosen file into the text box. */
  async #loadFile(file) {
    if ( !file || this.busy ) return;
    this.#capture();
    const pdf = /\.pdf$/i.test(file.name) || (file.type === "application/pdf");
    this.busy = true;
    this.error = this.notice = "";
    this.rows = null;
    this.notes = [];
    this.#abort = new AbortController();
    this.progress = game.i18n.localize("SPU.Importer.loading");
    await this.render();
    try {
      await this.#closePDF();
      if ( pdf ) {
        this.#pdf = await openPDF(new Uint8Array(await file.arrayBuffer()));
        this.#pdfName = file.name;
        await this.#extract();
      }
      else {
        if ( file.size > 20 * 1024 * 1024 ) throw new Error(game.i18n.localize("SPU.Importer.tooBig"));
        this.state.text = await file.text();
      }
      if ( !this.state.book ) this.state.book = this.#bookName(file.name);
    }
    catch (err) {
      console.error(err);
      this.error = err.message;
    }
    finally {
      this.busy = false;
      this.progress = "";
      this.#abort = null;
      await this.render();
    }
  }

  /** Read the chosen pages of the open PDF into the text box. */
  async #extract() {
    const result = await extractPDF(this.#pdf, {
      pages: this.state.pages, columns: this.state.columns, offset: this.#offset,
      signal: this.#abort?.signal, onProgress: message => this.#setProgress(message)
    });
    this.state.text = result.text;
    this.notes = result.warnings;
    const offset = (this.#offset === "auto") ? game.i18n.format("SPU.Importer.offsetFound", { n: result.offset < 0 ? `− ${-result.offset}` : `+ ${result.offset}` }) : "";
    this.notice = `${game.i18n.format("SPU.Importer.pdfRead", { pages: result.pages.length, total: result.total })} ${offset}`.trim();
  }

  /** Read the open PDF again after its pages, columns or numbering changed. */
  async #readPDF() {
    this.busy = true;
    this.error = "";
    this.rows = null;
    this.#abort = new AbortController();
    this.progress = game.i18n.localize("SPU.Importer.loading");
    await this.render();
    try { await this.#extract(); }
    catch (err) { console.error(err); this.error = err.message; }
    finally {
      this.busy = false;
      this.progress = "";
      this.#abort = null;
      await this.render();
    }
  }

  async #closePDF() {
    const pdf = this.#pdf;
    this.#pdf = null;
    this.#pdfName = "";
    await pdf?.close();
  }

  /** A book name from the file name, or the book's own title when the text is recognised. */
  #bookName(fileName) {
    const layout = this.state.layout;
    let known = BOOKS.find(([key]) => layout === key);
    // Another book of a game the importer knows (a Player's Guide, a collection of antagonists) is not that
    // game's rulebook: only the book its reader was written for takes the rulebook's name.
    if ( !known && (layout === "auto") ) {
      const guess = BOOKS.find(([, looksLike]) => looksLike(this.state.text));
      if ( guess && (parseText(this.state.text, this.#options()).layout === guess[0]) ) known = guess;
    }
    if ( known ) return known[2];
    return fileName.replace(/\.[^.]+$/, "").replace(/^[0-9a-f]{8}-(?=\D)/, "").replace(/([A-Za-z])_s(?=_|$)/g, "$1’s").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
  }

  /** The reading options as the form has them. */
  #options() {
    const s = this.state;
    const stats = /^\W*Primary Pool\s*:/im.test(s.text);
    const antagonists = (s.kind === "antagonist") || ((s.kind === "auto") && stats);
    return {
      mode: antagonists ? "antagonist" : "", type: ITEM_TYPES.includes(s.kind) ? s.kind : "auto", forced: s.kind !== "auto",
      headings: s.headings, tricks: s.tricks, sections: s.sections, book: s.book, layout: s.layout
    };
  }

  /** @override */
  async _onClose(options) {
    await this.#closePDF();
    return super._onClose(options);
  }

  static async #onPreview() {
    if ( this.busy ) return;
    this.#capture();
    const s = this.state;
    this.error = this.notice = "";
    this.rows = null;
    this.notes = [];
    try {
      const stats = /^\W*Primary Pool\s*:/im.test(s.text);
      const parsed = parseText(s.text, this.#options());
      this.notes = [...parsed.warnings];
      // Only the plain reader takes a text with stat blocks as nothing but antagonists.
      if ( (s.kind === "auto") && stats && !isJSON(s.text) && !parsed.layout ) this.notes.unshift(game.i18n.localize("SPU.Importer.autoStats"));
      const rows = parsed.entries.map(makeRow);
      // Entries written with their own "# book:" line keep that book as their source.
      parsed.entries.forEach((e, i) => { if ( e.book && !rows[i].system.source ) rows[i].system.source = [e.book, e.page ? `p.${e.page}` : ""].filter(Boolean).join(", "); });
      await resolveEmbedded(rows);
      for ( const r of rows ) validateRow(r, s.book);
      await markExisting(rows, s.book, this.destinations);
      for ( const r of rows ) if ( r.status !== "new" ) r.include = false;
      this.rows = rows;
      if ( !rows.length ) this.error = game.i18n.localize("SPU.Importer.nothing");
    }
    catch (err) {
      console.error(err);
      this.error = err.message;
    }
    await this.render();
  }

  static async #onCreate() {
    if ( this.busy || !this.rows ) return;
    const rows = this.rows.filter(r => r.include && !r.errors.length && (r.status === "new"));
    if ( !rows.length ) return;
    this.busy = true;
    this.error = this.notice = "";
    this.progress = game.i18n.localize("SPU.Importer.creating");
    await this.render();
    try {
      const result = await runImport(rows, this.state.book, this.destinations, message => this.#setProgress(message), { byType: this.state.byType });
      this.notice = game.i18n.format("SPU.Importer.done", { created: result.created, skipped: result.skipped, failed: result.failed.length })
        + (result.moved ? ` ${game.i18n.format("SPU.Importer.moved", { n: result.moved })}` : "")
        + (result.linked ? ` ${game.i18n.format("SPU.Importer.linked", { count: result.linked })}` : "");
      this.notes = result.failed.map(f => `${f.name}: ${f.error}`);
      for ( const r of this.rows ) validateRow(r, this.state.book);
      await markExisting(this.rows, this.state.book, this.destinations);
      for ( const r of this.rows ) if ( r.status !== "new" ) r.include = false;
    }
    catch (err) {
      console.error(err);
      this.error = err.message;
    }
    finally {
      this.busy = false;
      this.progress = "";
      await this.render();
    }
  }

  /** Put the previewed entries into the text box as JSON, to correct by hand and preview again. */
  static async #onJSON() {
    if ( this.busy || !this.rows?.length ) return;
    this.state.text = rowsToJSON(this.rows);
    this.rows = null;
    this.notes = [];
    this.notice = game.i18n.localize("SPU.Importer.jsonReady");
    await this.render();
  }

  static async #onClear() {
    if ( this.busy ) return;
    await this.#closePDF();
    Object.assign(this.state, { text: "", book: "", pages: "" });
    this.rows = null;
    this.notes = [];
    this.error = this.notice = "";
    await this.render();
  }

  static #onCancel() { this.#abort?.abort(); }

  /** Tick or untick every entry that can still be imported. */
  static async #onAll(event, target) {
    if ( !this.rows ) return;
    const on = target.dataset.value === "on";
    for ( const r of this.rows ) r.include = on && !r.errors.length && (r.status === "new");
    await this.render();
  }
}

/** Add the Import button to a sidebar tab (Items, Actors, Compendium Packs). */
export function addImporterButton(app, element) {
  if ( !game.user.isGM ) return;
  const root = element instanceof HTMLElement ? element : element?.[0];
  if ( !root || root.querySelector(".spu-import-button") ) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "spu-import-button";
  button.innerHTML = `<i class="fa-solid fa-file-import" inert></i> <span>${game.i18n.localize("SPU.Importer.button")}</span>`;
  button.addEventListener("click", () => SPUImporter.open());
  const host = root.querySelector(".header-actions") ?? root.querySelector(".directory-header");
  host?.append(button);
}
