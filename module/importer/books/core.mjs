/**
 * Storypath Ultra Core Manual: read the book section by section, the way the other books are read.
 * The core rules (status and area effects, tags, Tricks, antagonist Qualities), the building blocks of Chapter Two
 * (example Paths, Edges, maneuvers, crafting, vehicles, large-scale combat) and the three example games:
 * Pinfall from Grace, Body Slams from Hell; Galaxy Vortex Prime; and Razorbeak Mountain.
 * Page numbers are those printed in the book.
 */

import { titleCase } from "../parse.mjs";
import { SKILLS, skillKey, plain, headingName, readLines, html, readStatBlocks, label, titleLike, capsName, described,
  sidebarLike, bookTricks, TRICK } from "./common.mjs";

export const BOOK = "Storypath Ultra Core Manual";
const GAME = "core";

const PINFALL = "Pinfall from Grace";
const GALAXY = "Galaxy Vortex Prime";
const NIKKOH = "Razorbeak Mountain";

/**
 * Where each kind of entry is printed. `begin` and `until` are titles on those pages: the section starts below the
 * first and stops at the second. `starts` says how an entry's name is set:
 *   H a title in larger type · C a line of capitals · B a "Y Name: …" bullet · L a "Name: …" paragraph.
 */
const SECTIONS = [
  // Chapter One
  { from: 20, to: 20, kind: "tricks", category: "general" },
  { from: 31, to: 35, kind: "status", begin: /^status effects$/i, until: /^action$|^action sequences$/i, starts: "HC" },
  { from: 39, to: 42, kind: "area", begin: /^areas and area effects$/i, until: /^range bands$/i, starts: "HC" },
  { from: 43, to: 44, kind: "tricks", category: "defense" },
  { from: 45, to: 45, kind: "tricks", category: "general", group: "Combat" },
  { from: 48, to: 48, kind: "tricks", category: "other", group: "Investigation" },
  { from: 50, to: 50, kind: "tricks", category: "influence", split: [/^integrity tricks$/i, "integrity"] },
  { from: 53, to: 55, kind: "tag", tag: "weapon", begin: /^tags$/i, until: /^armor$/i, starts: "C" },
  { from: 55, to: 55, kind: "tag", tag: "armor", begin: /^armor tags$/i, until: /^tools$/i, starts: "CL" },
  { from: 55, to: 56, kind: "tag", tag: "gear", begin: /^tools$/i, until: /^antagonists$/i, starts: "C" },
  { from: 56, to: 58, kind: "antagonist", begin: /^templates$/i, until: /^(what changes and what doesn’t|antagonist qualities)$/i },
  { from: 58, to: 59, kind: "quality", begin: /^antagonist qualities$/i, until: /^antagonist powers$/i, starts: "C" },
  // Chapter Two
  { from: 63, to: 63, kind: "path", begin: /^example paths$/i, until: /^tricks$/i, starts: "H" },
  { from: 64, to: 64, kind: "tricks", category: "other", group: "Example Trick" },
  { from: 65, to: 65, kind: "tag", tag: "other", begin: /^example tags$/i, until: /^edges$/i, starts: "L" },
  { from: 65, to: 66, kind: "edge", begin: /^example edges$/i, until: /^powers$/i, starts: "H" },
  { from: 68, to: 69, kind: "nodes", begin: /^example power suites$/i, until: /^expanded$/i },
  { from: 71, to: 72, kind: "maneuver", begin: /^example maneuvers$/i, until: /^expanded$/i, starts: "C" },
  { from: 78, to: 78, kind: "tricks", category: "other", group: "Crafting" },
  { from: 84, to: 85, kind: "tag", tag: "vehicle", begin: /^vehicle tags$/i, until: /^vehicle flaws$/i, starts: "B" },
  { from: 84, to: 85, kind: "tag", tag: "vehicle", begin: /^vehicle flaws$/i, until: /^(iconic vehicles|vehicle combat)$/i, starts: "B", suffix: "Flaw" },
  { from: 87, to: 87, kind: "tricks", category: "other", group: "Vehicle" },
  { from: 88, to: 89, kind: "tricks", category: "other", group: "Chase" },
  { from: 92, to: 92, kind: "status", starts: "H", only: /^demoralized$/i },
  { from: 93, to: 95, kind: "tricks", category: "largeScale" },
  // Chapter Four: Pinfall from Grace, Body Slams from Hell
  { from: 126, to: 129, kind: "path", begin: /^angelic choir paths$/i, until: /^grace$/i, starts: "C", category: [[/^angelic choir/i, "Angelic Choir"], [/^before times/i, "Before Times"], [/^wrestling style/i, "Wrestling Style"]], setting: PINFALL },
  { from: 131, to: 136, kind: "power", begin: /^miracles$/i, until: /^wrestling$/i, starts: "C", groups: /^(.+) miracles$/i, suiteWord: "Miracle", setting: PINFALL },
  { from: 137, to: 142, kind: "tricks", category: "move", until: /^example wrestling$/i, groups: /^(.+) moves$/i, setting: PINFALL },
  { from: 138, to: 138, kind: "status", starts: "H", only: /pinning position/i, setting: PINFALL },
  { from: 149, to: 150, kind: "power", suite: "Antagonist Power", begin: /^new antagonist powers$/i, until: /^ricki the rhymer$/i, starts: "C", setting: PINFALL },
  { from: 143, to: 143, kind: "gear", begin: /^relics$/i, until: /^championship titles$/i, starts: "C", tags: "Relic", setting: PINFALL },
  { from: 143, to: 146, kind: "gear", begin: /^championship titles$/i, until: /^gimmick matches$/i, starts: "H", tags: "Championship Title", setting: PINFALL },
  { from: 150, to: 152, kind: "antagonist", begin: /^ricki the rhymer$/i, keepTitle: true, setting: PINFALL },
  // Chapter Five: Galaxy Vortex Prime
  { from: 174, to: 177, kind: "path", begin: /^assignment paths$/i, until: /^esper awareness$/i, starts: "C", category: [[/^assignment/i, "Assignment"], [/^allegiance/i, "Allegiance"], [/^ambition/i, "Ambition"]], setting: GALAXY },
  { from: 179, to: 185, kind: "edge", begin: /^edges$/i, until: /^esper powers$/i, starts: "C", groups: /^(.+) edges$/i, setting: GALAXY },
  { from: 185, to: 188, kind: "nodes", begin: /^esper powers$/i, until: /^creating$/i, suiteWord: "Esper", setting: GALAXY },
  { from: 189, to: 189, kind: "status", begin: /^status effects$/i, until: /^area effects$/i, starts: "C", setting: GALAXY },
  { from: 189, to: 190, kind: "area", begin: /^area effects$/i, until: /^(the vacuum of space|space flight)$/i, starts: "C", setting: GALAXY },
  { from: 191, to: 191, kind: "tag", tag: "vehicle", begin: /^spaceship tags$/i, until: /^spaceship flaws$/i, starts: "B", setting: GALAXY },
  { from: 191, to: 191, kind: "tag", tag: "vehicle", begin: /^spaceship flaws$/i, until: /^long-distance travel$/i, starts: "B", suffix: "Flaw", setting: GALAXY },
  { from: 192, to: 193, kind: "tricks", category: "other", group: "Space Combat", setting: GALAXY },
  { from: 195, to: 195, kind: "status", starts: "H", only: /dying titan/i, setting: GALAXY },
  { from: 196, to: 200, kind: "antagonist", begin: /^inhabitants of the spiral$/i, setting: GALAXY },
  // Chapter Six: Razorbeak Mountain
  { from: 222, to: 228, kind: "path", begin: /^role paths$/i, until: /^new templates$/i, starts: "H", category: [[/^role paths/i, "Role"], [/^hometown paths/i, "Hometown"], [/^origin paths/i, "Origin"]], setting: NIKKOH },
  { from: 230, to: 230, kind: "tag", tag: "armor", begin: /^new armor tags$/i, until: /^new weapon tags$/i, starts: "CL", setting: NIKKOH },
  { from: 230, to: 230, kind: "tag", tag: "weapon", begin: /^new weapon tags$/i, until: /^new status effects$/i, starts: "CL", setting: NIKKOH },
  { from: 230, to: 230, kind: "status", begin: /^new status effects$/i, until: /^skills$/i, starts: "CL", setting: NIKKOH },
  { from: 231, to: 233, kind: "power", begin: /^new powers$/i, until: /^new edges$/i, starts: "C", groups: /^(.+) powers$/i, setting: NIKKOH },
  { from: 233, to: 235, kind: "edge", begin: /^new edges$/i, until: /^elemental powers$/i, starts: "C", groups: /^(.+) edges$/i, setting: NIKKOH },
  { from: 235, to: 235, kind: "power", suite: "Elemental Power", begin: /^elemental powers$/i, until: /^elemental qualities$/i, starts: "CL", setting: NIKKOH },
  { from: 235, to: 235, kind: "quality", begin: /^elemental qualities$/i, starts: "CL", setting: NIKKOH },
  { from: 239, to: 240, kind: "gear", begin: /^example relics$/i, until: /^large-scale$/i, starts: "C", tags: "Relic", setting: NIKKOH },
  { from: 241, to: 242, kind: "antagonist", begin: /^large-scale units$/i, setting: NIKKOH },
  { from: 242, to: 242, kind: "tricks", category: "largeScale", setting: NIKKOH },
  { from: 246, to: 246, kind: "power", suite: "Antagonist Power", begin: /^antagonist powers$/i, until: /^antagonist qualities$/i, starts: "CL", setting: NIKKOH },
  { from: 247, to: 248, kind: "quality", begin: /^antagonist qualities$/i, until: /^storyguide characters$/i, starts: "C", setting: NIKKOH },
  { from: 248, to: 252, kind: "antagonist", begin: /^storyguide characters$/i, setting: NIKKOH }
];

/** Does this text look like the Core Manual? */
export function looksLike(text) {
  let score = 0;
  if ( /Storypath Ultra Core Manual/i.test(text) ) score += 2;
  if ( /Pinfall from Grace/i.test(text) ) score++;
  if ( /Galaxy Vortex Prime/i.test(text) ) score++;
  if ( /Razorbeak Mountain/i.test(text) ) score++;
  return score >= 3;
}

/* -------------------------------------------- */
/*  Parser                                      */
/* -------------------------------------------- */

export function parseCore(text) {
  const lines = readLines(text);
  const warnings = [];
  const entries = [];
  if ( !lines.some(l => l.page !== null) ) {
    warnings.push("Storypath Ultra Core Manual: the text has no page numbers. Read the PDF so each chapter can be recognised, or choose the generic layout.");
    return { entries, warnings };
  }
  const title = l => headingName(l.text).replace(/\s+\d+$/, "");
  // The line at the foot of each page: "150 CHAPTER FOUR: …", "status effects | action sequences 35".
  const footer = l => l.heading && (new RegExp(`^${l.page}\\s+\\S`).test(plain(l.text)) || new RegExp(`\\S\\s+${l.page}$`).test(plain(l.text)));
  const body = lines.filter(l => !footer(l));
  for ( const s of SECTIONS ) {
    let mine = body.filter(l => (l.page >= s.from) && (l.page <= s.to));
    if ( s.begin ) {
      const i = mine.findIndex(l => l.heading && s.begin.test(title(l)));
      if ( i < 0 ) continue;
      mine = mine.slice(s.keepTitle ? i : i + 1);
    }
    if ( s.until ) {
      const i = mine.findIndex((l, n) => n && l.heading && s.until.test(title(l)));
      if ( i >= 0 ) mine = mine.slice(0, i);
    }
    const made = READERS[s.kind](mine, s, warnings);
    for ( const e of made ) {
      // An entry of one of the example games says so, since the three share a book.
      if ( s.setting ) e.setting = s.setting;
      entries.push(e);
    }
  }
  // Tricks printed inside what grants them, and any other the sections above did not reach.
  const have = new Set(entries.filter(e => e.type === "trick").map(e => e.name.toLowerCase()));
  for ( const e of bookTricks(body, entries, { skip: have }) ) {
    e.setting = (e.page >= 200) ? NIKKOH : ((e.page >= 153) ? GALAXY : ((e.page >= 115) ? PINFALL : undefined));
    if ( !e.setting ) delete e.setting;
    entries.push(e);
  }
  // A list printed twice in one game (the elementals' powers, then the antagonists') is kept once.
  const seen = new Set();
  for ( let i = 0; i < entries.length; i++ ) {
    const k = `${entries[i].type}|${entries[i].setting ?? ""}|${entries[i].name.toLowerCase()}`;
    if ( seen.has(k) && (entries[i].kind === "item") ) entries.splice(i--, 1);
    else seen.add(k);
  }
  // The same name can be printed in more than one game ("Engineer", "Ambusher"): tell them apart.
  const count = {};
  for ( const e of entries ) { const k = `${e.type}|${e.name.toLowerCase()}`; count[k] = (count[k] ?? 0) + 1; }
  for ( const e of entries ) {
    if ( (count[`${e.type}|${e.name.toLowerCase()}`] > 1) && e.setting ) e.name = `${e.name} (${e.setting})`;
    delete e.setting;
  }
  return { entries, warnings };
}

/* -------------------------------------------- */
/*  Entries                                     */
/* -------------------------------------------- */

/** Labels that belong to an entry rather than naming one. */
const FIELDS = /^(Prerequisites?|Cost|Special|Passive|Resolution|Consequence|Skills|Major Path Attributes|Major Path Special|Minor Path Attributes|Minor Path Special|Contacts|Effects?|Example|Note|Drawback|System|Duration|Activation|Cooldown|Type|Range|Requirements?|Rules|Keyword|Keywords|Bonus|Template|Size|Tags|Weapons?)$/i;

/** A line of rating dots under a title: "• • •". */
const dotsOnly = text => (/^[•\s]+$/.test(plain(text)) ? plain(text).replace(/\s/g, "").length : 0);

/**
 * Split a section into its entries.
 * @returns {{name: string, page: number, group: string, dots: number, lines: object[]}[]}
 */
function split(lines, s) {
  const starts = s.starts ?? "H";
  const out = [];
  let current = null;
  let group = "";
  const open = (name, l, first) => {
    current = { name, page: l.page, group, dots: 0, lines: [] };
    out.push(current);
    if ( first ) current.lines.push({ ...l, heading: false, text: first });
  };
  for ( let i = 0; i < lines.length; i++ ) {
    const l = lines[i];
    if ( l.blank ) { current?.lines.push(l); continue; }
    const t = plain(l.text);
    if ( l.heading ) {
      // Large type that reads as a sentence is a box of advice, not a title.
      if ( sidebarLike(l) || !titleLike(t) ) { if ( l.box || sidebarLike(l) ) continue; }
      const name = headingName(l.text).replace(/\s+\d+$/, "");
      if ( /^\d+ chapter |chapter (one|two|three|four|five|six)\b/i.test(name) || /\|/.test(name) ) continue;
      if ( starts.includes("H") && titleLike(t) && !s.category?.some(([re]) => re.test(name)) && !s.groups?.test(name) ) {
        // A title in two lines: "DESTROYED REPUTATION" + "(SOCIAL)".
        if ( current && !current.lines.some(x => !x.blank) && /^\(/.test(t) ) { current.name += ` ${name}`; continue; }
        open(name, l);
        continue;
      }
      // Any other title names the group the next entries belong to, and ends the entry before it.
      group = name;
      current = null;
      continue;
    }
    // "(SITUATIONAL MANEUVER)" under the name it belongs to.
    if ( current && !current.lines.some(x => !x.blank) && /^\([A-Z][A-Z ,/-]+\)$/.test(t) ) { current.name += ` ${titleCase(t)}`; continue; }
    const d = dotsOnly(t);
    if ( d && current && !current.lines.some(x => !x.blank) ) { current.dots = d; continue; }
    // "ACE PILOT (••)": the dots are no part of the capitals.
    const dotted = t.match(/\s*\(\s*•+(?:\s*(?:TO|OR|-|–)\s*•+)?\s*\)$/i);
    const bare = starts.includes("C") ? capsName(dotted ? t.slice(0, dotted.index) : t) : null;
    const caps = bare && dotted ? `${bare}${dotted[0]}` : bare;
    if ( caps && (caps.length <= 48) && !/^(END TABLE|TABLE)\b/.test(caps) ) {
      // "LIFE IN THE GUTTER" + "(SITUATIONAL MANEUVER)", or a name too long for one line.
      const name = dotted ? `${headingName(bare)}${dotted[0]}` : headingName(caps);
      if ( current && !current.lines.some(x => !x.blank) && !/•/.test(current.name) ) { current.name += ` ${name}`; continue; }
      open(name, l);
      continue;
    }
    const bullet = starts.includes("B") ? t.match(/^Y\s+([A-Z][^:]{1,40}):\s*(.*)$/) : null;
    if ( bullet ) { open(bullet[1], l, bullet[2]); continue; }
    const j = i - 1;
    const fresh = (j < 0) || lines[j].blank || lines[j].heading;
    const lab = (starts.includes("L") && fresh) ? t.match(/^([A-Z][\w’'-]*(?: (?:[A-Z(][\w’'()-]*|of|the|and|to|in)){0,4}):\s+(\S.*)$/) : null;
    if ( lab && !FIELDS.test(lab[1]) ) { open(lab[1], l, lab[2]); continue; }
    current?.lines.push(l);
  }
  for ( const e of out ) {
    while ( e.lines.length && e.lines.at(-1).blank ) e.lines.pop();
    while ( e.lines.length && e.lines[0].blank ) e.lines.shift();
  }
  return out.filter(e => e.lines.some(l => !l.blank) && (!s.only || s.only.test(e.name)));
}

/** An entry printed as a box of larger type: its title, then every line of the box. */
function boxed(lines, re) {
  const i = lines.findIndex(l => l.heading && re.test(headingName(l.text)));
  if ( i < 0 ) return [];
  const e = { name: headingName(lines[i].text), page: lines[i].page, group: "", dots: 0, lines: [] };
  // Set in ordinary type under its title instead: read to the next title.
  const j = lines.findIndex((l, k) => (k > i) && !l.blank);
  if ( (j > 0) && !lines[j].heading ) {
    for ( let k = j; (k < lines.length) && !lines[k].heading; k++ ) e.lines.push(lines[k]);
    while ( e.lines.length && e.lines.at(-1).blank ) e.lines.pop();
    return [e];
  }
  // The whole box, title and all, as one run of text.
  let full = "";
  for ( let k = i; k < lines.length; k++ ) {
    const l = lines[k];
    if ( l.blank ) continue;
    if ( !l.heading ) break;
    const t = plain(l.text);
    full = /[a-z]-$/.test(full) && /^[a-z]/.test(t) ? full.slice(0, -1) + t : `${full} ${t}`.trim();
  }
  const title = full.match(/^(?:STATUS EFFECT:\s*)?([A-Z][A-Z ’'-]+(?:\s*\([A-Z, ]+\))?)\s+(?=[A-Z][a-z])/);
  if ( !title ) return [];
  e.name = headingName(title[1]);
  const text = full.slice(title[0].length).replace(/([a-z])- (?=[a-z])/g, "$1");
  for ( const para of text.split(/\s+(?=(?:Resolution|Consequence):\s)/) ) {
    if ( e.lines.length ) e.lines.push({ blank: true, heading: false, text: "", page: e.page });
    e.lines.push({ blank: false, heading: false, text: para, page: e.page });
  }
  return e.lines.length ? [e] : [];
}

/** "Fame (• to •••)" → the name, the lowest rating and the text of the rating. */
function rated(name, dots = 0) {
  const m = name.match(/\s*\(\s*(•*)\s*(?:(to|or|-|–)\s*(•*))?\s*\)\s*$/i);
  if ( !m ) return { name, rating: dots || 1, text: "" };
  const base = name.slice(0, m.index).trim();
  let low = m[1].length;
  let high = m[3]?.length ?? 0;
  // The dots are printed as a picture on a line of their own: "( TO )" above "• • • •" is • to •••.
  if ( !low && dots ) { if ( m[2] ) { low = 1; high = Math.max(1, dots - 1); } else low = dots; }
  low ||= 1;
  return { name: base, rating: Math.min(5, low), text: high ? `${"•".repeat(low)} to ${"•".repeat(high)}` : "" };
}

const groupOf = (e, s) => (s.groups && e.group.match(s.groups)?.[1]) || "";
const skillsOf = text => SKILLS.filter(k => new RegExp(`\\b${k}\\b`, "i").test(text)).map(skillKey);
const item = (type, name, page, system) => ({ kind: "item", type, name: name.trim(), page, system });

const READERS = {
  status: (lines, s) => (s.only ? boxed(lines, s.only) : split(lines, { starts: "H", ...s })).map(e => {
    const paren = e.name.match(/\s*\(([^()]*)\)\s*$/);
    const kinds = paren?.[1] ?? "";
    const name = e.name.replace(/^status effect:\s*/i, "");
    return item("statusEffect", (paren && /combat|social/i.test(kinds)) ? name.replace(/\s*\([^()]*\)\s*$/, "") : name, e.page, {
      category: /social/i.test(kinds) && !/combat/i.test(kinds) ? "social" : (/combat/i.test(kinds) ? "combat" : "general"),
      description: (/combat/i.test(kinds) && /social/i.test(kinds) ? "<p><em>Combat, Social</em></p>" : "") + html(e.lines)
    });
  }),

  area: (lines, s) => split(lines, { starts: "H", ...s }).map(e => {
    const paren = e.name.match(/\s*\(([^()]*)\)\s*$/);
    const system = { description: html(e.lines) };
    if ( paren ) system.level = titleCase(paren[1]).replace(" To ", " to ");
    return item("areaEffect", paren ? e.name.slice(0, paren.index) : e.name, e.page, system);
  }),

  tag: (lines, s) => split(lines, s).map(e => {
    let kind = s.tag;
    // "Arcane: (Weapon tag) Attacks with…"
    const said = plain(e.lines.find(l => !l.blank)?.text ?? "").match(/^\((Weapon|Armor|Tool|Vehicle) tag\)/i)?.[1].toLowerCase();
    if ( said ) kind = { weapon: "weapon", armor: "armor", tool: "gear", vehicle: "vehicle" }[said];
    return item("tag", s.suffix ? `${e.name} (${s.suffix})` : e.name, e.page, { kind, description: html(e.lines) });
  }),

  quality: (lines, s) => split(lines, s).map(e => item("quality", e.name, e.page, { description: described(e.lines) })),

  power: (lines, s) => split(lines, s).map(e => {
    const r = rated(e.name, e.dots);
    const system = { suite: s.suite ?? (groupOf(e, s) ? `${groupOf(e, s)} ${s.suiteWord ?? "Power"}` : (s.suiteWord ?? "")), rating: /•/.test(e.name) || e.dots ? r.rating : 0, cost: label(e.lines, /^Cost:\s*/), description: described(e.lines) };
    return item("power", r.name, e.page, system);
  }),

  edge: (lines, s) => split(lines, s).map(e => {
    const r = rated(e.name, e.dots);
    const system = { kind: "edge", rating: Math.min(5, r.rating), prerequisites: label(e.lines, /^Prerequisites?:\s*/), description: "" };
    system.description = (groupOf(e, s) ? `<p><em>${groupOf(e, s)} Edge</em></p>` : "") + (r.text ? `<p><strong>Rating:</strong> ${r.text}</p>` : "") + described(e.lines);
    return item("edge", r.name, e.page, system);
  }),

  /** A maneuver is a Trick with a line for its cost: "Cost: 1 hit". */
  maneuver: (lines, s) => split(lines, s).map(e => {
    const kind = e.name.match(/\s*\(([^()]*)\)\s*$/);
    const system = { category: "maneuver", cost: label(e.lines, /^Cost:\s*/), requires: label(e.lines, /^Prerequisites?:\s*/), description: "" };
    system.description = (kind ? `<p><em>${titleCase(kind[1])}</em></p>` : "") + described(e.lines);
    return item("trick", kind ? e.name.slice(0, kind.index) : e.name, e.page, system);
  }),

  path: (lines, s) => {
    let category = "";
    // Follow the titles that name each kind of Path as the entries are read.
    const marks = [];
    for ( const l of lines ) {
      if ( !l.heading ) continue;
      const name = headingName(l.text);
      const hit = s.category?.find(([re]) => re.test(name));
      if ( hit ) marks.push({ page: l.page, at: lines.indexOf(l), category: hit[1] });
    }
    const first = s.begin && s.category?.find(([re]) => re.test(s.begin.source.replace(/[\^$\\]/g, "")));
    return split(lines, s).filter(e => e.lines.some(l => /^(Skills|Major Path Attributes|Minor Path Attributes):/.test(plain(l.text)))).map(e => {
      const at = lines.indexOf(e.lines.find(l => !l.blank));
      category = marks.filter(m => m.at < at).at(-1)?.category ?? first?.[1] ?? "";
      const major = label(e.lines, /^Major Path Attributes:\s*/);
      const minor = label(e.lines, /^Minor Path Attributes:\s*/);
      const system = {
        game: GAME, category: [s.setting, category].filter(Boolean).join(": "), major: Boolean(major) && !minor,
        skills: skillsOf(label(e.lines, /^Skills:\s*/)),
        arenas: [major && `Major: ${major}`, minor && `Minor: ${minor}`].filter(Boolean).join("; "),
        contacts: label(e.lines, /^(?:Major Path |Minor Path )?Contacts:\s*/),
        description: html(e.lines)
      };
      return item("path", e.name, e.page, system);
    });
  },

  /** Relics and the like: a thing with a name and what it does. */
  gear: (lines, s) => split(lines, s).map(e => item("equipment", e.name, e.page, {
    kind: "gear", enhancement: 0, armor: 0, tags: s.tags ?? "", description: described(e.lines, "Activation|Prerequisites?|Cost|Effects?")
  })),

  /**
   * A suite of powers set as a ladder: a title, then "•• Name: what it does" for each step. The core that opens a
   * ladder may also give a "Passive:" benefit.
   */
  nodes: (lines, s) => {
    const out = [];
    let suite = "";
    let current = null;
    const NODE = /^([•Y]{1,5})\s+([A-Z][^:]{1,48}):\s*(.*)$/;
    for ( let i = 0; i < lines.length; i++ ) {
      const l = lines[i];
      if ( l.blank ) continue;
      const t = plain(l.text);
      const node = t.match(NODE);
      const next = lines.slice(i + 1).find(x => !x.blank);
      if ( node ) { out.push(current = { name: node[2], rating: node[1].length, suite, page: l.page, text: [node[3]] }); continue; }
      const passive = t.match(/^Passive:\s*(.*)$/);
      if ( passive ) { out.push(current = { name: `${suite} (Passive)`, rating: 0, suite, page: l.page, text: [passive[1]] }); continue; }
      // A suite's title: large type, or a short line of its own above the text that introduces it.
      const own = !l.heading && /^[A-Z][\w’'-]+(?: [A-Z][\w’'-]+){0,3}$/.test(t) && lines[i - 1]?.blank !== false && next && !NODE.test(plain(next.text));
      if ( (l.heading && titleLike(t) && !sidebarLike(l)) || own ) { suite = headingName(l.text); current = null; continue; }
      if ( l.heading ) continue;
      if ( current ) current.text.push(l.text);
    }
    return out.map(e => {
      const body = e.text.reduce((a, b) => (/[a-z]-$/.test(plain(a)) ? plain(a).slice(0, -1) + plain(b) : `${a} ${b}`), "").trim();
      return item("power", e.name, e.page, { suite: [s.suiteWord, e.suite].filter(Boolean).join(": "), rating: e.rating, cost: "", description: html([body]) });
    });
  },

  tricks: (lines, s) => readTricks(lines, s),

  antagonist: (lines, s, warnings) => readStatBlocks(lines.map(l => ((!l.heading && !l.blank && capsName(l.text) && (plain(l.text).length <= 44)) ? { ...l, heading: true } : l)), warnings, { game: GAME })
};

/* -------------------------------------------- */
/*  Tricks                                      */
/* -------------------------------------------- */

/**
 * Tricks are printed in a line each, in the text or in a box of larger type: a name, its cost in hits, and what it
 * does. Each is read to the end of its paragraph.
 */
function readTricks(lines, s) {
  const out = [];
  let group = s.group ?? "";
  let category = s.category;
  let current = null;
  for ( let i = 0; i < lines.length; i++ ) {
    const l = lines[i];
    const t = plain(l.text);
    if ( l.blank ) {
      // In a box every line stands apart; in the text a blank line ends the Trick.
      if ( current && !current.boxed ) current = null;
      continue;
    }
    // "MELEE TRICKS" and "RANGED TRICKS" sort the Tricks of a fight.
    if ( /^(MELEE|CLOSE COMBAT) TRICKS$/.test(t) ) { category = "closeCombat"; group = "Melee"; current = null; continue; }
    if ( /^RANGED TRICKS$/.test(t) ) { category = "ranged"; group = "Ranged"; current = null; continue; }
    // A box's title can run into its first Trick: "…apply to any action: Assist (2 hits): You may…".
    const m = t.replace(/^Tricks:\s*/, "").match(TRICK) ?? (l.heading ? t.replace(/^.*?:\s+(?=[A-Z][\w’' -]{1,44}\s*\(\d[^()]*hits?\))/, "").match(TRICK) : null);
    if ( m ) {
      current = { name: m[1].trim(), cost: m[2].trim(), page: l.page, group, category, boxed: Boolean(l.heading), text: [m[3]] };
      out.push(current);
      continue;
    }
    if ( l.heading && titleLike(t) && !sidebarLike(l) ) {
      const name = headingName(l.text);
      if ( s.split?.[0].test(name) ) category = s.split[1];
      const g = s.groups && name.match(s.groups);
      if ( g ) group = `${g[1]} ${s.group ?? (s.category === "move" ? "Move" : "")}`.trim();
      current = null;
      continue;
    }
    if ( current && (Boolean(l.heading) === current.boxed) ) current.text.push(l.text);
    else current = null;
  }
  return out.map(e => {
    let body = e.text.reduce((a, b) => (/[a-z]-$/.test(a) ? a.slice(0, -1) + plain(b) : `${a} ${plain(b)}`), "").trim();
    if ( e.boxed ) body = body.replace(/([a-z])- (?=[a-z])/g, "$1");
    return item("trick", e.name, e.page, {
      category: e.category, cost: e.cost, requires: "",
      description: (e.group ? `<p><em>${e.group}</em></p>` : "") + html([body])
    });
  }).filter(e => e.system.description.length > 20);
}
