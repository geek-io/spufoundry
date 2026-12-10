/**
 * The folders an imported entry is filed in, below the folder of its type ("Antagonists", "Tricks", "Spells"…),
 * taken from how the book itself sorts it: an At the Gates technique by its Art, a spell by its Pillar, a Trick by
 * the kind of Trick it is, an antagonist by the part of the bestiary it is printed in ("Daemons" › "Lesser
 * Daemons"), with the tiers of one creature kept together.
 *
 * Each entry gets `folder`: a list of folder names, outermost first (empty when the book gives no grouping).
 * Pure JavaScript, so it runs in the importer's tests as well as in Foundry.
 */

import { trickFolder } from "../tricks.mjs";

/**
 * Where each book's bestiary changes from one part to the next. A marker is the title of a part as printed (any
 * capitals), looked for from the page given, or just a page when the part has no title of its own. Every
 * antagonist belongs to the last marker before it.
 */
const BESTIARY = {
  core: [
    { page: 56, path: ["Templates"] },
    { page: 149, path: ["Pinfall from Grace"] },
    { page: 196, path: ["Galaxy Vortex Prime"] },
    { page: 240, path: ["Razorbeak Mountain", "Large-Scale Units"] },
    { page: 248, text: "storyguide characters", path: ["Razorbeak Mountain", "Storyguide Characters"] },
    { page: 249, text: "antagonists", path: ["Razorbeak Mountain", "Antagonists"] }
  ],
  atg: [
    { page: 238, text: "dragons", path: ["Dragons"] },
    { page: 240, text: "incarna", path: ["Incarna"] },
    { page: 242, text: "gargants", path: ["Gargants"] },
    { page: 242, text: "jabunta", path: ["Jabunta"] },
    { page: 243, text: "malaphose", path: ["Malaphose"] },
    { page: 244, text: "merfolk", path: ["Merfolk"] },
    { page: 244, text: "oozes", path: ["Oozes"] },
    { page: 246, text: "people of everend", path: ["People of Everend"] },
    { page: 247, text: "struthers", path: ["Struthers"] },
    { page: 248, text: "undead", path: ["Undead"] },
    { page: 249, text: "vulpards", path: ["Vulpards"] },
    { page: 250, text: "void warped creatures", path: ["Void Warped Creatures"] },
    { page: 251, text: "tainted creatures", path: ["Tainted Creatures"] },
    { page: 252, text: "daemons", path: ["Daemons"] },
    { page: 253, text: "lesser daemons", path: ["Daemons", "Lesser Daemons"] },
    { page: 264, text: "sovereigns", path: ["Daemons", "Sovereigns"] }
  ],
  curseborne: [
    { page: 350, text: "minions", path: ["Minions"] },
    { page: 353, text: "mundane people", path: ["Mundane People"] },
    { page: 358, text: "cursed mortals", path: ["Cursed Mortals"] },
    { page: 369, text: "strange creatures", path: ["Strange Creatures"] },
    { page: 375, text: "shattered spaces", path: ["Shattered Spaces"] }
  ],
  // The Bestiary of the Deep runs A to Z, one creature to a title; only these titles hold several creatures.
  twb: [
    { page: 331, path: [] },
    { page: 335, text: "dragons", path: ["Dragons"] },
    { page: 337, text: "fungal undead", path: [] },
    { page: 339, text: "haemexii", path: ["Haemexii"] },
    { page: 342, text: "helmina", path: [] },
    { page: 349, text: "oozes", path: ["Oozes"] },
    { page: 351, text: "people of", path: [] },
    { page: 354, text: "spirits", path: ["Spirits"] },
    { page: 355, text: "starbearers", path: [] },
    { page: 356, text: "swarms", path: ["Swarms"] },
    { page: 358, text: "tabinada", path: [] }
  ],
  sw: [
    { page: 233, path: ["Storyguide Characters"] },
    { page: 237, text: "battlefield combatants", path: ["Battlefield Combatants"] },
    { page: 244, text: "storyguide rigs", path: ["Storyguide Rigs"] }
  ],
  jadestorm: [
    { page: 370, path: ["Templates"] },
    { page: 391, text: "beasts", path: ["Beasts"] },
    { page: 394, text: "constructs", path: ["Constructs"] },
    { page: 396, text: "elemental lords", path: ["Elemental Lords"] },
    { page: 400, text: "exceptional mortals", path: ["Exceptional Mortals"] },
    { page: 410, text: "flora", path: ["Flora"] },
    { page: 412, text: "forces and factions", path: ["Forces and Factions"] },
    { page: 418, text: "malefic", path: ["Malefic"] },
    { page: 426, text: "spirits", path: ["Spirits"] },
    { page: 429, text: "undead", path: ["Undead"] }
  ],
  mk: [
    { page: 368, path: ["Templates"] },
    ...["Branduur:388", "Creuore:391", "Draoidahaek:395", "Dys:400", "Iom:403", "Krr’szch:408", "the Malignant Mind:411", "Pandemion:415",
      "Scales:419", "Shards:423", "Tsul Gazar:426", "Verot:429", "Xin:432"].map(k => {
      const [name, page] = k.split(":");
      return { page: Number(page), text: `kingdom of ${name.toLowerCase()}`, path: [`Kingdom of ${name}`] };
    }),
    { page: 435, text: "anywhere in gewinn", path: ["Anywhere in Gewinn"] }
  ]
};

const norm = s => String(s ?? "").replace(/^#+\s*/, "").replace(/[*_]/g, "").replace(/['‘]/g, "’").replace(/\s+/g, " ").trim().toLowerCase();

/** The book's text as lines, with where each page starts. */
function index(text) {
  const lines = String(text ?? "").replace(/\r/g, "").split("\n");
  const pages = new Map();
  lines.forEach((l, i) => { const m = l.match(/^\[\[p\.(-?\d+)\]\]$/); if ( m && !pages.has(Number(m[1])) ) pages.set(Number(m[1]), i); });
  return { lines: lines.map(norm), pages };
}

/** The line where a title stands, looking from the start of a page; the page's start if it is not found there. */
function locate(idx, page, title, { span = 3 } = {}) {
  const start = idx.pages.get(Number(page));
  if ( start === undefined ) return null;
  if ( !title ) return start;
  const want = norm(title);
  const last = idx.pages.get(Number(page) + span) ?? idx.lines.length;
  for ( let i = start; i < last; i++ ) if ( idx.lines[i] === want ) return i;
  // A long title broken over two lines: "Craftsmen, Scholars, Merchants," + "and Entertainers".
  if ( want.length > 24 ) for ( let i = start; i < last; i++ ) if ( idx.lines[i].startsWith(want.slice(0, 24)) ) return i;
  return null;
}

/** The book's name for a creature without its tier: "Cops (Fright)" → "Cops". */
const baseName = e => {
  const role = String(e.system?.role ?? "").trim();
  const name = String(e.name ?? "").trim();
  if ( role && name.toLowerCase().endsWith(`(${role.toLowerCase()})`) ) return name.slice(0, -(role.length + 2)).trim();
  return name.replace(/\s*\((Grunt|Adept|Elite|Archon|Pest|Blight|Scourge|Horror|Shiver|Fright|Terror|Nightmare|Scum|Bastard|Tyrant|Beyond)\)$/i, "");
};

/** File the antagonists: by the part of the bestiary, then one folder for the tiers of one creature. */
function fileAntagonists(entries, text, layout) {
  const actors = entries.filter(e => e.kind === "antagonist");
  if ( !actors.length ) return;
  const markers = BESTIARY[layout] ?? [];
  const idx = (markers.length && text) ? index(text) : null;
  const placed = [];
  if ( idx && idx.pages.size ) {
    for ( const m of markers ) {
      const at = locate(idx, m.page, m.text);
      if ( at !== null ) placed.push({ at, path: m.path });
    }
    placed.sort((a, b) => a.at - b.at);
  }
  for ( const e of actors ) {
    let path = [];
    if ( placed.length && (e.page !== "") && (e.page !== null) && (e.page !== undefined) ) {
      // Where the creature's own title stands, so a part that starts halfway down a page is honoured.
      // Not found: take it to follow the first part that starts on its page, if one does.
      const page = idx.pages.get(Number(e.page));
      const next = idx.pages.get(Number(e.page) + 1) ?? Infinity;
      const at = locate(idx, e.page, baseName(e), { span: 2 }) ?? locate(idx, e.page, e.name, { span: 2 })
        ?? placed.find(m => (m.at >= page) && (m.at < next))?.at ?? page;
      if ( at !== undefined ) path = placed.filter(m => m.at <= at).at(-1)?.path ?? [];
    }
    e.folder = [...path];
  }
  // The tiers of one creature ("Cops (Shiver)", "Cops (Fright)") share a folder of their own.
  const count = new Map();
  for ( const e of actors ) { const k = `${e.folder.join("/")}|${baseName(e).toLowerCase()}`; count.set(k, (count.get(k) ?? 0) + 1); }
  for ( const e of actors ) {
    const base = baseName(e);
    const k = `${e.folder.join("/")}|${base.toLowerCase()}`;
    if ( (count.get(k) > 1) && (base.toLowerCase() !== (e.folder.at(-1) ?? "").toLowerCase()) ) e.folder.push(base);
  }
}

const cap = s => String(s ?? "").replace(/^./, c => c.toUpperCase());

/** "Galaxy Vortex Prime: Allegiance" and "Family (Dead)" are two levels: the kind, then the group. */
const levels = s => {
  const t = String(s ?? "").trim();
  if ( !t ) return [];
  const colon = t.match(/^([^:]{2,40}):\s*(.+)$/);
  if ( colon ) return [colon[1].trim(), ...levels(colon[2])];
  const paren = t.match(/^(.{2,40}?)\s*\(([^()]{2,30})\)$/);
  if ( paren ) return [paren[1].trim(), cap(paren[2].trim())];
  return [t];
};

/** The group a book prints at the top of an entry: "<p><em>Role Edge</em></p>" → "Role Edges". */
function printedGroup(system) {
  const m = String(system?.description ?? "").match(/^\s*<p>\s*<em>([^<]{2,40})<\/em>\s*<\/p>/);
  if ( !m || /[.!?]$/.test(m[1].trim()) ) return "";
  return m[1].trim().replace(/\b(Edge|Power|Move)$/, "$1s");
}

const STATUS = { combat: "Combat", social: "Social", general: "General" };
const TAGS = { weapon: "Weapon Tags", armor: "Armor Tags", gear: "Tool Tags", vehicle: "Vehicle Tags", other: "Other Tags" };

/** The folders below its type folder for an item entry. */
export function itemFolder(e) {
  const s = e.system ?? {};
  switch ( e.type ) {
    case "trick": return trickFolder(e.name, s);
    case "technique": return s.art ? [s.art] : [];
    case "spell": {
      const group = printedGroup(s);
      if ( s.pillar && s.block && !/^no requirements$/i.test(s.block) ) return [s.pillar, s.block];
      if ( s.pillar ) return [s.pillar];
      return group ? [group] : [];
    }
    case "power": return s.suite ? levels(s.suite) : (printedGroup(s) ? [printedGroup(s)] : []);
    case "path": return levels(s.category);
    case "edge": return printedGroup(s) ? [printedGroup(s)] : [];
    case "statusEffect": return STATUS[s.category] ? [STATUS[s.category]] : [];
    case "areaEffect": return s.level ? [s.level] : [];
    case "tag": return TAGS[s.kind] ? [TAGS[s.kind]] : [];
    case "rule": return s.category ? [s.category] : [];
    default: return [];
  }
}

/**
 * Give every entry its folders. An entry that already has them (read from JSON) keeps them.
 * @param {object[]} entries   The parsed entries.
 * @param {string} text        The text they were read from, with its page markers.
 * @param {string} layout      The book's layout key: "atg", "twb", "core"…
 */
export function fileEntries(entries, text = "", layout = "") {
  const fresh = entries.filter(e => !Array.isArray(e.folder));
  fileAntagonists(fresh, text, layout);
  for ( const e of fresh ) {
    if ( e.kind === "antagonist" ) continue;
    e.folder = itemFolder(e).map(n => String(n).trim()).filter(Boolean).slice(0, 3);
  }
  for ( const e of fresh ) delete e.section;
  return entries;
}
