/**
 * Draft manuscripts: a book before layout. One column of text, every title set as a heading, tables run together and
 * "p. XX" where a page number will be. A manuscript is read by its titles rather than by page numbers, which move
 * with every draft: each section starts below one title and stops at another.
 */

import { SKILLS, skillKey, plain, headingName, readLines, html, readStatBlocks, bookTricks, titleLike } from "./common.mjs";

const item = (type, name, page, system) => ({ kind: "item", type, name: name.trim(), page, system });
const blankLine = page => ({ text: "", heading: false, page, blank: true });
const LABEL_START = /^\*?\p{Lu}[\p{L}\d’'“”"./-]*(?: [\p{L}\d’'“”"/().-]+){0,4}:\*?(\s|$)/u;
const FIELD_LINE = /^\*?(?:(?:[A-Z][a-z]+ ){0,3}Prerequisites?|Skill|Sorcery Skill|Difficulty|Duration|Action Type|Mastery|Sceptre Pool|Skills|(?:Major |Minor )?Path Attributes|Cost):/;
const esc = v => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\*([^*]+)\*/g, "<em>$1</em>");

/**
 * Join the lines a paragraph wraps onto, and set a blank line between paragraphs. A line ends its paragraph when the
 * first word of the next line would still have fitted on it.
 */
export function paragraphs(lines) {
  const out = [];
  const width = i => {
    let w = 60;
    for ( let k = Math.max(0, i - 3); k <= Math.min(lines.length - 1, i + 3); k++ ) {
      if ( !lines[k].blank && !lines[k].heading ) w = Math.max(w, lines[k].text.length);
    }
    return w;
  };
  let current = null;
  const close = () => { if ( current ) { out.push(current, blankLine(current.page)); current = null; } };
  for ( let i = 0; i < lines.length; i++ ) {
    const l = lines[i];
    if ( l.blank ) continue;
    if ( l.heading || l.stat ) { close(); out.push(l, blankLine(l.page)); continue; }
    // A bullet or a "Label: value" line opens a paragraph even after a line that ran to the margin.
    const labelled = LABEL_START.test(l.text);
    if ( /^[•○▪]\s/.test(l.text) || labelled ) close();
    // A creature's name on a line of its own, its italic habitat line below: "Draoidi Lich" / "*Rarely found…*".
    const after = lines.slice(i + 1).find(x => !x.blank);
    if ( current && (l.text.length <= 48) && /^[A-Z]/.test(l.text) && !/[.,;:!?]$/.test(l.text) && (l.text.split(" ").length <= 6) && /^\*[A-Z]/.test(after?.text ?? "") ) close();
    if ( !current ) current = { ...l };
    else current.text = /[A-Za-z]-$/.test(current.text) ? current.text + l.text : `${current.text} ${l.text}`;
    const next = lines.slice(i + 1).find(x => !x.blank);
    const word = next ? next.text.split(" ")[0] : "";
    // The type is proportional, so a line's length says little by itself: a paragraph ends on a line with room
    // to spare that also ends a sentence, is a whole "Label: value", or is plainly short.
    const w = width(i);
    const fits = l.text.length + 1 + word.length <= w - 3;
    const ends = /[.!?:;”"’)\]*]$/.test(l.text) || (labelled && (l.text.length < w * 0.7)) || (l.text.length < w * 0.55);
    // A line of an entry's own ("Prerequisites: …", "Difficulty: 2") is whole unless it breaks off at a comma.
    const field = FIELD_LINE.test(current.text) && !/(,|\bor|\band)$/.test(l.text);
    if ( !next || next.heading || next.stat || (fits && ends) || field ) close();
  }
  close();
  return out;
}

/** "Fame (••)", "Code Breaker (•) to (•••)", "Coal Affinity (• to •••)" → the name, the lowest rating, the range. */
function rated(name) {
  const m = name.match(/\s*\(\s*(•+)\s*\)?\s*(?:(?:to|or|-|–)\s*\(?\s*(•+)\s*)?\)\s*$/i);
  if ( !m ) return { name, rating: 1, text: "" };
  return { name: name.slice(0, m.index).trim(), rating: Math.min(5, m[1].length), text: m[2] ? `${m[1]} to ${m[2]}` : "" };
}

/** A title that names nothing: a table's header or a sentence set large. */
const junk = (l, name) => (name.length > 64) || /[.;:]$/.test(name) || /\s\|\s/.test(name) || !/[A-Za-z]{2}/.test(name) || (!titleLike(plain(l.text)) && !/\(/.test(name));

/**
 * Split a section into entries, one to a title. `merge` keeps the titles inside an entry with it until the entry
 * has shown the line that closes it (a Path's "Skills:"). `starts: "L"` reads "Name: text" paragraphs instead.
 */
function split(lines, s) {
  const out = [];
  let current = null;
  let group = s.group ?? "";
  const open = (name, l, first) => {
    current = { name, page: l.page, group, lines: [], closed: false };
    out.push(current);
    if ( first ) current.lines.push({ ...l, heading: false, text: first }, blankLine(l.page));
  };
  for ( const l of lines ) {
    if ( l.blank ) { current?.lines.push(l); continue; }
    const t = plain(l.text);
    if ( l.heading ) {
      const name = headingName(l.text);
      const g = s.groups && name.match(s.groups);
      if ( g ) { group = (g[1] ?? name).trim(); current = null; continue; }
      if ( s.skip?.test(name) ) { if ( !s.merge ) current = null; continue; }
      // A title that is a line of the entry: "Size: 3", "Tricks".
      if ( s.fold?.test(name) ) { current?.lines.push({ ...l, heading: false }); continue; }
      if ( s.starts === "L" ) { current = null; continue; }
      if ( !s.loose && junk(l, name) ) { current?.lines.push({ ...l, heading: false }); continue; }
      if ( s.merge && current && !current.closed ) { current.lines.push({ ...l, heading: false, text: `**${t}**` }); continue; }
      open(name, l);
      continue;
    }
    // A title the draft left as a plain line: "Agincourt Class".
    if ( s.also?.test(t) ) { open(t, l); continue; }
    if ( s.starts === "L" ) {
      const m = t.match(/^([A-Z][\w’'/-]*(?: [\w’'/()-]+){0,3}):\s+(\S.*)$/);
      if ( m && !/^(Example|Note|Consequence|Resolution|Special)$/i.test(m[1]) ) { open(m[1], l, m[2]); continue; }
    }
    if ( current ) {
      current.lines.push(l);
      if ( s.merge && s.closes.test(t) ) current.closed = true;
    }
  }
  return out.filter(e => e.lines.some(l => !l.blank) && (!s.only || s.only.test(e.name)) && (!s.needs || e.lines.some(l => s.needs.test(plain(l.text)))));
}

/** Take the "Label: value" paragraphs out of an entry. Returns their values by label and the lines left over. */
function fields(lines, names) {
  const re = new RegExp(`^(${names}):\\s*(.*)$`, "i");
  const found = {};
  const rest = [];
  for ( const l of lines ) {
    const m = l.blank ? null : plain(l.text).match(re);
    if ( m ) { const k = m[1].toLowerCase(); found[k] = found[k] ? `${found[k]}; ${m[2]}` : m[2]; }
    else rest.push(l);
  }
  return { found, rest };
}
const shown = (found, keys) => keys.filter(k => found[k.toLowerCase()]).map(k => `<p><strong>${k}:</strong> ${esc(found[k.toLowerCase()])}</p>`).join("");
const skillsOf = text => SKILLS.filter(k => new RegExp(`\\b${k}\\b`, "i").test(text)).map(skillKey);

const READERS = {
  status: (lines, s) => split(lines, s).map(e => {
    const paren = e.name.match(/\s*\(([^()]*)\)\s*$/);
    const kinds = paren?.[1] ?? "";
    const typed = paren && /combat|social/i.test(kinds);
    return item("statusEffect", typed ? e.name.slice(0, paren.index) : e.name, e.page, {
      category: /social/i.test(kinds) && !/combat/i.test(kinds) ? "social" : (/combat/i.test(kinds) ? "combat" : "general"),
      description: (s.note ? `<p><em>${s.note}</em></p>` : "") + (/combat/i.test(kinds) && /social/i.test(kinds) ? "<p><em>Combat, Social</em></p>" : "") + html(e.lines)
    });
  }),

  area: (lines, s) => split(lines, s).map(e => {
    const paren = e.name.match(/\s*\(([^()]*)\)\s*$/);
    const system = { description: (s.note ? `<p><em>${s.note}</em></p>` : "") + html(e.lines) };
    if ( paren ) system.level = paren[1].replace(/\b\w/g, c => c.toUpperCase()).replace(" To ", " to ");
    return item("areaEffect", paren ? e.name.slice(0, paren.index) : e.name, e.page, system);
  }),

  tag: (lines, s) => split(lines, { starts: "L", ...s }).filter(e => (e.name.split(" ").length <= 4) && !/\bhits?\)/i.test(e.name)).map(e => item("tag", e.name, e.page, { kind: s.tag, description: html(e.lines) })),

  quality: (lines, s) => split(lines, s).map(e => item("quality", e.name, e.page, { description: (s.note ? `<p><em>${s.note}</em></p>` : "") + html(e.lines) })),

  power: (lines, s) => split(lines, s).map(e => {
    const r = rated(e.name);
    const f = fields(e.lines, "Cost|Prerequisites?");
    return item("power", r.name, e.page, { suite: s.suite ?? e.group, rating: /•/.test(e.name) ? r.rating : 0, cost: f.found.cost ?? "", description: shown(f.found, ["Prerequisite", "Prerequisites"]) + html(f.rest) });
  }),

  edge: (lines, s) => split(lines, s).filter(e => /•/.test(e.name) || !s.dotted).map(e => {
    const r = rated(e.name);
    const f = fields(e.lines, "(?:[A-Z][a-z]+ ){0,3}Prerequisites?");
    const group = e.group.replace(/\s*edges$/i, "");
    return item("edge", r.name, e.page, {
      kind: "edge", rating: r.rating, prerequisites: Object.values(f.found).join("; "),
      description: (group ? `<p><em>${group} Edge</em></p>` : "") + (r.text ? `<p><strong>Rating:</strong> ${r.text}</p>` : "") + html(f.rest)
    });
  }),

  /** A Path, or one part of a Path a character puts together (a bloodline, a house, a doctrine). */
  path: (lines, s, warnings, book) => split(lines, s).map(e => {
    const f = fields(e.lines, "Skills|Major Path Attributes|Minor Path Attributes|Path Attributes|Contacts");
    const major = f.found["major path attributes"];
    const minor = f.found["minor path attributes"];
    const category = typeof s.category === "function" ? s.category(e) : s.category;
    if ( !category ) return null;
    return item("path", e.name, e.page, {
      game: book.game, category, major: false,
      skills: skillsOf(f.found.skills ?? ""),
      arenas: [major && `Major: ${major}`, minor && `Minor: ${minor}`, f.found["path attributes"]].filter(Boolean).join("; "),
      contacts: f.found.contacts ?? "",
      description: shown(f.found, ["Skills", "Major Path Attributes", "Minor Path Attributes", "Path Attributes", "Contacts"]) + html(e.lines.filter(l => l.blank || !/^(Skills|Major Path Attributes|Minor Path Attributes|Path Attributes|Contacts):/i.test(plain(l.text))).map(l => (l.blank ? l : { ...l, text: l.text.replace(/^\*\*(.+)\*\*$/, "*$1*") })))
    });
  }).filter(Boolean),

  /** Magic with lines of its own: a Sorcery, a Chain, a sceptre, a crown. `map` says which line goes to which field. */
  spell: (lines, s, warnings, book) => split(lines, s).map(e => {
    const f = fields(e.lines, Object.keys(s.map).join("|"));
    const system = { game: book.game, pillar: s.pillar ?? e.group, description: "" };
    if ( s.block ) system.block = typeof s.block === "function" ? s.block(e) : s.block;
    for ( const [labelName, key] of Object.entries(s.map) ) {
      const v = f.found[labelName.toLowerCase()];
      if ( v && key ) system[key] = system[key] ? `${system[key]}; ${v}` : v;
    }
    // Lines the sheet has no field for stay at the top of the text.
    system.description = shown(f.found, Object.entries(s.map).filter(([, key]) => !key).map(([k]) => k)) + html(f.rest);
    return item("spell", e.name, e.page, system);
  }),

  gear: (lines, s) => split(lines, s).map(e => item("equipment", s.suffix && !new RegExp(s.suffix, "i").test(e.name) ? `${e.name} ${s.suffix}` : e.name, e.page, {
    kind: s.equipment ?? "gear", enhancement: 0, armor: 0, tags: s.tags ?? "", description: html(e.lines)
  })),

  antagonist: (lines, s, warnings, book) => {
    // A stat block's name is often a plain line of its own in a manuscript.
    const STAT_LABEL = /^(Template|Drives?|Role|Source|Primary Pool|Secondary Pool|Desperation Pool|Enhancements?|Defense|Integrity|Injuries|Armor|Initiative|(?:Monstrous )?Qualities|Dire Powers|Moves|Powers|Special|Note|Example)\b[^:]*:/i;
    // Each game has its own word for an antagonist's Qualities and powers; the stat block reader knows two.
    lines = lines.map(l => ((l.blank || l.heading) ? l : { ...l, text: l.text.replace(/^\*?Monstrous Qualities:\*?/i, "Qualities:").replace(/^\*?(Dire Powers|Moves):\*?/i, "Powers:") }));
    const named = [];
    lines.forEach((l, i) => {
      if ( l.blank || l.heading || l.stat ) { named.push(l); return; }
      const t = plain(l.text);
      const before = named.findLast(x => !x.blank);
      const words = t.split(" ");
      let short = (t.length <= 72) && /^[A-Z]/.test(t) && !/[.:;,!?]$/.test(t) && (words.length <= 10) && !STAT_LABEL.test(t)
        && (!/:\s/.test(t) || (t.split(":")[0].split(" ").length >= 2))
        && (words.filter(w => /^[A-Z“"(]/.test(w)).length >= words.length * 0.6);
      // The end of a title that ran onto a second line belongs to the title.
      if ( short && before?.heading && (before.text.length > 36) && (words.length <= 3) ) { before.text = `${before.text} ${t}`; return; }
      if ( short && s.nameIf ) short = s.nameIf(t, lines.slice(i + 1).filter(x => !x.blank).slice(0, 3).map(x => x.text));
      // A stat line's value can wrap onto a short line of its own: "Withdrawal)".
      const wraps = before?.stat && (/[,(]$/.test(before.text) || /\)$/.test(t) || (before.text.split("(").length > before.text.split(")").length));
      named.push((short && !wraps) ? { ...l, heading: true } : l);
    });
    // "Camila Rios: Actress, Intelligence Operative": the name is the title, the rest a line below it.
    const titled = named.flatMap(l => {
      const m = l.heading ? plain(l.text).match(/^([^:]{3,40}):\s+(\S.*)$/) : null;
      return (m && !STAT_LABEL.test(plain(l.text))) ? [{ ...l, text: m[1] }, blankLine(l.page), { ...l, heading: false, text: `*${m[2]}*` }, blankLine(l.page)] : [l];
    });
    return readStatBlocks(titled, warnings, { game: book.game, skip: s.skip });
  }
};

/**
 * Read a manuscript.
 * @param {string} text
 * @param {{name: string, game: string, sections: object[]}} book
 */
export function readManuscript(text, book) {
  const warnings = [];
  const entries = [];
  const body = paragraphs(readLines(text, { mend: false }));
  const titleOf = l => headingName(l.text);
  for ( const s of book.sections ) {
    let from = 0;
    if ( s.begin ) {
      from = body.findIndex((l, i) => l.heading && s.begin.test(titleOf(l)) && (!s.after || body.slice(0, i).some(x => x.heading && s.after.test(titleOf(x)))));
      if ( from < 0 ) { warnings.push(`${book.name}: the section “${s.label ?? s.kind}” was not found. The draft may have renamed it.`); continue; }
      from += s.keepTitle ? 0 : 1;
    }
    let to = body.length;
    if ( s.until ) {
      const i = body.findIndex((l, n) => (n > from) && l.heading && s.until.test(titleOf(l)));
      if ( i >= 0 ) to = i;
    }
    for ( const e of READERS[s.kind](body.slice(from, to), s, warnings, book) ) entries.push(e);
  }
  // Tricks, wherever they are printed: "Name (2 hits): what it does".
  const have = new Set(entries.filter(e => e.type === "trick").map(e => e.name.toLowerCase()));
  // The links of a Chain cost hits too, but belong to their Chain.
  for ( const n of ["first", "second", "third", "fourth", "fifth", "sixth", "seventh"] ) have.add(`${n} link`);
  have.add("chain breaker");
  for ( const e of bookTricks(body, entries, { skip: have }) ) entries.push(e);
  // The same title read twice (a rule repeated in an appendix) is kept once.
  const seen = new Set();
  const kept = entries.filter(e => {
    const k = `${e.kind}|${e.type ?? ""}|${e.system?.category ?? ""}|${e.name.toLowerCase()}`;
    if ( (e.kind === "item") && (e.type !== "path") && seen.has(k) ) return false;
    seen.add(k);
    return true;
  });
  return { entries: kept, warnings };
}
