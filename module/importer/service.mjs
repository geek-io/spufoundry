import { SYSTEM_ID } from "../config.mjs";
import { ITEM_TYPES } from "./parse.mjs";
import { fillEnhancements } from "../enhancement-reader.mjs";
import { prerequisiteNames, normName, sameName } from "../prerequisites.mjs";
import { traitNames } from "../character-builder/rules.mjs";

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
  const actor = (entry.kind === "antagonist") || (entry.kind === "character");
  // Text that belongs to no entry becomes a page of the book's journal.
  const page = entry.kind === "page";
  return {
    index, include: true, kind: page ? "Page" : (actor ? "Actor" : "Item"), type: page ? "text" : (actor ? entry.kind : entry.type),
    name: entry.name ?? "", page: entry.page ?? "", img: entry.img, system: foundry.utils.deepClone(entry.system ?? {}),
    items: foundry.utils.deepClone(entry.items ?? []), warnings: [], errors: [], status: "new",
    // The book's own grouping, below the type's folder: ["Daemons", "Lesser Daemons"].
    folder: Array.isArray(entry.folder) ? [...entry.folder] : []
  };
}

/** Build the document data for a row. */
export function rowData(row, book) {
  const warnings = [];
  const source = [book, row.page ? `p.${row.page}` : ""].filter(Boolean).join(", ");
  const system = cleanSystem(row.kind, row.type, row.system, warnings);
  if ( !system.source && ("source" in CONFIG[row.kind].dataModels[row.type].schema.fields) ) system.source = source;
  // An Edge, spell, Path or other item whose text gives an Enhancement arrives with it set up for the roll window.
  if ( row.kind === "Item" ) fillEnhancements({ name: row.name.trim(), type: row.type, system });
  const data = { name: row.name.trim(), type: row.type, system, flags: { [SYSTEM_ID]: { importId: importId(book, row.type, row.name) } } };
  if ( row.folder?.length ) data.flags[SYSTEM_ID].folder = [...row.folder];
  if ( row.img ) data.img = row.img;
  if ( row.kind === "Actor" ) {
    data.items = row.items.filter(i => ITEM_TYPES.includes(i.type) && i.name).map(i => {
      const child = { name: i.name, type: i.type, system: cleanSystem("Item", i.type, i.system, warnings) };
      if ( !child.system.source ) child.system.source = source;
      if ( i.img ) child.img = i.img;
      fillEnhancements(child);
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
    if ( row.kind === "Page" ) return row;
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
export const bookPackLabel = (kind, book) => `${book || game.i18n.localize("SPU.Importer.untitled")}: ${game.i18n.localize({ Actor: "SPU.Importer.packActors", JournalEntry: "SPU.Importer.packJournal" }[kind] ?? "SPU.Importer.packItems")}`;

/** The one journal a book's loose text goes into, and where it stands if it was made before. */
export const journalId = book => `${slug(book) || "import"}.journal`;
async function findJournal(target, book) {
  const id = journalId(book);
  if ( !target || target.none ) return null;
  if ( target.pack ) {
    const index = await target.pack.getIndex({ fields: [`flags.${SYSTEM_ID}.importId`] });
    const found = index.find(e => e.flags?.[SYSTEM_ID]?.importId === id);
    return found ? target.pack.getDocument(found._id) : null;
  }
  return game.journal.find(j => j.getFlag(SYSTEM_ID, "importId") === id) ?? null;
}
const pageIds = journal => new Set((journal?.pages?.contents ?? []).map(p => p.flags?.[SYSTEM_ID]?.importId).filter(Boolean));

/**
 * Add the pages to the book's journal, making the journal the first time. Pages keep the book's order; a chapter
 * gets a title page of its own, with its sections one level below it in the journal's table of contents.
 */
async function importPages(rows, book, destinations, result, onProgress) {
  const pages = rows.filter(r => (r.kind === "Page") && r.include);
  if ( !pages.length ) return;
  onProgress(game.i18n.localize("SPU.Importer.makingJournal"));
  const target = await destination("JournalEntry", destinations.JournalEntry ?? "newpack", book, { create: true });
  let journal = await findJournal(target, book);
  const have = pageIds(journal);
  let sort = (journal?.pages?.contents ?? []).reduce((m, p) => Math.max(m, p.sort ?? 0), 0);
  const flag = id => ({ [SYSTEM_ID]: { importId: id } });
  const data = [];
  let chapter = null;
  let made = 0;
  for ( const row of pages ) {
    const id = importId(book, "page", row.name);
    if ( have.has(id) ) { result.skipped++; continue; }
    have.add(id);
    const title = row.folder?.[0] ?? "";
    const own = !title || (slug(title) === slug(row.name));
    if ( title && (title !== chapter) && !own ) {
      const chapterId = importId(book, "chapter", title);
      if ( !have.has(chapterId) ) { have.add(chapterId); data.push({ name: title, type: "text", title: { show: true, level: 1 }, text: { content: "", format: 1 }, sort: (sort += 1000), flags: flag(chapterId) }); }
    }
    chapter = title;
    const source = [book, row.page ? `p.${row.page}` : ""].filter(Boolean).join(", ");
    data.push({
      name: row.name.trim(), type: "text", title: { show: true, level: own ? 1 : 2 },
      text: { content: `${row.system?.description ?? ""}${source ? `<p><em>${source}</em></p>` : ""}`, format: 1 }, sort: (sort += 1000), flags: flag(id)
    });
    made++;
  }
  if ( !data.length ) return;
  const options = target.pack ? { pack: target.pack.collection } : {};
  try {
    if ( journal ) await journal.createEmbeddedDocuments("JournalEntryPage", data, options);
    else await CONFIG.JournalEntry.documentClass.create({ name: book || game.i18n.localize("SPU.Importer.untitled"), folder: target.pack ? null : (target.folder ?? null), pages: data, flags: flag(journalId(book)) }, options);
    result.created += made;
    result.pages = (result.pages ?? 0) + made;
  }
  catch (err) { result.failed.push({ name: book || "Journal", error: err.message }); }
}

/** Where documents of one kind go: a world folder, the world's top level, or a compendium. */
async function destination(kind, choice, book, { create = false } = {}) {
  if ( choice === "newpack" ) {
    // A compendium of the world named after the book, made the first time something goes into it.
    const label = bookPackLabel(kind, book);
    // Before characters could be imported, the compendium for a book's actors was named for its antagonists.
    const labels = new Set([label, (kind === "Actor") ? `${book || game.i18n.localize("SPU.Importer.untitled")}: ${game.i18n.localize("SPU.Importer.packActorsOld")}` : label]);
    let pack = game.packs.find(p => (p.documentName === kind) && (p.metadata.packageType === "world") && labels.has(p.metadata.label));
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

/** The documents imported before where documents of this kind would go: import id → {id, folder}. */
async function existingDocs(kind, target) {
  const out = new Map();
  if ( target.none ) return out;
  if ( target.pack ) {
    const index = await target.pack.getIndex({ fields: [`flags.${SYSTEM_ID}.importId`, "folder"] });
    for ( const e of index ) { const id = e.flags?.[SYSTEM_ID]?.importId; if ( id ) out.set(id, { id: e._id, folder: e.folder ?? null }); }
    return out;
  }
  for ( const d of game.collections.get(kind) ) { const id = d.getFlag(SYSTEM_ID, "importId"); if ( id ) out.set(id, { id: d.id, folder: d.folder?.id ?? null }); }
  return out;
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
  const pages = rows.filter(r => r.kind === "Page");
  if ( pages.length ) {
    let ids = new Set();
    try { ids = pageIds(await findJournal(await destination("JournalEntry", destinations.JournalEntry ?? "newpack", book), book)); }
    catch (err) { for ( const r of pages ) r.errors.push(err.message); }
    const seen = new Set();
    for ( const r of pages ) {
      const id = importId(book, "page", r.name);
      r.status = ids.has(id) ? "exists" : (seen.has(id) ? "duplicate" : "new");
      seen.add(id);
    }
  }
}

/** The folder a row's type is filed under: "Edges", "Theses", "Weapons", "Antagonists"… */
export function typeFolderName(row) {
  const loc = k => game.i18n.localize(k);
  if ( row.kind === "Page" ) return loc("SPU.Importer.folders.page");
  if ( row.kind === "Actor" ) return loc(`SPU.Importer.folders.${row.type}`);
  // Theses and Syntheses are kept as Edges, and equipment is easier to find by what it is.
  if ( (row.type === "edge") && ["thesis", "synthesis"].includes(row.system?.kind) ) return loc(`SPU.Importer.folders.${row.system.kind}`);
  if ( (row.type === "equipment") && ["weapon", "armor", "vehicle"].includes(row.system?.kind) ) return loc(`SPU.Importer.folders.${row.system.kind}`);
  return loc(`SPU.Importer.folders.${row.type}`);
}

/** The folders a row goes in, outermost first: its type, then the book's grouping ("Antagonists", "Daemons", "Sovereigns"). */
export function folderPath(row, { byBook = true } = {}) {
  return [typeFolderName(row), ...(byBook ? (row.folder ?? []) : [])].map(n => String(n ?? "").trim()).filter(Boolean);
}

/**
 * Find or make the folders for the rows, inside the place they are going: a world folder, the world's top level,
 * or a compendium. Folders nest only so deep (four in the world, three in a compendium): past that, the names
 * left are joined into the last folder ("Kingdom", "House: Dragonkin"). Returns a function giving a row's folder id.
 */
async function typeFolders(kind, target, rows) {
  const parent = target.pack ? null : (target.folder ?? null);
  const depth = f => (f ? 1 + depth(f.folder) : 0);
  const max = target.pack ? (CONST.FOLDER_MAX_DEPTH - 1) : CONST.FOLDER_MAX_DEPTH;
  const room = max - (target.pack ? 0 : depth(game.folders.get(parent)));
  if ( room <= 0 ) return () => parent;
  const fit = path => (path.length > room ? [...path.slice(0, room - 1), path.slice(room - 1).join(": ")] : path);
  const existing = target.pack ? target.pack.folders : game.folders;
  const options = target.pack ? { pack: target.pack.collection } : {};
  const ids = new Map();
  const key = path => path.join("\u0000");
  for ( const row of rows ) {
    const path = fit(folderPath(row));
    let under = parent;
    for ( let n = 0; n < path.length; n++ ) {
      const k = key(path.slice(0, n + 1));
      if ( ids.has(k) ) { under = ids.get(k); continue; }
      const name = path[n];
      let folder = existing.find(f => (f.type === kind) && (f.name === name) && ((f.folder?.id ?? null) === under));
      try { folder ??= await Folder.create({ name, type: kind, folder: under, sorting: "a" }, options); }
      catch (err) { console.warn(`Storypath Ultra | Could not make the folder "${name}"`, err); }
      // A folder that could not be made leaves the rest of the path in the one above it.
      if ( !folder ) break;
      ids.set(k, folder.id);
      under = folder.id;
    }
  }
  return row => {
    const path = fit(folderPath(row));
    for ( let n = path.length; n > 0; n-- ) { const id = ids.get(key(path.slice(0, n))); if ( id ) return id; }
    return parent;
  };
}

/** Create the included rows. Returns {created, skipped, failed: [{name, error}]}. */
export async function runImport(rows, book, destinations, onProgress = () => {}, { byType = true } = {}) {
  const result = { created: 0, skipped: 0, moved: 0, linked: 0, failed: [] };
  for ( const kind of ["Item", "Actor"] ) {
    const mine = rows.filter(r => (r.kind === kind) && r.include);
    if ( !mine.length ) continue;
    const target = await destination(kind, destinations[kind], book, { create: true });
    const before = await existingDocs(kind, target);
    const ids = new Set(before.keys());
    const cls = documentClass(kind);
    const options = target.pack ? { pack: target.pack.collection } : {};
    const queue = [];
    const fresh = [];
    // Entries imported before are not made again, but are moved into the folders this import sorts them into.
    const again = [];
    for ( const row of mine ) {
      const { data } = rowData(row, book);
      const id = data.flags[SYSTEM_ID].importId;
      if ( ids.has(id) ) {
        result.skipped++;
        if ( before.has(id) ) again.push({ row, ...before.get(id) });
        continue;
      }
      ids.add(id);
      if ( !target.pack ) data.folder = target.folder;
      queue.push(data);
      fresh.push(row);
    }
    // A folder for each type and, inside it, the book's own grouping, so a whole book does not land in one list.
    if ( byType && (fresh.length || again.length) ) {
      onProgress(game.i18n.localize("SPU.Importer.makingFolders"));
      const folderOf = await typeFolders(kind, target, [...fresh, ...again.map(a => a.row)]);
      queue.forEach((data, n) => { const id = folderOf(fresh[n]); if ( id ) data.folder = id; });
      const moves = again.map(a => ({ a, to: folderOf(a.row) })).filter(({ a, to }) => to && (to !== a.folder))
        .map(({ a, to }) => ({ _id: a.id, folder: to, [`flags.${SYSTEM_ID}.folder`]: a.row.folder ?? [] }));
      for ( let i = 0; i < moves.length; i += 50 ) {
        onProgress(game.i18n.format("SPU.Importer.moving", { n: Math.min(i + 50, moves.length), of: moves.length }));
        try { result.moved += (await cls.updateDocuments(moves.slice(i, i + 50), options)).length; }
        catch (err) { console.warn("Storypath Ultra | Could not move entries imported before into their folders", err); }
      }
    }
    for ( let i = 0; i < queue.length; i += 25 ) {
      const chunk = queue.slice(i, i + 25);
      onProgress(`Creating ${kind === "Actor" ? "characters and antagonists" : "items"}: ${Math.min(i + 25, queue.length)} of ${queue.length}…`);
      try { result.created += (await cls.createDocuments(chunk, options)).length; }
      catch (chunkError) {
        // One bad entry must not lose the rest: try them one at a time.
        for ( const data of chunk ) {
          try { await cls.create(data, options); result.created++; }
          catch (err) { result.failed.push({ name: data.name, error: err.message }); }
        }
      }
    }
    if ( kind === "Item" ) {
      try { await linkPrerequisites(target, onProgress, result); }
      catch (err) { console.warn("Storypath Ultra | Could not link prerequisites to their items", err); }
    }
  }
  await importPages(rows, book, destinations, result, onProgress);
  return result;
}

/**
 * Once a book's items exist, the Paths, Edges and powers its prerequisites name are linked on each item that needs
 * them, so they can be opened from its sheet. Items that already have links are left as they are.
 */
export async function linkPrerequisites(target, onProgress, result) {
  const LINKED = ["path", "edge", "spell", "technique"];
  let docs;
  if ( target.none ) return;
  if ( target.pack ) {
    const index = await target.pack.getIndex({ fields: ["system.prerequisites", "system.requires"] });
    docs = index.map(e => ({ id: e._id, uuid: e.uuid, name: e.name, type: e.type, prerequisites: e.system?.prerequisites ?? "", requires: e.system?.requires ?? [] }));
  }
  else docs = game.items.filter(i => i.getFlag(SYSTEM_ID, "importId")).map(i => ({ id: i.id, uuid: i.uuid, name: i.name, type: i.type, prerequisites: i.system.prerequisites ?? "", requires: i.system.requires ?? [] }));
  const byName = new Map();
  for ( const d of docs ) if ( LINKED.includes(d.type) && !byName.has(normName(d.name)) ) byName.set(normName(d.name), d);
  const traits = traitNames(key => game.i18n.localize(key));
  const known = { trait: n => traits.has(normName(n)), path: n => byName.get(normName(n))?.type === "path", item: n => byName.has(normName(n)) && (byName.get(normName(n)).type !== "path") };
  const updates = [];
  for ( const d of docs ) {
    if ( !LINKED.includes(d.type) || !d.prerequisites || d.requires.length ) continue;
    const rows = [];
    for ( const n of prerequisiteNames(d.prerequisites, known) ) {
      const hit = byName.get(normName(n.name)) ?? [...byName.values()].find(x => sameName(x.name, n.name));
      if ( hit && (hit.id !== d.id) ) rows.push({ uuid: hit.uuid, name: hit.name, rating: Math.min(5, n.rating ?? 0) });
      else if ( n.kind !== "other" ) rows.push({ uuid: "", name: n.name, rating: Math.min(5, n.rating ?? 0) });
    }
    if ( rows.some(r => r.uuid) ) { updates.push({ _id: d.id, "system.requires": rows }); result.linked += rows.filter(r => r.uuid).length; }
  }
  const options = target.pack ? { pack: target.pack.collection } : {};
  for ( let i = 0; i < updates.length; i += 50 ) {
    onProgress(game.i18n.format("SPU.Importer.linking", { n: Math.min(i + 50, updates.length), of: updates.length }));
    await documentClass("Item").updateDocuments(updates.slice(i, i + 50), options);
  }
}

/** The rows as JSON this importer reads back in. */
export function rowsToJSON(rows) {
  const out = { items: [], actors: [], pages: [] };
  for ( const r of rows ) {
    const doc = { name: r.name, type: r.type, page: r.page, ...(r.folder?.length ? { folder: r.folder } : {}), system: r.system };
    if ( r.kind === "Page" ) out.pages.push({ name: r.name, page: r.page, ...(r.folder?.length ? { folder: r.folder } : {}), text: r.system?.description ?? "" });
    else if ( r.kind === "Actor" ) out.actors.push({ ...doc, items: r.items });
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
