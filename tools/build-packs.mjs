#!/usr/bin/env node
/**
 * Build the compendium packs from the text files in packs/_source.
 *
 *   node tools/build-packs.mjs            build packs/spu-items, packs/spu-antagonists, packs/spu-tables
 *   node tools/build-packs.mjs --check    parse only and print the counts
 *
 * Needs the "classic-level" package: run "npm install" once, or set FOUNDRY_PATH to a Foundry VTT
 * install to borrow its copy. Close the world (or stop Foundry) before building.
 *
 * Source format, one entry per block:
 *
 *   # book: Tasty Bit 01: Massive Monsters
 *   [quality] Earth-Shattering Gait | p.4 | field=value; field=value
 *   A paragraph of description. **Bold** and *italic* work.
 *   - a list item
 *
 * Types: path, edge, power, trick, equipment, quality, statusEffect, areaEffect, tag, rule (items),
 * antagonist (actor) and table (roll table). Under an antagonist, "+ [quality] Name :: text" adds
 * an item to it. Under a table, "2-3: text" is a result and "formula=1d10" sets the dice.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { SPU, SYSTEM_ID } from "../module/config.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = path.join(ROOT, "packs", "_source");
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "system.json"), "utf8"));
const CHECK = process.argv.includes("--check");

const FOLDERS = {
  path: "Paths", edge: "Edges", power: "Powers", trick: "Tricks", equipment: "Equipment", quality: "Qualities",
  statusEffect: "Status Effects", areaEffect: "Area Effects", tag: "Tags", rule: "Rules"
};
const NUMBERS = new Set(["rating", "enhancement", "armor"]);
const BOOLEANS = new Set(["major", "equipped"]);
const TABLE_IMG = "icons/svg/d10-grey.svg";

const id = (...parts) => crypto.createHash("sha1").update(parts.join("\u0000")).digest("hex").slice(0, 16);
const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\*(.+?)\*/g, "<em>$1</em>");
const stats = () => ({
  coreVersion: manifest.compatibility.verified, systemId: SYSTEM_ID, systemVersion: manifest.version,
  createdTime: 0, modifiedTime: 0, lastModifiedBy: null
});

/** Turn description lines into HTML paragraphs and lists. */
function html(lines) {
  let out = "";
  let list = false;
  for ( const line of lines ) {
    const item = line.startsWith("- ");
    if ( item && !list ) out += "<ul>";
    if ( !item && list ) out += "</ul>";
    list = item;
    out += item ? `<li>${inline(line.slice(2))}</li>` : `<p>${inline(line)}</p>`;
  }
  return out + (list ? "</ul>" : "");
}

/** "a=1; b=two words" -> {a: "1", b: "two words"} */
function fields(text) {
  const out = {};
  for ( const part of (text ?? "").split(/;\s*(?=\w+=)/) ) {
    const i = part.indexOf("=");
    if ( i > 0 ) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

function itemSystem(type, f, source, lines) {
  const system = { source, description: html(lines) };
  for ( const [k, v] of Object.entries(f) ) {
    if ( NUMBERS.has(k) ) system[k] = Number(v);
    else if ( BOOLEANS.has(k) ) system[k] = v === "true";
    else if ( k === "skills" ) system[k] = v.split(",").map(s => s.trim()).filter(Boolean);
    else system[k] = v;
  }
  return system;
}

function itemImg(type, system) {
  return (type === "equipment" ? SPU.equipmentIcons[system.kind] : null) ?? SPU.itemIcons[type];
}

function pool(text) {
  const [value, ...rest] = (text ?? "0").split(":");
  return { value: Number(value), actions: rest.join(":").trim() };
}

/** Read every source file into a list of entries. */
function parse() {
  const entries = [];
  for ( const file of fs.readdirSync(SOURCE).filter(n => n.endsWith(".txt")).sort() ) {
    let book = null;
    let entry = null;
    const text = fs.readFileSync(path.join(SOURCE, file), "utf8");
    text.split(/\r?\n/).forEach((raw, n) => {
      const line = raw.trim();
      const where = `${file}:${n + 1}`;
      if ( !line ) return;
      if ( line.startsWith("# book:") ) { book = line.slice(7).trim(); return; }
      if ( line.startsWith("#") ) return;
      const head = line.match(/^\[(\w+)\]\s+(.+?)\s*\|\s*p\.([\d–-]+)\s*(?:\|\s*(.*))?$/);
      if ( head ) {
        const [, type, name, page, rest] = head;
        if ( !book ) throw new Error(`${where}: entry before "# book:"`);
        if ( !(type in FOLDERS) && !["antagonist", "table"].includes(type) ) throw new Error(`${where}: unknown type ${type}`);
        entry = { type, name, page, fields: fields(rest), lines: [], items: [], results: [], book, where };
        entries.push(entry);
        return;
      }
      if ( line.startsWith("[") ) throw new Error(`${where}: malformed entry heading`);
      if ( !entry ) throw new Error(`${where}: text before the first entry`);
      const embedded = line.match(/^\+\s*\[(\w+)\]\s+(.+?)(?:\s*\|\s*(.*?))?\s*(?:::\s*(.*))?$/);
      if ( embedded && entry.type === "antagonist" ) {
        const [, type, name, rest, description] = embedded;
        if ( !(type in FOLDERS) ) throw new Error(`${where}: unknown type ${type}`);
        entry.items.push({ type, name, fields: fields(rest), lines: description ? [description] : [] });
        return;
      }
      const result = line.match(/^(\d+)(?:-(\d+))?:\s+(.*)$/);
      if ( result && entry.type === "table" ) {
        entry.results.push({ range: [Number(result[1]), Number(result[2] ?? result[1])], text: result[3] });
        return;
      }
      entry.lines.push(line);
    });
  }
  return entries;
}

/** Turn entries into {pack: Map(key -> document)}. */
function build(entries) {
  const packs = { "spu-items": new Map(), "spu-antagonists": new Map(), "spu-tables": new Map() };
  const sorts = {};
  const folder = (pack, type, name, parent = null) => {
    const _id = id(pack, "folder", parent ?? "", name);
    const key = `!folders!${_id}`;
    if ( !packs[pack].has(key) ) {
      const sort = (sorts[`${pack}:${parent}`] = (sorts[`${pack}:${parent}`] ?? 0) + 1000);
      packs[pack].set(key, { _id, name, type, folder: parent, sorting: parent ? "a" : "m", sort, color: null, description: "", flags: {} });
    }
    return _id;
  };
  const seen = new Set();
  let sort = 0;

  for ( const e of entries ) {
    const source = `${e.book}, p.${e.page}`;
    const base = { sort: (sort += 100), flags: {}, ownership: { default: 0 }, _stats: stats() };
    const unique = `${e.type}|${e.book}|${e.name}`;
    if ( seen.has(unique) ) throw new Error(`${e.where}: duplicate entry ${e.name}`);
    seen.add(unique);

    if ( e.type === "antagonist" ) {
      const pack = "spu-antagonists";
      const _id = id(pack, e.book, e.name);
      const f = e.fields;
      const img = SPU.actorIcons.antagonist;
      const items = e.items.map((it, i) => {
        const system = itemSystem(it.type, it.fields, source, it.lines);
        const doc = { _id: id(pack, e.book, e.name, it.type, it.name), name: it.name, type: it.type, img: itemImg(it.type, system), system, effects: [], folder: null, sort: (i + 1) * 100, flags: {}, ownership: { default: 0 }, _stats: stats() };
        packs[pack].set(`!actors.items!${_id}.${doc._id}`, doc);
        return doc._id;
      });
      const system = {
        source, role: f.role ?? "",
        initiativePool: f.init === undefined ? null : Number(f.init),
        pools: { primary: pool(f.pri), secondary: pool(f.sec), desperation: pool(f.des) },
        enhancement: f.enh ?? "",
        defense: { value: Number(f.def ?? 1) }, integrity: { value: Number(f.int ?? 1) },
        injuries: { value: 0, max: Number(f.inj ?? 1) }, armor: { value: 0, max: Number(f.arm ?? 0) },
        extras: f.extras ?? "", notes: html(e.lines)
      };
      packs[pack].set(`!actors!${_id}`, {
        _id, name: e.name, type: "antagonist", img, system, items, effects: [],
        prototypeToken: { name: e.name, texture: { src: img } },
        folder: folder(pack, "Actor", e.book), ...base
      });
    }
    else if ( e.type === "table" ) {
      const pack = "spu-tables";
      const _id = id(pack, e.book, e.name);
      const results = e.results.map(r => {
        const doc = { _id: id(pack, e.book, e.name, String(r.range[0])), type: "text", name: "", description: `<p>${inline(r.text)}</p>`, img: TABLE_IMG, weight: r.range[1] - r.range[0] + 1, range: r.range, drawn: false, flags: {}, _stats: stats() };
        packs[pack].set(`!tables.results!${_id}.${doc._id}`, doc);
        return doc._id;
      });
      packs[pack].set(`!tables!${_id}`, {
        _id, name: e.name, img: TABLE_IMG, description: `${html(e.lines)}<p>${esc(source)}</p>`,
        formula: e.fields.formula ?? "1d10", replacement: true, displayRoll: true, results,
        folder: folder(pack, "RollTable", e.book), ...base
      });
    }
    else {
      const pack = "spu-items";
      const system = itemSystem(e.type, e.fields, source, e.lines);
      const _id = id(pack, e.book, e.type, e.name);
      const parent = folder(pack, "Item", e.book);
      packs[pack].set(`!items!${_id}`, {
        _id, name: e.name, type: e.type, img: itemImg(e.type, system), system, effects: [],
        folder: folder(pack, "Item", FOLDERS[e.type], parent), ...base
      });
    }
  }
  return packs;
}

async function loadLevel() {
  try {
    return (await import("classic-level")).ClassicLevel;
  } catch {
    const base = process.env.FOUNDRY_PATH ?? "/home/foundry/foundryvtt";
    return createRequire(path.join(base, "package.json"))("classic-level").ClassicLevel;
  }
}

const entries = parse();
const packs = build(entries);

// Report what was read, by book and type.
const counts = {};
for ( const e of entries ) ((counts[e.book] ??= {})[e.type] = (counts[e.book][e.type] ?? 0) + 1);
for ( const [book, types] of Object.entries(counts) ) {
  const total = Object.values(types).reduce((a, b) => a + b, 0);
  console.log(`${book}: ${total}  (${Object.entries(types).map(([t, n]) => `${t} ${n}`).join(", ")})`);
}
console.log(`Total: ${entries.length} entries`);

if ( !CHECK ) {
  const ClassicLevel = await loadLevel();
  for ( const [name, docs] of Object.entries(packs) ) {
    const dir = path.join(ROOT, "packs", name);
    const tmp = `${dir}.tmp`;
    fs.rmSync(tmp, { recursive: true, force: true });
    const db = new ClassicLevel(tmp, { keyEncoding: "utf8", valueEncoding: "json" });
    await db.open();
    await db.batch([...docs].map(([key, value]) => ({ type: "put", key, value })));
    await db.compactRange("\u0000", "￿");
    await db.close();
    fs.rmSync(dir, { recursive: true, force: true });
    fs.renameSync(tmp, dir);
    console.log(`Wrote packs/${name}: ${docs.size} records`);
  }
}
