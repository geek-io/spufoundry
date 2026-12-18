import { SYSTEM_ID } from "../config.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ItemSheetV2 } = foundry.applications.sheets;

export class SPUItemSheet extends HandlebarsApplicationMixin(ItemSheetV2) {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["spu", "sheet", "item"],
    position: { width: 520, height: 560 },
    window: { resizable: true },
    form: { submitOnChange: true },
    actions: { enhancementAdd: SPUItemSheet.#onEnhancementAdd, enhancementDelete: SPUItemSheet.#onEnhancementDelete,
      requireOpen: SPUItemSheet.#onRequireOpen, requireDelete: SPUItemSheet.#onRequireDelete }
  };

  /** @override */
  static PARTS = {
    body: { template: `systems/${SYSTEM_ID}/templates/item/item.hbs`, scrollable: [""] }
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const item = this.document;
    const fields = item.system.schema.fields;
    // Every field except the description is shown in schema order.
    const hidden = item.system.constructor.hiddenFields?.(item.system) ?? [];
    // Lists of rows, such as the Enhancements, have their own part of the sheet.
    for ( const k of Object.keys(fields) ) if ( fields[k] instanceof foundry.data.fields.ArrayField ) hidden.push(k);
    const html = Object.keys(fields).filter(k => (k !== "description") && !hidden.includes(k) && (fields[k] instanceof foundry.data.fields.HTMLField));
    const extraHTML = [];
    for ( const k of html ) extraHTML.push({
      field: fields[k], name: `system.${k}`, value: item.system[k], label: game.i18n.localize(fields[k].label),
      enriched: await foundry.applications.ux.TextEditor.implementation.enrichHTML(item.system[k] ?? "", { secrets: item.isOwner, relativeTo: item })
    });
    const row = k => ({
      field: fields[k],
      name: `system.${k}`,
      value: (item.system[k] instanceof Set) ? Array.from(item.system[k]) : item.system[k],
      checkboxes: fields[k] instanceof foundry.data.fields.SetField
    });
    // Some fields read best after the description, such as a spell's advancements.
    const after = (item.system.constructor.AFTER ?? []).filter(k => (k in fields) && !hidden.includes(k));
    const details = Object.keys(fields).filter(k => (k !== "description") && !hidden.includes(k) && !html.includes(k) && !after.includes(k)).map(row);
    const afterDetails = after.map(row);
    return Object.assign(context, {
      item,
      system: item.system,
      // The World Below's Theses and Syntheses are kept as Edges; call them by their own names.
      typeLabel: ((item.type === "edge") && (item.system.kind !== "edge")) ? game.i18n.localize(`SPU.EdgeKind.${item.system.kind}`) : game.i18n.localize(`TYPES.Item.${item.type}`),
      details,
      afterDetails,
      afterLabel: game.i18n.localize(item.type === "spell" ? "SPU.Item.spell.advancements" : "SPU.Item.more"),
      extraHTML,
      descriptionField: fields.description,
      enrichedDescription: await foundry.applications.ux.TextEditor.implementation.enrichHTML(item.system.description ?? "", {
        secrets: item.isOwner, relativeTo: item
      }),
      hasEnhancements: "enhancements" in fields,
      // What it needs, as links: dropped here by hand, or made by the importer from the printed prerequisites.
      hasRequires: "requires" in fields,
      requires: (item.system.requires ?? []).map((r, index) => ({ ...r, index, dots: "•".repeat(r.rating ?? 0) })),
      enhancements: (item.system.enhancements ?? []).map((e, index) => ({ ...e, index })),
      editable: this.isEditable
    });
  }

  /** @override */
  _processFormData(event, form, formData) {
    const data = super._processFormData(event, form, formData);
    // Rows arrive as {0: {...}, 1: {...}}; an array must be saved whole.
    const rows = data.system?.enhancements;
    if ( rows && !Array.isArray(rows) ) data.system.enhancements = Object.values(rows);
    return data;
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    const box = this.element.querySelector(".spu-requires");
    if ( !box || !this.isEditable ) return;
    box.addEventListener("dragover", event => event.preventDefault());
    box.addEventListener("drop", event => this.#onRequireDrop(event));
  }

  /** An Item dropped on the box becomes one of the things this item needs. */
  async #onRequireDrop(event) {
    event.preventDefault();
    event.stopPropagation();
    let data;
    try { data = JSON.parse(event.dataTransfer.getData("text/plain")); } catch { return; }
    if ( (data?.type !== "Item") || !data.uuid || (data.uuid === this.document.uuid) ) return;
    const other = await fromUuid(data.uuid);
    if ( !other ) return;
    const rows = this.document.system.toObject().requires ?? [];
    const same = rows.findIndex(r => (r.uuid === other.uuid) || (!r.uuid && (r.name.toLowerCase() === other.name.toLowerCase())));
    const row = { uuid: other.uuid, name: other.name, rating: same >= 0 ? rows[same].rating : 0 };
    if ( same >= 0 ) rows[same] = row; else rows.push(row);
    await this.document.update({ "system.requires": rows });
  }

  static async #onRequireOpen(event, target) {
    const other = await fromUuid(target.dataset.uuid);
    if ( other ) other.sheet.render({ force: true });
    else ui.notifications.warn(game.i18n.localize("SPU.CB.warn.gone"));
  }

  static async #onRequireDelete(event, target) {
    const rows = this.document.system.toObject().requires ?? [];
    rows.splice(Number(target.closest("[data-index]").dataset.index), 1);
    await this.document.update({ "system.requires": rows });
  }

  static async #onEnhancementAdd() {
    const rows = this.document.system.toObject().enhancements ?? [];
    rows.push({ label: "", value: 1, stacking: false, hint: "" });
    await this.document.update({ "system.enhancements": rows });
  }

  static async #onEnhancementDelete(event, target) {
    const rows = this.document.system.toObject().enhancements ?? [];
    rows.splice(Number(target.closest("[data-index]").dataset.index), 1);
    await this.document.update({ "system.enhancements": rows });
  }
}
