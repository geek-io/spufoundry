/**
 * Turn pasted rulebook text into item and antagonist data. No Foundry code here, so it can be tested alone.
 *
 * Three kinds of input are understood:
 *  - marked blocks, the same format as packs/_source:  [edge] Name | p.7 | rating=3
 *  - rulebook text, split into entries at headings
 *  - antagonist stat blocks (Primary Pool: 8 (...), Defense: 2, ...)
 */

import { parseAtG, looksLike as looksLikeAtG } from "./books/atg.mjs";
import { parseCurseborne, looksLike as looksLikeCurseborne } from "./books/curseborne.mjs";
import { parseTWB, looksLike as looksLikeTWB } from "./books/twb.mjs";
import { parseCore, looksLike as looksLikeCore } from "./books/core.mjs";
import { parseSteamWars, looksLike as looksLikeSteamWars } from "./books/steamwars.mjs";
import { parseJadestorm, looksLike as looksLikeJadestorm } from "./books/jadestorm.mjs";
import { parseMonsterKingdoms, looksLike as looksLikeMonsterKingdoms } from "./books/monsterkingdoms.mjs";
import { parseAny } from "./books/any.mjs";
import { readCharacterSheets, hasSheets } from "./books/characters.mjs";
import { readLines } from "./books/common.mjs";
import { fileEntries as fileFolders } from "./folders.mjs";

export const ITEM_TYPES = ["path", "edge", "power", "trick", "equipment", "quality", "statusEffect", "areaEffect", "tag", "rule", "technique", "spell"];

/** Book layouts with a reader of their own. "generic" reads any book by its headings. */
export const LAYOUTS = ["auto", "any", "generic", "core", "atg", "curseborne", "twb", "sw", "jadestorm", "mk"];

const DOT = "•";
const NUMBERS = new Set(["rating", "enhancement", "armor", "rank", "echelon", "level"]);
const BOOLEANS = new Set(["major", "equipped"]);
const LABEL = /^([A-Z][A-Za-z’' /()&-]{1,40}):\s+/;
const CAPS_HEADING = /^[A-Z0-9][A-Z0-9 '’&,:/()!?.×+•–-]*$/;
const TRICK_LINE = /^([A-Z][^:(]{1,50}?)\s*\((\d(?:\s*(?:-|–|or|to)\s*\d)?)\s*hits?\):\s*(.*)$/;
const BULLET = /^(?:[•●▪‣*-]|Y)\s+(?=\S)/;

/** Small capitals read back as "BlooD KIngs" or "drAgoNS". */
const oddCase = s => s.split(/\s+/).some(w => /[a-z][A-Z]/.test(w) || /^[a-z]+[A-Z]/.test(w));
const shouting = s => { const letters = s.replace(/[^A-Za-z]/g, ""); return (letters.length > 1) && (s.replace(/[^A-Z]/g, "").length >= letters.length * 0.6) };
const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\*(.+?)\*/g, "<em>$1</em>");
export const titleCase = s => s.toLowerCase().replace(/(^|[\s(/-])([a-zà-ÿ])/g, (m, a, b) => a + b.toUpperCase())
  .replace(/\b(And|Or|Of|The|To|In|On|A|An|For|From|With)\b/g, (m, w, i) => (i ? w.toLowerCase() : w));

/** PDFs often give rating dots as the letter Y. Turn runs of them back into dots. */
function fixDots(line) {
  return line
    .replace(/\bY{2,5}\b/g, m => DOT.repeat(m.length))
    .replace(/\(Y(?=\s+TO\b|\))/gi, `(${DOT}`)
    .replace(/\bAt Y\b/g, `At ${DOT}`);
}

/**
 * Split text into trimmed lines with dots repaired. A line like [[p.7]] (written by the PDF reader) is
 * removed and sets the page of the lines after it; lines.pages[i] is the page of lines[i].
 * Page numbers, running headers and footers are dropped unless furniture is false.
 */
function toLines(text, { book = "", furniture = true } = {}) {
  const lines = [];
  lines.pages = [];
  let page = "";
  const rawLines = text.replace(/\r/g, "").split("\n").map(l => l.replace(/\s+/g, " ").trim());
  // Running headers: the book's title, and any ALL-CAPS line that turns up three times or more.
  const flat = l => l.toLowerCase().replace(/[^a-z0-9]/g, "");
  const title = flat(book.replace(/^.*?:\s*/, ""));
  const seen = {};
  for ( const l of rawLines ) {
    const t = l.replace(/^#+\s*/, "");
    if ( CAPS_HEADING.test(t) && t.replace(/[^A-Z]/g, "").length >= 3 ) seen[t] = (seen[t] ?? 0) + 1;
  }
  for ( const raw of rawLines ) {
    const marker = raw.match(/^\[\[p\.(\d+)\]\]$/);
    if ( marker ) { page = marker[1]; continue; }
    if ( furniture && raw ) {
      const t = raw.replace(/^#+\s*/, "");
      const header = (title && flat(t) === title) || (seen[t] >= 3);
      const footer = /^\d{1,3}$/.test(t) || /^[A-Z][A-Za-z’' |&-]{2,40}\s+\d{1,3}$/.test(t) || /^\d{1,3}\s+[A-Z][A-Za-z '’&:-]{2,40}$/.test(t);
      if ( header || footer ) continue;
    }
    // A "#" mark from the PDF reader only means larger type. Stat lines, labels and sentences are not headings.
    let line = raw;
    const marked = raw.match(/^#+\s*(.*)$/);
    if ( marked && (/^(?:[A-Z][A-Za-z’' ]{1,30}):\s/.test(marked[1]) || /[.,;]$/.test(marked[1]) || /^[a-z]/.test(marked[1]) || /^[^(]*\)$/.test(marked[1])) ) line = marked[1];
    lines.push(fixDots(line));
    lines.pages.push(page);
  }
  return lines;
}

/** Is this line written like a title: Every Main Word Capitalised, or ALL CAPS? */
function titleLike(line) {
  if ( !line || line.length > 60 || /[.,;:!?”"]$/.test(line) || /^[“"(]/.test(line) ) return false;
  const words = line.split(" ");
  if ( words.length > 8 ) return false;
  return words.every(w => /^[A-Z0-9À-Þ(]/.test(w) || /^(a|an|and|at|by|de|for|from|in|of|on|or|the|to|with)$/.test(w));
}

/** Join wrapped lines into paragraphs and list items. Returns [{list: boolean, text}]. */
export function paragraphs(lines, { dehyphenate = true } = {}) {
  const lengths = lines.filter(Boolean).map(l => l.length).sort((a, b) => a - b);
  const typical = lengths[Math.floor(lengths.length * 0.7)] ?? 0;
  const out = [];
  let current = null;
  let previous = "";
  for ( const line of lines ) {
    if ( !line ) { current = null; previous = ""; continue; }
    const bullet = line.match(BULLET);
    const dotted = /^•+\s/.test(line);
    const shortEnd = /[.!?:”"]$/.test(previous) && (previous.length < typical * 0.8);
    const startsNew = !current || bullet || dotted || /^(Prerequisites?|Keywords?|Cost|Attunements?|Wisdom|Style|Dice Pool)\s*:/i.test(previous) || (LABEL.test(line) && /[.!?:”"]$/.test(previous)) || shortEnd;
    if ( startsNew ) {
      current = { list: Boolean(bullet || dotted), text: bullet ? line.slice(bullet[0].length) : line };
      out.push(current);
    }
    else if ( dehyphenate && /[a-z]-$/.test(current.text) && /^[a-z]/.test(line) ) current.text = current.text.slice(0, -1) + line;
    else current.text += ` ${line}`;
    // Italic runs the PDF reader marked line by line join into one: "*a* *b*" reads "*a b*".
    current.text = current.text.replace(/(\S)\*\s+\*(?=\S)/g, "$1 ");
    previous = line;
  }
  return out;
}

/** Paragraphs to HTML, with a leading "Label:" in bold. */
export function toHTML(paras) {
  let html = "";
  let list = false;
  for ( const p of paras ) {
    if ( p.list && !list ) html += "<ul>";
    if ( !p.list && list ) html += "</ul>";
    list = p.list;
    let text = inline(p.text);
    const label = p.text.match(LABEL) ?? p.text.match(/^(•+(?:\s+[A-Z][^:]{1,40})?):\s+/);
    if ( label && !p.text.startsWith("**") ) text = `<strong>${esc(label[1])}:</strong> ${inline(p.text.slice(label[0].length))}`;
    html += p.list ? `<li>${text}</li>` : `<p>${text}</p>`;
  }
  return html + (list ? "</ul>" : "");
}

/* -------------------------------------------- */
/*  Marked blocks                               */
/* -------------------------------------------- */

function fields(text) {
  const out = {};
  for ( const part of (text ?? "").split(/;\s*(?=\w+=)/) ) {
    const i = part.indexOf("=");
    if ( i > 0 ) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

function typed(f) {
  const system = {};
  for ( const [k, v] of Object.entries(f) ) {
    if ( NUMBERS.has(k) ) system[k] = Number(v) || 0;
    else if ( BOOLEANS.has(k) ) system[k] = v === "true";
    else if ( k === "skills" ) system[k] = v.split(",").map(s => s.trim()).filter(Boolean);
    else system[k] = v;
  }
  return system;
}

// A marked entry opens "[edge] Name" on one line. A draft's "[TABLE]" note on a line of its own is not one.
export const isMarked = text => /^[ \t]*\[(\w+)\][ \t]+\S/m.test(text);

/** Parse the packs/_source block format. */
export function parseMarked(text, options = {}) {
  const entries = [];
  const warnings = [];
  let book = options.book ?? "";
  let entry = null;
  const finish = () => {
    if ( !entry ) return;
    entry.system.description = toHTML(entry.lines.map(l => (l.startsWith("- ") ? { list: true, text: l.slice(2) } : { list: false, text: l })));
    delete entry.lines;
  };
  for ( const raw of text.replace(/\r/g, "").split("\n") ) {
    const line = raw.trim();
    if ( !line ) continue;
    if ( line.startsWith("# book:") ) { book = line.slice(7).trim(); continue; }
    if ( line.startsWith("#") ) continue;
    const head = line.match(/^\[(\w+)\]\s+(.+?)\s*(?:\|\s*p\.?\s*([\d–-]+)\s*)?(?:\|\s*(.*))?$/);
    if ( head ) {
      finish();
      const [, type, name, page, rest] = head;
      if ( type === "antagonist" ) {
        const f = fields(rest);
        entry = { kind: "antagonist", name, book, page: page ?? options.page ?? "", stat: f, items: [], lines: [], system: {} };
      }
      else if ( ITEM_TYPES.includes(type) ) entry = { kind: "item", type, name, book, page: page ?? options.page ?? "", system: typed(fields(rest)), lines: [] };
      else { warnings.push(`Unknown type "${type}" for ${name}.`); entry = null; continue; }
      entries.push(entry);
      continue;
    }
    if ( !entry ) continue;
    const embedded = line.match(/^\+\s*\[(\w+)\]\s+(.+?)(?:\s*\|\s*(.*?))?\s*(?:::\s*(.*))?$/);
    if ( embedded && entry.kind === "antagonist" && ITEM_TYPES.includes(embedded[1]) ) {
      entry.items.push({ type: embedded[1], name: embedded[2], system: { ...typed(fields(embedded[3])), description: embedded[4] ? `<p>${inline(embedded[4])}</p>` : "" } });
      continue;
    }
    entry.lines.push(line);
  }
  finish();
  for ( const e of entries.filter(x => x.kind === "antagonist") ) {
    e.system = statSystem(e.stat, e.system.description);
    delete e.stat;
  }
  return { entries, warnings };
}

/* -------------------------------------------- */
/*  Rulebook text                               */
/* -------------------------------------------- */

function isHeading(line, next, mode) {
  // "ADVANCEMENTS" sits inside an At the Gates spell and never starts an entry.
  if ( !line || /^#*\s*advance(ment)?s:?$/i.test(line) ) return false;
  // The PDF reader marks lines set in larger type with "#"; those are always headings.
  if ( line.startsWith("#") ) return true;
  if ( mode === "hash" ) return false;
  if ( mode === "short" ) {
    return (line.length <= 50) && titleLike(line) && !STAT_LINE.test(line) && !TRICK_LINE.test(line) && Boolean(next) && (next.length > line.length);
  }
  const letters = line.replace(/[^A-Z]/g, "").length;
  return (letters >= 3) && (line.length <= 70) && CAPS_HEADING.test(shouting(line) ? line.toUpperCase() : line) && !/[.;]$/.test(line);
}

/** Read "(• TO •••)", "(COMBAT)", "(MINOR TO MAJOR)" from a heading. */
function readHeading(raw) {
  let name = raw.replace(/^#+\s*/, "").replace(/\*/g, "");
  const info = {};
  const runs = name.match(/•+|\bY+\b/g);
  if ( runs && name.includes("(") ) {
    // Dots anywhere in the bracket make this an Edge-style rating, however the PDF broke the line.
    info.type = "edge";
    info.rating = Math.max(...runs.map(r => r.length));
    name = name.slice(0, name.indexOf("(")).trim();
    if ( shouting(name) ) name = titleCase(name);
    return { name, info };
  }
  const paren = name.match(/\s*\(([^()]*)\)\s*$/);
  if ( paren ) {
    const inner = paren[1].trim();
    const dots = inner.match(/•+/g);
    if ( dots ) { info.type = "edge"; info.rating = Math.max(...dots.map(d => d.length)); info.ratingText = inner; }
    else if ( /^(combat|social)(\s*,\s*(combat|social))*$/i.test(inner) ) { info.type = "statusEffect"; info.category = inner.split(",")[0].trim().toLowerCase(); }
    else if ( /^(minor|moderate|major)(\s+to\s+(minor|moderate|major))?$/i.test(inner) ) { info.type = "areaEffect"; info.level = titleCase(inner).replace(" To ", " to "); }
    if ( info.type ) name = name.slice(0, paren.index);
  }
  name = name.trim();
  if ( shouting(name) || oddCase(name) ) name = titleCase(name);
  return { name, info };
}

/** Pull labelled paragraphs into fields; returns the paragraphs that stay in the description. */
function extractFields(type, paras, system) {
  const keep = [];
  // Curseborne: everything after "ADVANCES" in a spell is its list of advances.
  const advances = [];
  let advancing = false;
  for ( const p of paras ) {
    if ( type === "spell" ) {
      if ( /^#*\s*advances:?$/i.test(p.text) ) { advancing = true; continue; }
      if ( advancing ) { advances.push(p); system.advances = toHTML(advances); continue; }
      // The World Below: a Sorcery names its Wisdom, style, prerequisites, dice pool and extra Tricks.
      const twb = p.text.match(/^(Wisdom|Style|Dice Pool|Prerequisites?|Additional Tricks)\s*:\s*(.*)$/i);
      if ( twb && ((system.game === "twb") || !/^prereq/i.test(twb[1])) ) {
        const label = twb[1].toLowerCase();
        system.game = "twb";
        if ( label === "wisdom" ) {
          // "Wisdom: Boh Style: Simple" can arrive as one line.
          const both = twb[2].match(/^(.*?)\s+Style\s*:\s*(.*)$/i);
          system.pillar = both ? both[1] : twb[2];
          if ( both ) system.style = /supplemental/i.test(both[2]) ? "supplemental" : "simple";
        }
        else if ( label === "style" ) system.style = /supplemental/i.test(twb[2]) ? "supplemental" : "simple";
        else if ( label === "dice pool" ) system.pool = twb[2];
        else if ( label === "additional tricks" ) system.tricks = twb[2];
        else system.prerequisites = twb[2];
        continue;
      }
      const attuned = p.text.match(/^Attunements?\s*:\s*(.*)$/i);
      if ( attuned ) { system.attunements = attuned[1]; system.game = "curseborne"; continue; }
    }
    const m = p.text.replace(/\*/g, "").match(/^(Prerequisites?|Cost|Tags?|Enhancement|Cooldown|Activation|Skills|Contacts|Minor Path Attributes|Major Path Attributes|Secret Spell)\s*:\s*(.*)$/i);
    const key = m?.[1].toLowerCase().replace(/s$/, "");
    const value = m?.[2].trim();
    if ( key === "prerequisite" && type === "edge" ) system.prerequisites = value;
    else if ( key === "prerequisite" && type === "trick" ) system.requires = value;
    else if ( key === "cost" && (type === "trick" || type === "power") ) system.cost = value.replace(/\s*hits?$/i, "");
    else if ( key === "cost" && type === "spell" ) system.cost = value;
    else if ( key === "cooldown" && type === "power" ) system.cost = `Cooldown: ${value}`;
    else if ( key === "tag" && type === "equipment" ) system.tags = value;
    else if ( key === "enhancement" && type === "equipment" ) { system.enhancement = Math.min(3, Number(value.match(/\d+/)?.[0] ?? 0)); keep.push(p); }
    else if ( key === "skill" && type === "path" ) system.skills = value.split(",").map(skillKey).filter(Boolean);
    else if ( key === "contact" && type === "path" ) system.contacts = value;
    // Curseborne: a Lineage or Family names its Secret Spell.
    else if ( key === "secret spell" && type === "path" ) { system.secretSpell = value; system.game = "curseborne"; keep.push(p); }
    else if ( /path attribute/.test(key ?? "") && type === "path" ) system.arenas = `${m[1]}: ${value}`;
    else if ( key === "prerequisite" && type === "technique" ) system.prerequisites = value;
    else if ( key === "prerequisite" && type === "spell" ) { system.echelon = Math.min(5, Number(value.match(/Echelon\s*(\d)/i)?.[1] ?? 1)); keep.push(p); }
    else if ( type === "technique" ) {
      // At the Gates: Readiness and Desperation close a technique's text; its cost is the Momentum it spends.
      const readiness = p.text.match(/\bReadiness:\s*(.*?)(?=\s*\bDesperation:|$)/);
      const desperation = p.text.match(/\bDesperation:\s*(.*?)(?=\s*\bReadiness:|$)/);
      if ( readiness ) system.readiness = readiness[1];
      if ( desperation ) system.desperation = desperation[1];
      const cost = p.text.match(/\bSpend (\d+ Momentum)/i);
      if ( cost && !system.cost ) system.cost = cost[1];
      const rest = p.text.replace(/\s*\b(Readiness|Desperation):.*$/, "");
      if ( rest ) keep.push({ ...p, text: rest });
    }
    else if ( type === "spell" && /^Keywords?\s*:/i.test(p.text) ) {
      // At the Gates: the keyword names the cooldown (Dynamic, Elevated or Iconic).
      const word = p.text.match(/dynamic|elevated|iconic/i)?.[0].toLowerCase();
      if ( word ) system.cooldown = word;
      keep.push(p);
    }
    else if ( type === "spell" && /^\u2022{2,5}\s/.test(p.text) ) system[`advancement${p.text.match(/^\u2022+/)[0].length}`] = p.text.replace(/^\u2022+\s*/, "");
    else if ( type === "spell" && /^ADVANCEMENTS$/i.test(p.text) ) continue;
    else keep.push(p);
  }
  return keep;
}

function skillKey(name) {
  const words = name.trim().toLowerCase().split(/\s+/);
  return words.map((w, i) => (i ? w[0].toUpperCase() + w.slice(1) : w)).join("");
}

/**
 * Split rulebook text into items.
 * @param {string} text
 * @param {object} options
 * @param {string} options.type          An item type, or "auto" to read the kind from each heading.
 * @param {string} options.headings      "caps" (ALL-CAPS lines), "short" (a short line above its text) or "hash" (# Name).
 * @param {boolean} options.tricks       Also make a Trick from every "Name (2 hits): ..." line.
 */
export function parseRulebook(text, options = {}) {
  const { type = "auto", tricks = true, dehyphenate = true } = options;
  const lines = toLines(text, options);
  // Lines the PDF reader marked "#" are headings in every mode; "auto" also takes ALL-CAPS lines.
  const headings = (options.headings && options.headings !== "auto") ? options.headings : "caps";
  const entries = [];
  const warnings = [];
  let block = null;

  // A heading's dots can arrive on lines of their own; fold those fragments back into the heading.
  const bare = l => (l ?? "").replace(/^#+\s*/, "");
  const fragment = l => Boolean(bare(l)) && (/^[•Y()\sTOto]+$/.test(bare(l)) || (/^\(/.test(bare(l)) && CAPS_HEADING.test(bare(l))));
  for ( let i = 0; i < lines.length; i++ ) {
    let line = lines[i];
    const next = lines.slice(i + 1).find(Boolean);
    if ( isHeading(line, next, headings) ) {
      // Skip blank lines when looking for the rest of a heading: "(ARMED AND UNARMED; • TO •••)" on its own line.
      for ( ;; ) {
        let j = i + 1;
        while ( (j < lines.length) && !lines[j] && (j - i < 4) ) j++;
        if ( !fragment(lines[j]) ) break;
        line += ` ${bare(lines[j])}`;
        i = j;
      }
      line = line.replace(/\s+/g, " ");
      block = { heading: line, lines: [], page: lines.pages[i] };
      entries.push(block);
    }
    else if ( block ) block.lines.push(line);
    else if ( line ) {
      block = { heading: null, lines: [line], page: lines.pages[i] };
      entries.push(block);
    }
  }

  const out = [];
  for ( const b of entries ) {
    if ( !b.heading ) {
      // Text before any heading: only "Name (2 hits): ..." lines can become entries.
      if ( !b.lines.some(l => TRICK_LINE.test(l)) ) { warnings.push(`Skipped text before the first heading: "${b.lines[0].slice(0, 40)}..."`); continue; }
    }
    const head = b.heading ? readHeading(b.heading) : { name: null, info: {} };
    const paras = paragraphs(b.lines, { dehyphenate });
    const parent = head.name;
    if ( tricks ) {
      for ( const p of paras ) {
        const t = p.text.match(TRICK_LINE);
        if ( !t ) continue;
        out.push({
          kind: "item", type: "trick", name: t[1].trim(), page: b.page,
          system: { cost: t[2].replace(/\s+/g, " "), requires: parent ?? "", category: "other", description: `<p>${inline(t[3])}</p>` }
        });
      }
    }
    if ( !b.heading ) continue;
    let itemType = (type === "auto") ? (head.info.type ?? null) : type;
    // A dotted heading is an Edge unless its text has the lines of a World Below Sorcery.
    const sorcery = paras.some(p => /^(Wisdom|Style|Dice Pool)\s*:/i.test(p.text));
    if ( (type === "auto") && sorcery ) itemType = "spell";
    const system = {};
    if ( type === "auto" && !itemType ) {
      if ( paras.some(p => /^Keywords?\s*:\s*(dynamic|elevated|iconic)/i.test(p.text)) ) itemType = "spell";
      else if ( paras.some(p => /^Attunements?\s*:/i.test(p.text)) ) itemType = "spell";
      else if ( paras.some(p => /\b(Readiness|Desperation):/.test(p.text) || /\bSpend \d+ Momentum/i.test(p.text)) ) itemType = "technique";
      else if ( paras.some(p => /^Cost\s*:/i.test(p.text)) ) { itemType = "trick"; system.category = "maneuver"; }
      else if ( paras.some(p => /^Resolution\s*:/i.test(p.text)) ) itemType = "statusEffect";
      else if ( paras.some(p => /^Consequence\s*:/i.test(p.text)) ) itemType = "areaEffect";
      else if ( paras.some(p => /^Skills\s*:/i.test(p.text)) && paras.some(p => /^Contacts\s*:/i.test(p.text)) ) itemType = "path";
      else itemType = "rule";
    }
    if ( itemType === "edge" && head.info.rating ) system.rating = Math.min(5, head.info.rating);
    if ( itemType === "spell" && sorcery && head.info.rating ) system.rating = Math.min(5, head.info.rating);
    if ( itemType === "power" && head.info.rating ) system.rating = head.info.rating;
    if ( itemType === "statusEffect" && head.info.category ) system.category = head.info.category;
    if ( itemType === "areaEffect" && head.info.level ) system.level = head.info.level;
    if ( itemType === "edge" && head.info.rating > 5 ) warnings.push(`${head.name}: rated above five dots; stored as 5.`);
    const kept = extractFields(itemType, paras, system);
    if ( !kept.length && !Object.keys(system).length ) { warnings.push(`"${head.name}" has no text under it; skipped (probably a section title).`); continue; }
    system.description = toHTML(kept);
    out.push({ kind: "item", type: itemType, name: head.name, page: b.page, system });
  }
  return { entries: out, warnings };
}

/* -------------------------------------------- */
/*  Antagonist stat blocks                      */
/* -------------------------------------------- */

const STAT_KEYS = ["Primary Pool", "Secondary Pool", "Desperation Pool", "Enhancements", "Enhancement", "Defense", "Integrity",
  "Injuries", "Total Injuries", "Armor", "Initiative", "Qualities", "Antagonist Powers", "Antitheses", "Dread Powers", "Powers", "Advantages", "Extras", "Template",
  "Threat Level", "Rampage Threshold", "Vulnerabilities", "Sections", "Source"];
const STAT_LINE = new RegExp(`^(${STAT_KEYS.join("|")})\\s*:\\s*(.*)$`, "i");

const firstNumber = s => { const m = String(s ?? "").match(/\d+/); return m ? Number(m[0]) : null; };
/** "8 (breaking things)" or "8: breaking things" -> {value, actions} */
function poolOf(text) {
  const s = String(text ?? "").trim();
  const m = s.match(/^([\d/\s-]+)\s*(?:[:(]\s*(.*?)\)?\s*)?$/);
  return { value: firstNumber(m?.[1] ?? s) ?? 0, actions: (m?.[2] ?? "").trim() };
}
/** Split "A, B (x, y), C" at commas and semicolons outside brackets. */
export function splitList(text) {
  const out = [];
  let depth = 0;
  let current = "";
  for ( const ch of text ) {
    if ( ch === "(" ) depth++;
    if ( ch === ")" ) depth = Math.max(0, depth - 1);
    if ( (ch === "," || ch === ";") && depth === 0 ) { out.push(current); current = ""; }
    else current += ch;
  }
  out.push(current);
  return out.map(s => s.trim()).filter(s => s && !/^(none|n\/a|-|—)$/i.test(s));
}

/** Build antagonist system data from a {key: value} stat map (the marked format uses short keys). */
function statSystem(f, notes = "") {
  const extras = [];
  if ( f.extras ) extras.push(f.extras);
  return {
    role: f.role ?? "",
    initiativePool: (f.init === undefined || f.init === "") ? null : firstNumber(f.init),
    pools: { primary: poolOf(f.pri), secondary: poolOf(f.sec), desperation: poolOf(f.des) },
    enhancement: f.enh ?? "",
    defense: { value: firstNumber(f.def) ?? 1 }, integrity: { value: firstNumber(f.int) ?? 1 },
    injuries: { value: 0, max: Math.max(1, firstNumber(f.inj) ?? 1) }, armor: { value: 0, max: firstNumber(f.arm) ?? 0 },
    extras: extras.join(". "), notes
  };
}

/** Split pasted text into antagonists, one for every "Primary Pool:" line. */
export function parseAntagonists(text, options = {}) {
  const { dehyphenate = true } = options;
  const lines = toLines(text, options).map(l => l.replace(/^#+\s*(?=\S)/, "# ").replace(/^(\w[\w ]{1,25}:)\s*(.*)$/, (m, a, b) => (STAT_LINE.test(m.replace(/\*/g, "")) ? `${a} ${b.replace(/\*/g, "")}` : m)));
  const warnings = [];
  lines.pages = toLines(text, options).pages;
  const starts = lines.map((l, i) => (/^Primary Pool\s*:/i.test(l) ? i : -1)).filter(i => i >= 0);
  if ( !starts.length ) return { entries: [], warnings: ["No \"Primary Pool:\" line found, so no stat block could be read."] };

  // Each block runs from its title to the last stat line before the next block's title.
  const blocks = [];
  let floor = 0;
  starts.forEach((start, n) => {
    const limit = starts[n + 1] ?? lines.length;
    // The stat lines run to the last stat line that follows closely on the one before it.
    let end = start;
    for ( let i = start + 1; i < limit; i++ ) {
      if ( STAT_LINE.test(lines[i]) ) end = i;
      else if ( i > end + 4 ) break;
    }
    // A last value can wrap onto further lines: follow it while brackets stay open or it ends in a comma.
    const open = t => (t.split("(").length > t.split(")").length) || /[,;]$/.test(t);
    let tail = lines[end];
    while ( open(tail) && lines[end + 1] && (end + 1 < limit) ) tail += ` ${lines[++end]}`;
    // The title: a title-like line followed by a quotation, else the last heading or title-like line.
    const head = l => l.startsWith("# ") || titleLike(l);
    const before = [];
    // A stat line printed above "Primary Pool", such as "Template: Pest", belongs to the stats, not the title.
    const lead = [];
    for ( let i = floor; i < start; i++ ) {
      if ( !lines[i] ) continue;
      if ( STAT_LINE.test(lines[i]) ) lead.push(lines[i]);
      else before.push({ text: lines[i], at: i });
    }
    let at = before.findLastIndex((l, i) => head(l.text) && /^[“"]/.test(before[i + 1]?.text ?? ""));
    if ( at < 0 ) at = before.findLastIndex(l => head(l.text));
    const title = at < 0 ? null : before[at].text.replace(/^#+\s*/, "");
    const intro = at < 0 ? [] : before.slice(at + 1).map(l => l.text.replace(/^#+\s*/, ""));
    blocks.push({ title, intro, stats: [...lead, ...lines.slice(start, end + 1)], page: lines.pages[start] });
    floor = end + 1;
  });

  // Rules text printed under a heading, anywhere in the text, for matching to Qualities and Powers by name.
  // A section stops at the next heading, at a stat line, or where interrupted text picks up again in lower case.
  const sections = [];
  let section = null;
  lines.forEach((l, i) => {
    if ( l.startsWith("# ") || isHeading(l, "", "caps") ) {
      const text = l.replace(/^#+\s*/, "");
      if ( section && !section.lines.some(Boolean) ) section.name += ` ${text}`;
      else sections.push(section = { name: text, lines: [] });
    }
    else if ( STAT_LINE.test(l) || (!l && /^[a-z]/.test(lines.slice(i + 1).find(Boolean) ?? "")) ) section = null;
    else if ( section ) section.lines.push(l);
  });
  const flat = t => t.toLowerCase().replace(/\s*(\(|[×x]\s*\d).*$/, "").replace(/[^a-z0-9]/g, "");

  const entries = [];
  for ( const b of blocks ) {
    // Join wrapped stat lines.
    const stat = {};
    let key = null;
    for ( const raw of b.stats ) {
      // Italics in a stat block mark names; the names themselves are plain.
      const l = raw.replace(/\*/g, "");
      const m = l.match(STAT_LINE);
      if ( m ) { key = STAT_KEYS.find(k => k.toLowerCase() === m[1].toLowerCase()); stat[key] = m[2].trim(); }
      else if ( key && l && /[a-z]-$/.test(stat[key]) && /^[a-z]/.test(l) ) stat[key] = stat[key].slice(0, -1) + l;
      else if ( key && l ) stat[key] += (/[a-z]-$/.test(stat[key]) ? "" : " ") + l;
    }
    let name = (b.title ?? "Unnamed antagonist").replace(/\*/g, "");
    if ( !b.title ) warnings.push("A stat block has no title line above it; it is named \"Unnamed antagonist\".");
    if ( shouting(name) || oddCase(name) ) name = titleCase(name);
    const extras = [];
    for ( const k of ["Advantages", "Rampage Threshold", "Vulnerabilities", "Sections", "Total Injuries", "Extras"] ) if ( stat[k] ) extras.push(`${k}: ${stat[k]}`);
    const integrityNote = String(stat.Integrity ?? "").replace(/^\s*\d+\s*/, "").trim();
    if ( integrityNote ) extras.push(`Integrity ${integrityNote}`);
    for ( const k of ["Primary Pool", "Injuries"] ) if ( /\d\s*\/\s*\d/.test(stat[k] ?? "") ) extras.push(`${k} by segment: ${stat[k]}`);
    const system = statSystem({
      role: stat.Template ?? stat["Threat Level"] ?? "",
      pri: stat["Primary Pool"], sec: stat["Secondary Pool"], des: stat["Desperation Pool"],
      enh: stat.Enhancement ?? stat.Enhancements ?? "",
      def: stat.Defense, int: stat.Integrity, inj: stat.Injuries, arm: stat.Armor,
      init: stat.Initiative, extras: extras.join(". ")
    }, toHTML(paragraphs(b.intro, { dehyphenate })));
    if ( system.initiativePool === system.pools.desperation.value ) system.initiativePool = null;
    const items = [
      ...splitList(stat.Qualities ?? "").map(n => ({ type: "quality", name: n, system: { description: "" } })),
      ...splitList(stat["Antagonist Powers"] ?? stat.Powers ?? "").map(n => ({ type: "power", name: n, system: { suite: "Antagonist Power", description: "" } })),
      ...splitList(stat["Dread Powers"] ?? "").map(n => ({ type: "power", name: n, system: { suite: "Dread Power", description: "" } })),
      // The World Below: "Leap ×2" is an Antithesis with two uses a scene.
      ...splitList(stat.Antitheses ?? "").map(n => {
        const uses = Number(n.match(/[×x]\s*(\d+)\s*$/)?.[1] ?? 0);
        return { type: "power", name: n.replace(/\s*[×x]\s*\d+\s*$/, ""), system: { suite: "Antithesis", uses, description: "" } };
      })
    ];
    for ( const item of items ) {
      const sec = sections.find(x => flat(item.name) && (flat(x.name) === flat(item.name)) && x.lines.some(Boolean));
      if ( sec ) item.system.description = toHTML(paragraphs(sec.lines, { dehyphenate }));
    }
    entries.push({ kind: "antagonist", name, page: b.page, system, items });
  }
  return { entries, warnings };
}

/**
 * Read JSON: one document, a list of them, or {items: [...], actors: [...]}. Each needs a name and a type;
 * Foundry's own "Export Data" files work.
 */
/** Folders given in JSON: ["Daemons", "Lesser Daemons"] or "Daemons/Lesser Daemons". */
function folderOf(d) {
  const f = Array.isArray(d.folder) ? d.folder : (typeof d.folder === "string" ? d.folder.split("/") : null);
  return f ? { folder: f.map(n => String(n).trim()).filter(Boolean).slice(0, 3) } : {};
}

export function parseJSON(text) {
  const warnings = [];
  let data;
  try { data = JSON.parse(text); }
  catch (err) { return { entries: [], warnings: [`This is not valid JSON: ${err.message}`] }; }
  const list = Array.isArray(data) ? data : [...(data.items ?? []), ...(data.actors ?? []), ...(data.entries ?? []), ...(data.pages ?? []).map(p => ({ ...p, type: "page" }))];
  if ( !Array.isArray(data) && !list.length && data.name ) list.push(data);
  const entries = [];
  for ( const d of list ) {
    if ( !d || typeof d !== "object" || !d.name ) { warnings.push("Skipped an entry without a name."); continue; }
    const system = { ...(d.system ?? {}) };
    if ( (d.type === "antagonist") || (d.type === "character") ) {
      const items = (d.items ?? []).filter(i => i?.name && ITEM_TYPES.includes(i.type)).map(i => ({ type: i.type, name: i.name, img: i.img, system: { ...(i.system ?? {}) } }));
      entries.push({ kind: d.type, name: d.name, img: d.img, page: d.page ?? "", system, items, hasSource: Boolean(system.source), ...folderOf(d) });
    }
    else if ( d.type === "page" ) entries.push({ kind: "page", name: d.name, page: d.page ?? "", system: { description: String(d.text ?? d.system?.description ?? "") }, folder: folderOf(d).folder ?? [] });
    else if ( ITEM_TYPES.includes(d.type) ) entries.push({ kind: "item", type: d.type, name: d.name, img: d.img, page: d.page ?? "", system, hasSource: Boolean(system.source), ...folderOf(d) });
    else warnings.push(`Skipped "${d.name}": type "${d.type}" is not one this system has.`);
  }
  return { entries, warnings };
}

/** File each entry of a parse result in the folders its book sorts it into. */
function fileEntries(result, text = "", layout = "") {
  fileFolders(result.entries ?? [], text, layout);
  return result;
}

export const isJSON = text => /^\s*(\{|\[\s*[{\]])/.test(text);

/** The game a text is for, by the words only that game uses; null when none is recognised. */
export function detectGame(text) {
  return BOOK_READERS.find(([, looks]) => looks(text))?.[0] ?? null;
}

const BOOK_READERS = [
  ["atg", looksLikeAtG, parseAtG], ["curseborne", looksLikeCurseborne, parseCurseborne], ["twb", looksLikeTWB, parseTWB],
  ["core", looksLikeCore, parseCore], ["sw", looksLikeSteamWars, parseSteamWars], ["jadestorm", looksLikeJadestorm, parseJadestorm],
  ["mk", looksLikeMonsterKingdoms, parseMonsterKingdoms]
];

/** How much a reader found, leaving out Tricks (read the same way by every reader) and sections kept as Rules. */
const yieldOf = result => (result.entries ?? []).filter(e => (e.kind === "antagonist") || (e.kind === "character") || ((e.kind === "item") && (e.type !== "trick") && (e.type !== "rule"))).length;

/**
 * A rulebook's own reader knows its chapters, not the worked example of a character printed in one of them. Read
 * those sheets too, and drop whatever the reader made of the same title.
 */
function withCharacters(result, text, game) {
  if ( !hasSheets(text) || result.entries.some(e => e.kind === "character") ) return result;
  const sheets = readCharacterSheets(readLines(text), { game: game ?? "core" });
  if ( !sheets.length ) return result;
  const names = new Set(sheets.map(c => c.name.toLowerCase()));
  result.entries = [...sheets, ...result.entries.filter(e => !((e.kind === "item") && ((e.type === "path") || (e.type === "rule")) && names.has(e.name.toLowerCase().replace(/,.*$/, ""))))];
  result.warnings.push(`${sheets.length} character sheet${sheets.length > 1 ? "s were" : " was"} read as player characters: ${sheets.map(c => c.name).join(", ")}.`);
  return result;
}

/**
 * Parse pasted text in the chosen mode.
 *
 * With the layout on "auto", a rulebook the importer has a reader for is read by that reader, which knows the
 * book chapter by chapter. Any other book of the same game (a supplement, a Player's Guide, a collection of
 * antagonists) has other pages, so that reader finds little in it: the book is then read by shape instead, which
 * takes everything it can recognise. `result.layout` says which reader was used.
 */
export function parseText(text, options = {}) {
  // The importer asks twice about the same text: once for the book's name, once for the preview.
  // The readers of whole books take nothing from the book's name; only the plain reader does (to drop running titles).
  const memo = JSON.stringify([options.layout ?? "auto", options.mode ?? "", options.type ?? "auto", options.headings ?? "auto", options.tricks ?? true, options.sections ?? true, options.forced ?? null]);
  if ( (last.text === text) && (last.memo === memo) && (last.result.layout || (last.book === (options.book ?? ""))) ) return { ...last.result, entries: last.result.entries.map(e => ({ ...e, system: structuredClone(e.system ?? {}), items: e.items ? structuredClone(e.items) : undefined, folder: e.folder ? [...e.folder] : e.folder })), warnings: [...last.result.warnings] };
  const result = readText(text, options);
  last = { text, memo, result, book: options.book ?? "" };
  return { ...result, entries: result.entries.map(e => ({ ...e, system: structuredClone(e.system ?? {}), items: e.items ? structuredClone(e.items) : undefined, folder: e.folder ? [...e.folder] : e.folder })), warnings: [...result.warnings] };
}
let last = {};

function readText(text, options = {}) {
  if ( !text.trim() ) return { entries: [], warnings: ["There is no text to read."] };
  if ( isJSON(text) ) return fileEntries(parseJSON(text));
  if ( isMarked(text) ) return fileEntries(parseMarked(text, options));
  const layout = options.layout ?? "auto";
  const fromPDF = /^\[\[p\.-?\d+\]\]$/m.test(text) || /^# \S/m.test(text);
  const game = detectGame(text);
  const any = () => {
    const result = parseAny(text, { game: options.game ?? game ?? "core", sections: options.sections !== false });
    result.layout = "any";
    result.game = game;
    return fileEntries(result, text, "any");
  };
  const reader = BOOK_READERS.find(([key]) => key === layout);
  if ( reader ) return { ...fileEntries(withCharacters(reader[2](text, options), text, layout), text, layout), layout };
  if ( layout === "any" ) return any();
  if ( layout === "auto" ) {
    const known = BOOK_READERS.find(([key]) => key === game);
    if ( known ) {
      const own = withCharacters(known[2](text, options), text, known[0]);
      // Typed or pasted text has no pages for that reader to go by: when it finds nothing, read it plainly below.
      if ( !fromPDF && own.entries.length ) return { ...fileEntries(own, text, known[0]), layout: known[0] };
      // Is this the book that reader was written for? It is when the reader finds about as much as reading by
      // shape does; in another book of the game it finds a fraction.
      const open = fromPDF ? parseAny(text, { game, sections: options.sections !== false }) : null;
      if ( open && (yieldOf(own) >= yieldOf(open) * 0.6) ) return { ...fileEntries(own, text, known[0]), layout: known[0] };
      if ( open ) {
      open.layout = "any";
      open.game = game;
      open.warnings.unshift(`This reads like a ${known[0] === "core" ? "Storypath Ultra" : GAME_NAMES[known[0]]} book, but not the rulebook the importer knows page by page, so it was read by the shape of its entries.`);
      return fileEntries(open, text, "any");
      }
    }
    // A PDF of no known game: by shape. Typed or pasted text keeps the plain reader and its heading options.
    const free = (options.forced === undefined) ? ((options.mode !== "antagonist") && ((options.type ?? "auto") === "auto")) : !options.forced;
    if ( fromPDF && free && ((options.headings ?? "auto") === "auto") ) return any();
  }
  if ( options.mode === "antagonist" ) return fileEntries(parseAntagonists(text, options), text);
  return fileEntries(parseRulebook(text, options), text);
}

const GAME_NAMES = { atg: "At the Gates", curseborne: "Curseborne", twb: "The World Below", sw: "Steam Wars", jadestorm: "Jadestorm", mk: "Monster Kingdoms" };
