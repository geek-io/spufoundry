import { SYSTEM_ID } from "../config.mjs";
import { ITEM_TYPES } from "./parse.mjs";

/**
 * Turn parsed entries into Foundry documents: check them against the data models, look up the rules text of
 * an antagonist's Qualities and Powers, skip what was imported before, and create the rest.
 */

const slug = text => String(text ?? "").slugify({ strict: true });
// "Natural Weapon 2 (claws)" and "Barrier ×2" are the Natural Weapon and Barrier entries.
const baseName = name => String(name).replace(/\s*(\(|[×x]\s*\d).*$/, "").replace(/\s+\d+$/, "").trim();
const documentClass = kind => CONFIG[kind].documentClass;

/** The identity an imported document keeps, so importing the same book twice does not duplicate it. */
export const importId = (book, type, name) => `${slug(book) || "import"}.${type}.${slug(name)}`;

/** Keep only the fields the data model has; report the others. */
function cleanSystem(kind, type, system, warnings) {
  const model = CONFIG[kind].dataModels[type];
  if ( !model ) throw new Error(`This system has no ${kind} type "${type}".`);
  const out = {};
  for ( const [key, value] of Object.entries(system ?? {}) ) {
    if ( key in model.schema.fields ) out[key] = value;
    else warnings.push(`Left out "${key}": ${type} has no such field.`);
  }
  return out;
}

/** One preview row for one parsed entry. */
export function makeRow(entry, index) {
  const actor = entry.kind === "antagonist";
  return {
    index, include: true, kind: actor ? "Actor" : "Item", type: actor ? "antagonist" : entry.type,
    name: entry.name ?? "", page: entry.page ?? "", img: entry.img, system: foundry.utils.deepClone(entry.system ?? {}),
    items: foundry.utils.deepClone(entry.items ?? []), warnings: [], errors: [], status: "new"
  };
}

/** Build the document data for a row. */
export function rowData(row, book) {
  const warnings = [];
  const source = [book, row.page ? `p.${row.page}` : ""].filter(Boolean).join(", ");
  const system = cleanSystem(row.kind, row.type, row.system, warnings);
  if ( !system.source ) system.source = source;
  const data = { name: row.name.trim(), type: row.type, system, flags: { [SYSTEM_ID]: { importId: importId(book, row.type, row.name) } } };
  if ( row.img ) data.img = row.img;
  if ( row.kind === "Actor" ) {
    data.items = row.items.filter(i => ITEM_TYPES.includes(i.type) && i.name).map(i => {
      const child = { name: i.name, type: i.type, system: cleanSystem("Item", i.type, i.system, warnings) };
      if ( !child.system.source ) child.system.source = source;
      if ( i.img ) child.img = i.img;
      return child;
    });
  }
  return { data, warnings };
}

/** Check a row against the installed data models. Fills row.errors and row.warnings. */
export function validateRow(row, book) {
  row.errors = [];
  row.warnings = row.warnings.filter(w => w.keep);
  try {
    if ( !row.name.trim() ) throw new Error("It has no name.");
    const { data, warnings } = rowData(row, book);
    row.warnings.push(...warnings.map(text => ({ text })));
    new (documentClass(row.kind))(foundry.utils.deepClone(data), { strict: true });
  }
  catch (err) { row.errors.push(String(err.message ?? err).split("\n").map(s => s.trim()).filter(Boolean).join(" ")); }
  return row;
}

/**
 * Give an antagonist's Qualities and Powers their rules text when the stat block only names them:
 * from this import, then from the world's items, then from the Item compendiums.
 */
export async function resolveEmbedded(rows) {
  const key = (type, name) => `${type}:${slug(baseName(name))}`;
  const batch = new Map();
  for ( const row of rows ) if ( (row.kind === "Item") && row.system.description ) batch.set(key(row.type, row.name), row.system);
  const world = new Map();
  for ( const item of game.items ) if ( item.system.description ) world.set(key(item.type, item.name), item);
  const packed = new Map();
  for ( const pack of game.packs ) {
    if ( pack.documentName !== "Item" ) continue;
    for ( const entry of await pack.getIndex() ) {
      const k = key(entry.type, entry.name);
      if ( !packed.has(k) ) packed.set(k, { pack, id: entry._id });
    }
  }
  for ( const row of rows ) {
    if ( row.kind !== "Actor" ) continue;
    row.warnings = row.warnings.filter(w => !w.keep);
    const missing = [];
    for ( const item of row.items ) {
      if ( item.system?.description ) continue;
      const k = key(item.type, item.name);
      let found = batch.get(k) ?? world.get(k)?.toObject().system;
      if ( !found && packed.has(k) ) {
        const { pack, id } = packed.get(k);
        found = (await pack.getDocument(id))?.toObject().system;
      }
      if ( found ) {
        const { source, ...rest } = foundry.utils.deepClone(found);
        item.system = { ...rest, ...Object.fromEntries(Object.entries(item.system ?? {}).filter(([, v]) => v)), ...(source ? { source } : {}) };
      }
      else missing.push(item.name);
    }
    if ( missing.length ) row.warnings.push({ keep: true, text: `No rules text found for: ${missing.join("; ")}. They are added by name only. Import their entries first to fill them in.` });
  }
}

/** The label of the compendium made for a book's items or antagonists. */
export const bookPackLabel = (kind, book) => `${book || game.i18n.localize("SPU.Importer.untitled")}: ${game.i18n.localize(kind === "Actor" ? "SPU.Importer.packActors" : "SPU.Importer.packItems")}`;

/** Where documents of one kind go: a world folder, the world's top level, or a compendium. */
async function destination(kind, choice, book, { create = false } = {}) {
  if ( choice === "newpack" ) {
    // A compendium of the world named after the book, made the first time something goes into it.
    const label = bookPackLabel(kind, book);
    let pack = game.packs.find(p => (p.documentName === kind) && (p.metadata.packageType === "world") && (p.metadata.label === label));
    if ( !pack && !create ) return { pack: null, folder: null, none: true };
    if ( !pack ) {
      const Collection = foundry.documents.collections.CompendiumCollection;
      const name = `spu-${label.slugify({ strict: true })}`.slice(0, 60);
      pack = await Collection.createCompendium({ label, name, type: kind });
    }
    if ( pack.locked ) throw new Error(`The compendium "${pack.title}" is locked. Unlock it first.`);
    return { pack, folder: null };
  }
  if ( choice?.startsWith("pack:") ) {
    const pack = game.packs.get(choice.slice(5));
    if ( !pack ) throw new Error("That compendium is no longer there.");
    if ( pack.locked ) throw new Error(`The compendium "${pack.title}" is locked. Unlock it first.`);
    return { pack, folder: null };
  }
  if ( choice?.startsWith("folder:") ) return { folder: game.folders.get(choice.slice(7))?.id ?? null };
  if ( (choice === "book") && book ) {
    let folder = game.folders.find(f => (f.type === kind) && (f.name === book) && !f.folder);
    if ( !folder && create ) folder = await Folder.create({ name: book, type: kind });
    return { folder: folder?.id ?? null };
  }
  return { folder: null };
}

/** The import ids already present where documents of this kind would go. */
async function existingIds(kind, target) {
  if ( target.none ) return new Set();
  if ( target.pack ) {
    const index = await target.pack.getIndex({ fields: [`flags.${SYSTEM_ID}.importId`] });
    return new Set(index.map(e => e.flags?.[SYSTEM_ID]?.importId).filter(Boolean));
  }
  return new Set(game.collections.get(kind).map(d => d.getFlag(SYSTEM_ID, "importId")).filter(Boolean));
}

/** Mark the rows that were imported before. */
export async function markExisting(rows, book, destinations) {
  for ( const kind of ["Item", "Actor"] ) {
    const mine = rows.filter(r => r.kind === kind);
    if ( !mine.length ) continue;
    let ids = new Set();
    try { ids = await existingIds(kind, await destination(kind, destinations[kind], book)); }
    catch (err) { for ( const r of mine ) r.errors.push(err.message); }
    const seen = new Set();
    for ( const r of mine ) {
      const id = importId(book, r.type, r.name);
      r.status = ids.has(id) ? "exists" : (seen.has(id) ? "duplicate" : "new");
      seen.add(id);
    }
  }
}

/** The folder a row's type is filed under: "Edges", "Theses", "Weapons", "Antagonists"… */
export function typeFolderName(row) {
  const loc = k => game.i18n.localize(k);
  if ( row.kind === "Actor" ) return loc(`SPU.Importer.folders.${row.type}`);
  // Theses and Syntheses are kept as Edges, and equipment is easier to find by what it is.
  if ( (row.type === "edge") && ["thesis", "synthesis"].includes(row.system?.kind) ) return loc(`SPU.Importer.folders.${row.system.kind}`);
  if ( (row.type === "equipment") && ["weapon", "armor", "vehicle"].includes(row.system?.kind) ) return loc(`SPU.Importer.folders.${row.system.kind}`);
  return loc(`SPU.Importer.folders.${row.type}`);
}

/**
 * Find or make the folder for each type among the rows, inside the place they are going: a world folder, the
 * world's top level, or a compendium. Returns a function giving a row's folder id.
 */
async function typeFolders(kind, target, rows) {
  const parent = target.pack ? null : (target.folder ?? null);
  // A world folder can only be nested so deep; past that, everything stays in the folder chosen.
  const depth = f => (f ? 1 + depth(f.folder) : 0);
  if ( !target.pack && (depth(game.folders.get(parent)) >= CONST.FOLDER_MAX_DEPTH) ) return () => parent;
  const existing = target.pack ? target.pack.folders : game.folders;
  const options = target.pack ? { pack: target.pack.collection } : {};
  const ids = new Map();
  for ( const name of new Set(rows.map(typeFolderName)) ) {
    let folder = existing.find(f => (f.type === kind) && (f.name === name) && ((f.folder?.id ?? null) === parent));
    try { folder ??= await Folder.create({ name, type: kind, folder: parent, sorting: "a" }, options); }
    catch (err) { console.warn(`Storypath Ultra | Could not make the folder "${name}"`, err); }
    ids.set(name, folder?.id ?? parent);
  }
  return row => ids.get(typeFolderName(row)) ?? parent;
}

/** Create the included rows. Returns {created, skipped, failed: [{name, error}]}. */
export async function runImport(rows, book, destinations, onProgress = () => {}, { byType = true } = {}) {
  const result = { created: 0, skipped: 0, failed: [] };
  for ( const kind of ["Item", "Actor"] ) {
    const mine = rows.filter(r => (r.kind === kind) && r.include);
    if ( !mine.length ) continue;
    const target = await destination(kind, destinations[kind], book, { create: true });
    const ids = await existingIds(kind, target);
    const cls = documentClass(kind);
    const options = target.pack ? { pack: target.pack.collection } : {};
    const queue = [];
    const fresh = [];
    for ( const row of mine ) {
      const { data } = rowData(row, book);
      const id = data.flags[SYSTEM_ID].importId;
      if ( ids.has(id) ) { result.skipped++; continue; }
      ids.add(id);
      if ( !target.pack ) data.folder = target.folder;
      queue.push(data);
      fresh.push(row);
    }
    // One folder for each type, so a whole book does not land in a single list.
    if ( byType && fresh.length ) {
      onProgress(game.i18n.localize("SPU.Importer.makingFolders"));
      const folderOf = await typeFolders(kind, target, fresh);
      queue.forEach((data, n) => { const id = folderOf(fresh[n]); if ( id ) data.folder = id; });
    }
    for ( let i = 0; i < queue.length; i += 25 ) {
      const chunk = queue.slice(i, i + 25);
      onProgress(`Creating ${kind === "Actor" ? "antagonists" : "items"}: ${Math.min(i + 25, queue.length)} of ${queue.length}…`);
      try { result.created += (await cls.createDocuments(chunk, options)).length; }
      catch (chunkError) {
        // One bad entry must not lose the rest: try them one at a time.
        for ( const data of chunk ) {
          try { await cls.create(data, options); result.created++; }
          catch (err) { result.failed.push({ name: data.name, error: err.message }); }
        }
      }
    }
  }
  return result;
}

/** The rows as JSON this importer reads back in. */
export function rowsToJSON(rows) {
  const out = { items: [], actors: [] };
  for ( const r of rows ) {
    const doc = { name: r.name, type: r.type, page: r.page, system: r.system };
    if ( r.kind === "Actor" ) out.actors.push({ ...doc, items: r.items });
    else out.items.push(doc);
  }
  return JSON.stringify(out, null, 2);
}

/** The choices for where documents of one kind can go. */
export function destinationChoices(kind, selected) {
  const out = [
    { value: "newpack", label: game.i18n.localize("SPU.Importer.dest.newpack") },
    { value: "book", label: game.i18n.localize("SPU.Importer.dest.book") },
    { value: "root", label: game.i18n.localize("SPU.Importer.dest.root") }
  ];
  const depth = f => (f.folder ? depth(f.folder) + 1 : 0);
  const path = f => (f.folder ? `${path(f.folder)}/` : "") + f.name;
  for ( const f of game.folders.filter(x => x.type === kind).sort((a, b) => path(a).localeCompare(path(b))) ) {
    out.push({ value: `folder:${f.id}`, label: `${"— ".repeat(depth(f))}${f.name}`, group: game.i18n.localize("SPU.Importer.dest.folders") });
  }
  for ( const pack of game.packs ) {
    if ( (pack.documentName !== kind) || pack.locked ) continue;
    out.push({ value: `pack:${pack.collection}`, label: pack.title, group: game.i18n.localize("SPU.Importer.dest.packs") });
  }
  return out.map(o => ({ ...o, selected: o.value === selected }));
}
