/**
 * At the Gates: read the core rulebook chapter by chapter. Each part of the book is laid out its own way, so
 * each has its own reader: Paths, status and area effects, tags, techniques (Arts), spells (Pillars), and the
 * antagonist chapter with its qualities, arts and creatures.
 *
 * Which reader a page gets comes from its printed page number. Text pasted without page numbers is read by
 * looking at what it holds: Keywords lines make spells, Prerequisite lines under an Art make techniques, and so on.
 * Page numbers below are those printed in the book.
 */

import { paragraphs, titleCase } from "../parse.mjs";
import { SKILLS, skillKey, plain, headingName, readLines, nextFilled, capsName, html, readStatBlocks, joinAcrossSections, readEquipmentTables, bookTricks } from "./common.mjs";

export const BOOK = "At the Gates";

const SECTIONS = [
  { from: 82, to: 86, kind: "heritage" },
  { from: 87, to: 90, kind: "upbringing" },
  { from: 93, to: 111, kind: "profession" },
  { from: 116, to: 119, kind: "advanced" },
  { from: 130, to: 133, kind: "status" },
  { from: 137, to: 140, kind: "area" },
  { from: 153, to: 154, kind: "tags" },
  { from: 159, to: 161, kind: "equipment" },
  { from: 168, to: 186, kind: "technique" },
  { from: 187, to: 211, kind: "spell" },
  { from: 227, to: 230, kind: "quality" },
  { from: 230, to: 235, kind: "art" },
  { from: 238, to: 267, kind: "antagonist" }
];

/** Does this text look like At the Gates? Used when the importer is left to choose. */
export function looksLike(text) {
  let score = 0;
  if ( /Keywords:\s*\*?(Dynamic|Elevated|Iconic)/i.test(text) ) score++;
  if ( /Template:\s*(Grunt|Adept|Elite|Archon)/i.test(text) ) score++;
  if ( /\bEchelon\b/.test(text) && /\b(Readiness|Desperation):/.test(text) ) score++;
  if ( /the (pillar|art) of (anima|cognition|elementalism|transformation|succor|motion|control|command|might)/i.test(text) ) score++;
  if ( /At the Gates/.test(text) && /Everend|Gaia/.test(text) ) score++;
  return score >= 2;
}

/* -------------------------------------------- */
/*  Lines                                       */
/* -------------------------------------------- */

const sectionOf = page => (page === null ? null : SECTIONS.filter(s => (page >= s.from) && (page <= s.to)).map(s => s.kind));

/* -------------------------------------------- */
/*  Parser                                      */
/* -------------------------------------------- */

/**
 * @param {string} text
 * @returns {{entries: object[], warnings: string[]}}
 */
export function parseAtG(text) {
  const lines = readLines(text);
  const warnings = [];
  const entries = [];
  const paged = lines.some(l => l.page !== null);
  if ( !paged ) warnings.push("At the Gates: the text has no page numbers, so each part is recognised by what it holds. Reading the PDF keeps the page numbers.");

  // Group consecutive lines by the reader their page calls for. Unpaged text goes to every reader that can use it.
  const groups = [];
  for ( const line of lines ) {
    const kinds = paged ? (sectionOf(line.page) ?? []) : ["guess"];
    const key = kinds.join("+");
    let g = groups.at(-1);
    if ( !g || (g.key !== key) ) groups.push(g = { key, kinds, lines: [] });
    g.lines.push(line);
  }
  joinAcrossSections(groups);
  for ( const g of groups ) {
    for ( const kind of g.kinds ) {
      const read = READERS[kind];
      if ( read ) entries.push(...read(g.lines, warnings));
    }
  }
  // Tricks stand all over the book: in the rules, in boxes, and inside what grants them.
  entries.push(...bookTricks(lines, entries));
  // A Sovereign's Tricks are for those who summoned it, as a lesser daemon's magic is.
  const sovereigns = new Map(entries.filter(e => e.system?.role === "Sovereign").map(e => [e.name, e.name.split(",")[0].trim()]));
  for ( const e of entries ) {
    const owner = (e.type === "trick") && e.system.requires.match(/^Has:\s*(.+)$/)?.[1];
    if ( owner && sovereigns.has(owner) ) { e.system.requires = `Summoned: ${sovereigns.get(owner)}`; e.system.category = "spell"; }
  }
  return { entries, warnings };
}

/** Readers by section. Each takes lines and returns entries. */
const READERS = {
  heritage: lines => readHeritage(lines),
  upbringing: lines => readUpbringing(lines),
  profession: lines => readProfessions(lines),
  advanced: lines => readAdvanced(lines),
  status: lines => readCapsEntries(lines, "statusEffect"),
  area: lines => readCapsEntries(lines, "areaEffect"),
  tags: lines => readTags(lines),
  equipment: lines => readEquipmentTables(lines, { game: "atg" }),
  technique: lines => readTechniques(lines),
  spell: lines => readSpells(lines),
  quality: lines => readCapsEntries(lines, "quality"),
  art: lines => readCapsEntries(lines, "art"),
  // The Sovereigns close the chapter (p.264 on) without stat blocks of their own.
  antagonist: (lines, warnings) => [...readAntagonists(lines, warnings), ...readSovereigns(lines.filter(l => l.page >= 264))],
  guess: (lines, warnings) => {
    const text = lines.map(l => l.text).join("\n");
    const out = [];
    if ( /^Keywords:/m.test(text) ) out.push(...readSpells(lines));
    if ( /^Prerequisites?:/m.test(text) && /\b(Readiness|Desperation):/.test(text) ) out.push(...readTechniques(lines));
    if ( /^(Template|Primary Pool):/m.test(text) ) out.push(...readAntagonists(lines, warnings));
    if ( /^Type:\s*(Reaction|Simple|Reflexive)/m.test(text) ) out.push(...readCapsEntries(lines, "art"));
    if ( /^Resolution:/m.test(text) ) out.push(...readCapsEntries(lines, "statusEffect"));
    if ( /^Consequence:/m.test(text) ) out.push(...readCapsEntries(lines, "areaEffect"));
    if ( !out.length ) warnings.push("At the Gates: nothing in this text was recognised. Choose the generic layout to read it by its headings instead.");
    return out;
  }
};

/* -------------------------------------------- */
/*  Paths                                       */
/* -------------------------------------------- */

/** Read "Attributes:", "Skills:", "Technique(s):", "Magic:", "Pillars:", "Starting Equipment:" into Path fields. */
function pathFields(lines, system) {
  const joined = [];
  for ( const l of lines ) {
    if ( l.blank ) continue;
    if ( /^[A-Z][A-Za-z ]{2,25}:\s/.test(plain(l.text)) || !joined.length ) joined.push(plain(l.text));
    else if ( /^(Attributes|Skills|Techniques?|Magic|Pillars?|Starting Equipment)\s*:/.test(joined.at(-1)) && !/[.]$/.test(joined.at(-1)) ) {
      joined[joined.length - 1] = /[a-z]-$/.test(joined.at(-1)) ? joined.at(-1).slice(0, -1) + l.text : `${joined.at(-1)} ${plain(l.text)}`;
    }
    else joined.push(plain(l.text));
  }
  for ( const t of joined ) {
    const m = t.match(/^(Attributes|Skills|Techniques?|Magic|Pillars?|Starting Equipment)\s*:\s*(.*)$/);
    if ( !m ) continue;
    const [, label, value] = m;
    if ( label === "Attributes" ) system.arenas = value;
    else if ( label === "Skills" ) system.skills = SKILLS.filter(s => new RegExp(`\\b${s}\\b`, "i").test(value)).map(skillKey);
    else if ( /^Technique/.test(label) ) {
      system.techniques = value;
      const art = value.match(/more from ([A-Z][a-z]+)/)?.[1] ?? value.match(/\(([A-Z][a-z]+) Art\)/)?.[1];
      if ( art ) system.art = art;
    }
    else if ( /^(Magic|Pillar)/.test(label) ) system.magic = value;
    else if ( label === "Starting Equipment" ) system.equipment = value;
  }
  return system;
}

/** Heritage: a nation, then two focuses (". PRACTICAL MAGIC"), each its own Path. */
function readHeritage(lines) {
  const out = [];
  let nation = null;
  let focus = null;
  const finish = () => {
    if ( !nation || !focus ) return;
    const system = pathFields(focus.lines, { game: "atg", category: "Heritage", major: false });
    system.description = `${html(nation.intro)}<h3>${focus.name}</h3>${html(focus.lines)}`;
    out.push({ kind: "item", type: "path", name: `${nation.name} (${focus.name})`, page: focus.page, system });
    focus = null;
  };
  for ( const l of lines ) {
    const caps = !l.heading && /^[.€]\s/.test(l.text) && capsName(l.text);
    if ( l.heading ) {
      const name = headingName(l.text);
      // A nation's name is a word or two; anything else in larger type (a sidebar, a stray line) is not one.
      if ( /path|step|guide|example/i.test(name) || (name.length > 30) || !/^[A-Z][A-Za-z’' -]+$/.test(name) ) { if ( !/^[A-Z][A-Za-z’' -]+$/.test(name) && focus ) continue; finish(); nation = null; continue; }
      finish();
      nation = { name, intro: [], page: l.page };
    }
    else if ( caps && nation ) { finish(); focus = { name: titleCase(caps), lines: [], page: l.page }; }
    else if ( focus ) focus.lines.push(l);
    else if ( nation ) nation.intro.push(l);
  }
  finish();
  return out;
}

/** Upbringing: one Path per heading, with its Attributes, Skills and Perks. */
function readUpbringing(lines) {
  const out = [];
  let path = null;
  const finish = () => {
    if ( !path || !path.lines.some(l => /^Skills:/.test(plain(l.text))) ) { path = null; return; }
    const system = pathFields(path.lines, { game: "atg", category: "Upbringing", major: false });
    system.description = html(path.lines);
    out.push({ kind: "item", type: "path", name: path.name, page: path.page, system });
    path = null;
  };
  for ( const l of lines ) {
    if ( l.heading ) {
      finish();
      const name = headingName(l.text);
      if ( !/path|step|select|example/i.test(name) && (name.length <= 30) ) path = { name, lines: [], page: l.page };
    }
    else if ( path ) path.lines.push(l);
  }
  finish();
  return out;
}

/** Professions: the write-up from the profession's title ("DIVINER") to the end of its "Diviner Path" block. */
function readProfessions(lines) {
  const out = [];
  const titles = ["Diviner", "Harrier", "Mage", "Warlord", "Warrior"];
  let current = null;
  let block = null;
  const finish = () => {
    if ( current && block ) {
      const system = pathFields(block, { game: "atg", category: "Profession", major: true });
      system.description = html(current.lines.filter(l => !/❚/.test(l.text)));
      out.push({ kind: "item", type: "path", name: current.name, page: current.page, system });
    }
    current = null;
    block = null;
  };
  for ( const l of lines ) {
    if ( l.heading ) {
      const name = headingName(l.text);
      if ( titles.includes(name) ) { finish(); current = { name, lines: [], page: l.page }; continue; }
      if ( /^\w+ path$/i.test(name) && current ) { block = []; current.lines.push({ ...l, heading: false, text: `**${name}**` }); continue; }
      if ( block ) { finish(); continue; }
      current?.lines.push({ ...l, heading: false, text: `**${name}**` });
      continue;
    }
    block?.push(l);
    current?.lines.push(l);
  }
  finish();
  return out;
}

/** Advanced professions: Prerequisites, write-up, Technique (with its Art), Pillars and a Perk. */
function readAdvanced(lines) {
  const out = [];
  const names = ["Archmage", "Assassin", "Champion", "Sage", "Tactician"];
  let current = null;
  const finish = () => {
    if ( !current ) return;
    const system = pathFields(current.lines, { game: "atg", category: "Advanced Profession", major: true });
    const pre = current.lines.map(l => plain(l.text)).join(" ").match(/Prerequisites?:\s*(.*?\.)/)?.[1];
    if ( pre ) system.prerequisites = pre;
    system.description = html(current.lines.filter(l => !/^(Primary|Secondary) Role:/.test(l.text) && !/❚/.test(l.text)));
    out.push({ kind: "item", type: "path", name: current.name, page: current.page, system });
    current = null;
  };
  for ( const l of lines ) {
    const name = l.heading ? headingName(l.text) : "";
    if ( l.heading && names.includes(name) ) { finish(); current = { name, lines: [], page: l.page }; continue; }
    if ( l.heading && /^Starting at Higher|^Echelon \d/i.test(name) ) { finish(); continue; }
    if ( l.heading && / role$/i.test(name) ) continue;
    if ( current ) current.lines.push(l.heading ? { ...l, text: `**${name}**` } : l);
  }
  finish();
  return out;
}

/* -------------------------------------------- */
/*  ALL-CAPS entries                            */
/* -------------------------------------------- */

/**
 * Status effects, area effects, antagonist qualities and arts: a name line in capitals, then its text.
 * "(COMBAT)" and "(MINOR)" in the name give the category or level; "(1–3)" stays in the name.
 */
function readCapsEntries(lines, kind) {
  const out = [];
  let entry = null;
  let group = "";
  // Qualities and arts are listed under small headings: Attack, Defense, Social, Utility, Banes, Movement.
  const finish = () => {
    if ( !entry ) return;
    const kept = entry.lines;
    if ( !kept.some(l => !l.blank) ) { entry = null; return; }
    const system = { description: html(kept) };
    let name = titleCase(entry.name).replace(/\s+/g, " ");
    const paren = name.match(/\s*\(([^()]*)\)\s*$/);
    if ( kind === "statusEffect" ) {
      system.category = /social/i.test(paren?.[1] ?? "") ? "social" : (/combat/i.test(paren?.[1] ?? "") ? "combat" : "general");
      if ( paren && /combat|social/i.test(paren[1]) ) name = name.slice(0, paren.index);
    }
    if ( kind === "areaEffect" && paren && /minor|moderate|major/i.test(paren[1]) ) {
      system.level = titleCase(paren[1]).replace(" To ", " to ");
      name = name.slice(0, paren.index);
    }
    const type = (kind === "art") ? "power" : kind;
    if ( kind === "art" ) {
      system.suite = "Antagonist Art";
      const cost = kept.map(l => plain(l.text)).find(t => /^Type:/.test(t));
      if ( cost ) system.cost = cost.replace(/^Type:\s*/, "");
    }
    if ( group && (kind === "quality" || kind === "art") ) system.description = `<p><em>${group}</em></p>${system.description}`;
    out.push({ kind: "item", type, name: name.trim(), page: entry.page, system });
    entry = null;
  };
  let started = (kind !== "art") || !lines.some(l => l.heading && /^arts$/i.test(headingName(l.text)));
  for ( const l of lines ) {
    if ( l.heading ) {
      const name = headingName(l.text);
      // The arts of antagonists start at their own heading; qualities stop there.
      if ( /^arts$/i.test(name) ) { finish(); if ( kind === "quality" ) return out; started = true; group = ""; continue; }
      if ( /^principles|^which|^how often|^example/i.test(name) ) { finish(); if ( (kind === "art") && started ) return out; continue; }
      if ( name.length <= 20 ) { finish(); group = name; }
      continue;
    }
    if ( !started ) continue;
    const caps = capsName(l.text);
    // Status and area effects are marked with a dingbat; table headings in capitals are not.
    const marked = !["statusEffect", "areaEffect"].includes(kind) || /^[.€]\s/.test(plain(l.text));
    const level = (kind !== "areaEffect") || /\((MINOR|MODERATE|MAJOR)/.test(caps ?? "");
    if ( caps && marked && level && !/^(TYPE|PREREQUISITES?|INJURY|COMPLICATION|RESOLUTION|CONSEQUENCE)\b/.test(caps) ) { finish(); entry = { name: caps, lines: [], page: l.page }; continue; }
    entry?.lines.push(l);
  }
  finish();
  return out;
}

/** Tags: "• Name: (Magical) what it does." under Weapons, Armor and Tools. */
function readTags(lines) {
  const out = [];
  let kind = "weapon";
  let tag = null;
  const finish = () => { if ( tag ) out.push({ kind: "item", type: "tag", name: tag.name, page: tag.page, system: { kind: tag.kind, description: html(tag.lines) } }); tag = null; };
  for ( const l of lines ) {
    if ( l.heading ) {
      const name = headingName(l.text).toLowerCase();
      if ( /weapon/.test(name) ) kind = "weapon";
      else if ( /armou?r/.test(name) ) kind = "armor";
      else if ( /tool/.test(name) ) kind = "gear";
      finish();
      continue;
    }
    const m = l.text.match(/^•\s+\*?([A-Z][A-Za-z’' -]{1,30}?)\*?:\s*(.*)$/);
    if ( m ) { finish(); tag = { name: m[1].trim(), kind, page: l.page, lines: [m[2]] }; continue; }
    if ( /^•\s/.test(l.text) ) { finish(); continue; }
    if ( tag && !l.blank ) tag.lines.push(l);
    else if ( tag && l.blank ) tag.lines.push("");
  }
  finish();
  // A tag printed for weapons, armor and tools alike gets its kind in the name, so each can be imported.
  const label = { weapon: "Weapon", armor: "Armor", gear: "Tool" };
  const count = {};
  for ( const t of out ) count[t.name] = (count[t.name] ?? 0) + 1;
  for ( const t of out ) if ( count[t.name] > 1 ) t.name = `${t.name} (${label[t.system.kind]})`;
  return out;
}

/* -------------------------------------------- */
/*  Techniques                                  */
/* -------------------------------------------- */

/** "THE ART OF SUCCOR" or "THE KILLING ART" names an Art; each technique under it has a Prerequisite line. */
function readTechniques(lines) {
  const out = [];
  let art = "";
  let artEntry = null;
  let tech = null;
  const finish = () => {
    if ( tech ) {
      const system = { art, prerequisites: "", readiness: "", desperation: "", cost: "" };
      const keep = [];
      let field = null;
      for ( const l of tech.lines ) {
        const t = plain(l.text);
        const m = t.match(/^(Prerequisites?|Readiness|Desperation):\s*(.*)$/);
        if ( m ) {
          field = m[1].startsWith("Prereq") ? "prerequisites" : m[1].toLowerCase();
          system[field] = m[2];
          continue;
        }
        // A labelled line runs on until its sentence ends; a prerequisite runs on after a comma or a word.
        const open = field && !l.blank && ((field === "prerequisites")
          ? (!l.text.startsWith("*") && (/,$/.test(system[field]) || !/\d$/.test(system[field])) && (t.length < 60))
          : !/[.!?)]$/.test(system[field].trim()));
        if ( open ) { system[field] += /[a-z]-$/.test(system[field]) && /^[a-z]/.test(t) ? t : ` ${t}`; if ( /[a-z]-[a-z]/.test(system[field]) ) system[field] = system[field].replace(/([a-z])- ?([a-z])/g, "$1$2"); continue; }
        field = null;
        keep.push(l);
      }
      const cost = keep.map(l => plain(l.text)).join(" ").match(/\bSpend (\d+ Momentum)/i);
      if ( cost ) system.cost = cost[1];
      for ( const k of ["readiness", "desperation", "prerequisites"] ) system[k] = system[k].replace(/\s+/g, " ").trim();
      system.description = html(keep);
      out.push({ kind: "item", type: "technique", name: tech.name, page: tech.page, system });
      tech = null;
    }
  };
  const finishArt = () => {
    if ( artEntry?.lines.some(l => !l.blank) ) out.push({ kind: "item", type: "rule", name: artEntry.name, page: artEntry.page, system: { category: "Art", description: html(artEntry.lines) } });
    artEntry = null;
  };
  for ( let i = 0; i < lines.length; i++ ) {
    const l = lines[i];
    if ( !l.heading ) { (tech ?? artEntry)?.lines.push(l); continue; }
    let name = headingName(l.text);
    const artName = name.match(/^the art of (.+)$/i)?.[1] ?? name.match(/^the (\w+) art$/i)?.[1];
    if ( artName ) { finish(); finishArt(); art = titleCase(artName); artEntry = { name: `The ${/^the art of/i.test(name) ? `Art of ${art}` : `${art} Art`}`, lines: [], page: l.page }; continue; }
    // A technique's name can break over two heading lines.
    let j = nextFilled(lines, i);
    if ( (j > 0) && lines[j].heading && !/^Prerequisites?:/.test(lines[j].text) ) {
      const k = nextFilled(lines, j);
      if ( (k > 0) && /^Prerequisites?:/.test(plain(lines[k].text)) ) { name = `${name} ${headingName(lines[j].text)}`; i = j; j = k; }
    }
    if ( (j > 0) && /^Prerequisites?:/.test(plain(lines[j].text)) ) { finish(); finishArt(); tech = { name, page: l.page, lines: [] }; continue; }
    // Any other heading (ARTS, ADVANCED ARTS, a sidebar) ends what came before.
    finish();
    finishArt();
  }
  finish();
  finishArt();
  return out;
}

/* -------------------------------------------- */
/*  Spells                                      */
/* -------------------------------------------- */

/** "THE PILLAR OF ANIMA", then Blocks ("= Death"), then spells with a Keywords line and ADVANCEMENTS. */
function readSpells(lines) {
  const out = [];
  let pillar = "";
  let block = "";
  let spell = null;
  let sidebar = false;
  const finish = () => {
    if ( !spell ) return;
    const system = { game: "atg", pillar, block, cooldown: "elevated", echelon: 1, level: 1 };
    const keep = [];
    const adv = spell.lines.slice(spell.advAt ?? spell.lines.length);
    for ( const l of spell.lines.slice(0, spell.advAt ?? spell.lines.length) ) {
      const t = plain(l.text);
      if ( /^Keywords?:/i.test(t) ) {
        const word = t.match(/dynamic|elevated|iconic/i)?.[0].toLowerCase();
        if ( word ) system.cooldown = word;
        keep.push(l);
        continue;
      }
      if ( /^Prerequisites?:/i.test(t) ) {
        const e = t.match(/Echelon\s*(\d)/i)?.[1];
        if ( e ) system.echelon = Math.min(5, Number(e));
        keep.push(l);
        continue;
      }
      keep.push(l);
    }
    for ( const p of paragraphs(adv.map(l => (l.blank ? "" : l.text))) ) {
      const m = p.text.match(/^(•{2,5})\s*(.*)$/);
      if ( m ) system[`advancement${m[1].length}`] = plain(m[2]);
      else if ( system.advancement2 ) {
        const last = [5, 4, 3, 2].find(n => system[`advancement${n}`]);
        system[`advancement${last}`] += ` ${plain(p.text)}`;
      }
    }
    system.description = html(keep);
    out.push({ kind: "item", type: "spell", name: spell.name, page: spell.page, system });
    spell = null;
  };
  for ( let i = 0; i < lines.length; i++ ) {
    const l = lines[i];
    if ( !l.heading ) {
      sidebar = false;
      if ( spell ) spell.lines.push(l);
      continue;
    }
    if ( /^#*\s*advancements?:?$/i.test(plain(l.text)) ) { if ( spell ) spell.advAt ??= spell.lines.length; continue; }
    const name = headingName(l.text);
    const pillarName = name.match(/^the pillar of (\w+)$/i)?.[1];
    if ( pillarName ) { finish(); pillar = titleCase(pillarName); block = ""; continue; }
    if ( /^[=€]\s/.test(plain(l.text)) ) { finish(); block = titleCase(name); continue; }
    const j = nextFilled(lines, i);
    if ( (j > 0) && /^Keywords?:/i.test(plain(lines[j].text)) ) { finish(); spell = { name, page: l.page, lines: [] }; continue; }
    // Several heading lines in a row are a sidebar box: step over it and carry on with the spell.
    if ( sidebar || ((j > 0) && lines[j].heading) ) { sidebar = true; continue; }
    finish();
  }
  finish();
  return out;
}

/* -------------------------------------------- */
/*  Antagonists                                 */
/* -------------------------------------------- */

const SKIP = /^(creatures|of gaia|daemons|lesser daemons|adepts|elites|archons|sovereigns)$/i;
const readAntagonists = (lines, warnings) => readStatBlocks(lines, warnings, { game: "atg", skip: SKIP });

/**
 * Sovereigns (p.264–267) have no stat block: each is a name ("Angitia, the Venomous Salvation"), a description,
 * the Effects it lays on the Area and the tags of its Outburst. All of them share the Sovereign Outburst, an
 * attack of 14 dice with +5 Enhancement, which each one is given as a power.
 */
function readSovereigns(lines) {
  const out = [];
  const outburst = [];
  let reading = null;
  let current = null;
  for ( const l of lines ) {
    const name = l.heading ? headingName(l.text) : "";
    if ( name && /^sovereign outburst$/i.test(name) ) { reading = "outburst"; current = null; continue; }
    if ( name && /^[A-Z][\w’'-]+, the [A-Z][\w’' -]+$/.test(name) ) {
      reading = "sovereign";
      current = { name, page: l.page, lines: [] };
      out.push(current);
      continue;
    }
    if ( l.heading && !l.blank ) { if ( reading === "outburst" ) reading = null; continue; }
    if ( reading === "outburst" ) outburst.push(l);
    else if ( (reading === "sovereign") && current ) current.lines.push(l);
  }
  const power = outburst.some(l => !l.blank)
    ? [{ type: "power", name: "Sovereign Outburst", system: { suite: "Sovereign", rating: 0, cost: "", description: html(outburst.filter(l => !/^Type:/i.test(plain(l.text)))) } }]
    : [];
  return out.map(e => {
    const body = e.lines.filter(l => !/^Outburst Tags:/i.test(plain(l.text)));
    const tags = plain(e.lines.find(l => /^Outburst Tags:/i.test(plain(l.text)))?.text ?? "").replace(/^Outburst Tags:\s*/i, "");
    return {
      kind: "antagonist", name: e.name, page: e.page,
      system: {
        game: "atg", role: "Sovereign", drive: "", soul: "",
        pools: { primary: { value: 14, actions: "Sovereign Outburst" }, secondary: { value: 0, actions: "" }, desperation: { value: 0, actions: "" } },
        enhancement: "+5 to the Sovereign Outburst", extras: tags ? `Outburst Tags: ${tags}` : "",
        notes: html(body)
      },
      items: structuredClone(power)
    };
  }).filter(e => e.system.notes.length > 40);
}
