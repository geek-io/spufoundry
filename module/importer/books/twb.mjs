/**
 * The World Below: read the core rulebook chapter by chapter, the way books/atg.mjs reads At the Gates.
 * Dawn Paths, Dialectics and Callings; status and area effects; tags; Theses and Syntheses; Sorceries and Kalm
 * rituals; and the bestiary with its Monstrous Qualities and Antitheses. Page numbers are those printed in the book.
 */

import { titleCase } from "../parse.mjs";
import { SKILLS, skillKey, plain, headingName, readLines, nextFilled, html, readStatBlocks, label, titleLike, sidebar, walk,
  readEffects, readNamed, capsName, described, joinAcrossSections, dropBoxLine, readEquipmentTables, bookTricks } from "./common.mjs";

export const BOOK = "The World Below";
const GAME = "twb";

const SECTIONS = [
  { from: 44, to: 77, kind: "paths" },
  { from: 123, to: 128, kind: "status" },
  { from: 131, to: 135, kind: "area" },
  { from: 145, to: 147, kind: "tags" },
  { from: 148, to: 153, kind: "equipment" },
  { from: 171, to: 197, kind: "talents" },
  { from: 206, to: 233, kind: "sorcery" },
  { from: 234, to: 236, kind: "kalm" },
  { from: 321, to: 324, kind: "quality" },
  { from: 325, to: 330, kind: "antithesis" },
  { from: 331, to: 364, kind: "bestiary" }
];

const DIALECTICS = ["ADAMAS", "ELEMENTAL", "MYCELI", "PLUTONIC", "QEOBACA", "SCARAB"];
/** The Callings' names are printed as pictures; each begins at its Sobriquets line, in this order. */
const CALLINGS = [["Alchemist", "Transmutation"], ["Farsighter", "Heliogy"], ["Holy", "Boh"], ["Hunter", "Shykar"], ["Kaosist", "Kaos"], ["Silhouette", "Umbral"]];
const DAWN = /^(ANCESTRY|COMMUNITY|SETTLEMENT|DOGMA|GUILD):\s*(.+)$/;

/** Does this text look like The World Below? */
export function looksLike(text) {
  let score = 0;
  if ( /Wisdom:\s*\w+\s+Style:\s*(Simple|Supplemental)/i.test(text) ) score++;
  if ( /Template:\s*(Pest|Blight|Scourge|Horror)/i.test(text) ) score++;
  if ( /Antitheses:/.test(text) ) score++;
  if ( /Sobriquets:/.test(text) || /Kalm/.test(text) && /Dialectic/.test(text) ) score++;
  return score >= 2;
}

/** "CHASTISE THE UNHOLY (•••)": the name and its rating; "(• to •••)" gives the lowest. */
function rated(raw) {
  let text = plain(raw);
  const dots = text.match(/\s*\(\s*(•+(?:\s*(?:to|-|–)\s*•+)?)\s*\)\s*$/i);
  if ( !dots ) return null;
  const ratingText = dots[1].replace(/\s*TO\s*/i, " to ");
  text = text.slice(0, dots.index);
  return { name: headingName(text), rating: Math.min(5, Math.min(...ratingText.split(/\s*(?:to|-|–)\s*/).map(d => d.length))), ratingText };
}

const skillsOf = text => SKILLS.filter(s => new RegExp(`\\b${s}\\b`, "i").test(text)).map(skillKey);

/** Every line from a label until a blank line or the next label: "Additional Tricks: …". */
function labelBlock(lines, re) {
  const i = lines.findIndex(l => !l.blank && re.test(plain(l.text)));
  if ( i < 0 ) return "";
  const out = [plain(lines[i].text).replace(re, "")];
  for ( let k = i + 1; (k < lines.length) && !lines[k].blank && !/^[A-Z][A-Za-z /-]{1,30}:/.test(plain(lines[k].text)); k++ ) out.push(plain(lines[k].text));
  return out.reduce((s, t) => (/[a-z]-$/.test(s) ? s.slice(0, -1) + t : `${s} ${t}`)).trim();
}

/* -------------------------------------------- */
/*  Parser                                      */
/* -------------------------------------------- */

export function parseTWB(text) {
  const lines = readLines(text);
  const warnings = [];
  const entries = [];
  if ( !lines.some(l => l.page !== null) ) {
    warnings.push("The World Below: the text has no page numbers. Read the PDF so each chapter can be recognised, or choose the generic layout.");
    return { entries, warnings };
  }
  const groups = [];
  for ( const line of lines ) {
    const kind = SECTIONS.find(s => (line.page >= s.from) && (line.page <= s.to))?.kind ?? null;
    let g = groups.at(-1);
    if ( !g || (g.kind !== kind) ) groups.push(g = { kind, lines: [] });
    g.lines.push(line);
  }
  joinAcrossSections(groups);
  for ( const g of groups ) if ( g.kind ) entries.push(...READERS[g.kind](g.lines, warnings));
  // Tricks stand all over the book: in the rules, in boxes, and inside what grants them.
  entries.push(...bookTricks(lines, entries));
  return { entries, warnings };
}

const READERS = {
  paths: lines => readPaths(lines),
  status: lines => readEffects(lines, "statusEffect"),
  area: lines => readEffects(lines, "areaEffect"),
  tags: lines => readTags(lines),
  equipment: lines => readEquipmentTables(lines, { game: GAME }),
  talents: lines => readTalents(lines),
  sorcery: lines => readSorceries(lines),
  kalm: lines => readKalm(lines),
  quality: lines => readNamed(lines, "quality", { groups: /^(monstrous quality|monstrous qualities)$/i }),
  antithesis: lines => readNamed(lines, "power", { suite: "Antithesis", groups: /^(antithesis|antitheses)$/i }),
  // A kind of creature ("RUBY DRAGONS") is set in capitals in the text rather than as a heading.
  bestiary: (lines, warnings) => readStatBlocks(lines.map(l => ((!l.heading && capsName(l.text) && (plain(l.text).length <= 40) && !/^(TYPE|TAGS|DESCRIPTION)\b/.test(plain(l.text)))
    ? { ...l, heading: true, minor: true } : l)), warnings, { game: GAME, skip: /^(bestiary of the deep|(story|plot) seed\b.*|minion template|kaos overlords and their sorceries)$/i })
};

/* -------------------------------------------- */
/*  Dawn, Dialectics and Callings               */
/* -------------------------------------------- */

function readPaths(lines) {
  const out = [];
  let current = null;
  let calling = 0;
  const done = () => {
    if ( !current ) return;
    const body = current.lines;
    const system = { game: GAME, category: current.category, major: false, description: "" };
    system.skills = skillsOf(label(body, /^(Path )?Skills:\s*/));
    const major = label(body, /^Major Path Attributes:\s*/);
    const minor = label(body, /^Minor Path Attributes:\s*/);
    system.arenas = [major && `Major: ${major}`, minor && `Minor: ${minor}`].filter(Boolean).join("; ");
    system.description = (current.lead ? `<p><em>${current.lead}</em></p>` : "") + html(body);
    out.push({ kind: "item", type: "path", name: current.name, page: current.page, system });
    current = null;
  };
  // A Path ends with its attributes (or, for a community or settlement, its Skills).
  const ends = l => current && (/^Minor Path Attributes:/.test(plain(l.text))
    || (/^(Community|Settlement)/.test(current.category) && /^Skills:/.test(plain(l.text))));
  let closing = false;

  for ( let i = 0; i < lines.length; i++ ) {
    const l = lines[i];
    const t = plain(l.text);
    // A Calling begins at its Sobriquets line.
    if ( !l.heading && /^Sobriquets:/.test(t) && (l.page >= 65) && CALLINGS[calling] ) {
      done();
      const [name, wisdom] = CALLINGS[calling++];
      current = { name, category: "Calling", lead: `Wisdom: ${wisdom}`, page: l.page, lines: [l] };
      continue;
    }
    if ( l.heading ) {
      const dawn = t.match(DAWN);
      if ( dawn ) {
        done();
        let name = dawn[2];
        // "GUILD: THE EXCAVATORS AND" + "STRATIGRAPHERS".
        const j = nextFilled(lines, i);
        if ( /\b(OF|AND|THE)$/.test(name) && (j > 0) && lines[j].heading ) { name += ` ${plain(lines[j].text)}`; i = j; }
        const kind = titleCase(dawn[1].toLowerCase());
        current = { name: headingName(name), category: `Dawn (${kind})`, page: l.page, lines: [] };
        continue;
      }
      if ( DIALECTICS.includes(t) ) {
        done();
        current = { name: titleCase(t.toLowerCase()), category: "Dialectic", page: l.page, lines: [] };
        continue;
      }
      if ( /^(ANCESTRY|ANCESTRIES|COMMUNIT(Y|IES)( AND SETTLEMENTS)?|SETTLEMENTS?|DOGMAS?|GUILDS?|DIALECTICS?|CALLINGS?)$/.test(t) ) { done(); continue; }
      if ( !current || closing ) continue;
      if ( sidebar(lines, i) && !(current.category === "Dialectic" || current.category === "Calling") ) continue;
      if ( !titleLike(t) && !/\?$/.test(t) && !/^[A-Z’' -]+$/.test(t) ) { if ( /^[a-z]/.test(t) ) dropBoxLine(current.lines, lines, i); continue; }
      current.lines.push({ ...l, heading: false, text: `**${headingName(t)}**` });
      continue;
    }
    if ( !current ) continue;
    current.lines.push(l);
    if ( ends(l) ) {
      // The line can wrap; keep its continuation, then close.
      for ( let k = i + 1; (k < lines.length) && !lines[k].blank && !lines[k].heading && (k < i + 3); k++ ) { current.lines.push(lines[k]); i = k; }
      done();
    }
  }
  done();
  // Momentum Generators belong to the Ancestry above them; nothing more to do here.
  return out;
}

/* -------------------------------------------- */
/*  Tags                                        */
/* -------------------------------------------- */

/** Tags are paragraphs that open with their name: "Brutal: The weapon inflicts…". An asterisk marks a crafted tag. */
function readTags(lines) {
  const out = [];
  let kind = null;
  let current = null;
  const done = () => { if ( current ) out.push({ kind: "item", type: "tag", name: current.name, page: current.page, system: { kind: current.kind, description: html(current.lines) } }); current = null; };
  for ( const l of lines ) {
    if ( l.heading ) {
      const n = plain(l.text).toUpperCase();
      if ( /^WEAPON TAGS$/.test(n) ) { done(); kind = "weapon"; }
      else if ( /^ARMOU?R TAGS$/.test(n) ) { done(); kind = "armor"; }
      else if ( /^TOOLS$/.test(n) ) { done(); kind = "gear"; }
      else { done(); if ( !/TAGS/.test(n) ) kind = kind === "gear" ? null : kind; }
      continue;
    }
    if ( !kind ) continue;
    const m = !/^\s*\*/.test(l.text) && l.text.match(/^([A-Z][A-Za-z’' -]{1,28}?)(\*?):\s+(.*)$/);
    if ( m && !/^(Additional|Note)/.test(m[1]) ) {
      done();
      current = { name: m[1].trim(), kind, page: l.page, lines: [m[2] ? `${m[3]} *(Crafted tag.)*` : m[3]] };
      continue;
    }
    current?.lines.push(l);
  }
  done();
  const count = {};
  for ( const t of out ) count[t.name] = (count[t.name] ?? 0) + 1;
  for ( const t of out ) if ( count[t.name] > 1 ) t.name = `${t.name} (${{ weapon: "Weapon", armor: "Armor", gear: "Tool" }[t.system.kind]})`;
  return out;
}

/* -------------------------------------------- */
/*  Theses and Syntheses                        */
/* -------------------------------------------- */

/** On some pages the titles are set no larger than the text: a line in capitals that ends in its dots is a title. */
const ratedTitles = lines => lines.map(l => ((!l.heading && !l.blank && /^[A-Z][A-Z0-9 ’'!?,&:-]+ \(•+( TO •+)?\)$/.test(plain(l.text))) ? { ...l, heading: true } : l));

function readTalents(lines) {
  lines = ratedTitles(lines);
  // The SYNTHESIS heading sits among the lines of a quotation, so find it before walking.
  const from = lines.findLastIndex(l => l.heading && (plain(l.text).toUpperCase() === "SYNTHESIS"));
  return walk(lines, {
    start: (l, i) => { const r = rated(l.text); return r ? { ...r, kind: ((from >= 0) && (i > from)) ? "synthesis" : "thesis" } : null; },
    finish: e => ({
      kind: "item", type: "edge", name: e.name, page: e.page,
      system: { kind: e.kind, rating: Math.max(1, e.rating), prerequisites: label(e.lines, /^Prerequisites?:\s*/),
        description: (/to|-|–/.test(e.ratingText) ? `<p><strong>Rating:</strong> ${e.ratingText}</p>` : "") + described(e.lines) }
    })
  });
}

/* -------------------------------------------- */
/*  Sorceries and Kalm rituals                  */
/* -------------------------------------------- */

const FIELDS = /^(Wisdom|Prerequisites?|Dice Pool|Additional Tricks):/;

function readSorceries(lines) {
  lines = ratedTitles(lines);
  return walk(lines, {
    start: l => rated(l.text),
    finish: e => {
      const ws = label(e.lines, /^Wisdom:\s*/);
      const wisdom = ws.replace(/\s*Style:.*$/, "").trim();
      const style = /supplemental/i.test(ws.match(/Style:\s*(\w+)/)?.[1] ?? "") ? "supplemental" : "simple";
      const tricks = labelBlock(e.lines, /^Additional Tricks:\s*/);
      // The description is what is left once the fields are taken out. Additional Tricks come last.
      const body = [];
      let field = false;
      for ( const l of e.lines ) {
        const t = plain(l.text);
        if ( /^Additional Tricks:/.test(t) ) break;
        if ( FIELDS.test(t) ) { field = true; continue; }
        if ( field && !l.blank && (/^[a-z(•]/.test(t) || (t.split(" ").length <= 3)) ) continue;
        field = false;
        body.push(l);
      }
      return {
        kind: "item", type: "spell", name: e.name, page: e.page,
        system: { game: GAME, pillar: wisdom, style, rating: Math.max(1, e.rating), prerequisites: label(e.lines, /^Prerequisites?:\s*/),
          pool: label(e.lines, /^Dice Pool:\s*/), tricks, description: html(body) }
      };
    }
  });
}

/** Kalm rituals, grouped by Calling: "ALCHEMIST RITUALS", then each ritual with its Prerequisites. */
function readKalm(lines) {
  let calling = "";
  return walk(lines, {
    start: (l, i) => {
      const j = nextFilled(lines, i);
      return ((j > 0) && /^Prerequisites?:/.test(plain(lines[j].text))) ? { name: headingName(l.text), calling } : null;
    },
    group: l => { const m = plain(l.text).match(/^([A-Z]+) RITUALS$/i); if ( m ) calling = titleCase(m[1].toLowerCase()); },
    finish: e => {
      const wisdom = CALLINGS.find(([c]) => c === e.calling)?.[1] ?? "";
      return {
        kind: "item", type: "spell", name: e.name, page: e.page,
        system: { game: GAME, pillar: wisdom, style: "simple", rating: 1, prerequisites: label(e.lines, /^Prerequisites?:\s*/),
          tricks: labelBlock(e.lines, /^Additional Tricks:\s*/),
          description: `<p><em>Kalm ritual${e.calling ? ` (${e.calling})` : ""}</em></p>` + described(e.lines.slice(0, Math.max(0, e.lines.findIndex(l => /^Additional Tricks:/.test(plain(l.text)))) || e.lines.length)) }
      };
    }
  });
}
