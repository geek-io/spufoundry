/**
 * Any Storypath Ultra book, read by the shape of what it prints rather than by a list of its chapters.
 *
 * The readers of the core rulebooks know where each chapter is; a supplement, a Player's Guide or a collection of
 * antagonists has other pages and other titles. This reader takes everything it can recognise, wherever it stands:
 * - a stat block (Template, Drive, Primary Pool…) is an antagonist, named after the title above it, the chapter
 *   it is in, or "Unnamed antagonist" when the book prints its name as a picture;
 * - a title above "Path Skills:" is a Path, above "Cost:" and "Attunements:" a spell, above "Type:" a power,
 *   one rated in dots an Edge or an Heirloom, one with "Resolution:" a status effect, and so on;
 * - where the book sets its titles in several sizes, a Path is named after the title its whole write-up stands
 *   under, not after the last part of it ("Draconal", not the "Synthesis" its Skills are printed below);
 * - The World Below's "Community: …", "Settlement: …", "Dogma: …" titles are Dawn Paths;
 * - a title named in a stat block's Qualities or powers is that Quality or power;
 * - every "Name (2 hits): …" line is a Trick, and every equipment table row a piece of equipment;
 * - a character sheet printed as text (Concept, Skills, Attributes…) is a player character;
 * - every other titled section is a page of one journal for the book, so nothing is lost.
 * What it gets wrong is put right in the preview or afterwards; what it never read cannot be.
 */

import { titleCase, splitList } from "../parse.mjs";
import { SKILLS, skillKey, plain, headingName, readLines, html, readStatBlocks, label, described, titleLike, readEquipmentTables, bookTricks } from "./common.mjs";
import { readCharacterSheets } from "./characters.mjs";

const ADVANCES = "\u0000advances";
const STAT_START = /^(Template|Drive|Primary Pool)\s*(\([^)]*\))?:/;
const STAT_ANY = /^(Template|Drive|Primary Pool|Secondary Pool|Desperation Pool|Enhancements?|Defense|Integrity|Injury|Injuries|Armor|Initiative|Qualities|Arts|Dread Powers|Antitheses|Powers|Magic|Soul|Extras?)\s*(\([^)]*\))?:/;
/** The lines an entry opens with. Set in large type they are still lines of the entry, never titles. */
const FIELD = /^(Prerequisites?|Type|Cost|Cooldown|Attunements?|Entanglement|Injuries|Armor|Enhancement|Tags?|Range|Range\/Scope|Duration|Special|Skills|Path Skills|Path Attributes|Concept|Major Path Attributes|Minor Path Attributes|Secret Spells?|Concepts|Contacts|Resolution|Consequence|Keywords?|Wisdom|Style|Dice Pool|Readiness|Desperation|Note|Requirements?|Difficulty|Drive|Template):(\s|$)/;
/** Titles that name a list or a box, never a creature or an entry of their own. */
const GENERIC = /^(qualities|dread powers?(: .*)?|antagonist (powers?|arts?)|antitheses|actions|reactions|((new|example) )?((weapon|armor|armour|tool|gear|vehicle) )?tags?|story seeds?|story hook.*|plot hook.*|escalations?|relations|path|lineage path|special|using (a|an|the) .*|where to start|motifs|credits|introduction|(table of )?contents|tricks?|(new |example )?[\w’' -]* tricks|edges|[\w’' -]* edges|gear|relics|artifacts|heirlooms|(new |example )?(spells|rituals)|role paths)$/i;
const TIERS = "Shiver|Fright|Terror|Nightmare|Shattered Space|Grunt|Adept|Elite|Archon|Sovereign|Pest|Blight|Scourge|Horror|Professional|Villain|Nemesis|Nascent|Risen|Worthy|Eternal|Scum|Bastard|Tyrant|Beyond";

/** The World Below: the parts of a Dawn Path, each under a title that says which part it is. */
const DAWN = /^(Ancestry|Community|Settlement|Dogma|Guild):\s*(\S.*)$/i;
/** Titles over a run of Paths, and what a Path under them is. */
const PATH_GROUPS = { dialectics: "Dialectic", callings: "Calling", lineages: "Lineage", origins: "Origin", roles: "Role", heritages: "Heritage", upbringings: "Upbringing", professions: "Profession" };
/** A draft manuscript marks where a table starts and stops. */
const TABLE_START = /^\[?TABLE\]?$/i;
const TABLE_END = /^\[?(END TABLE|TABLE ENDS?)\]?$/i;
/** Lists whose entries each carry a mark of their own (a rating, "Prerequisites:"): other titles do not end them. */
const MARKED = new Set(["edge", "sorcery", "ritual", "heirloom"]);

const item = (type, name, page, system) => ({ kind: "item", type, name: name.trim(), page: page ?? "", system });
const filled = lines => lines.filter(l => !l.blank);
const size = lines => filled(lines).reduce((n, l) => n + l.text.length, 0);
const key = s => plain(s).toLowerCase().replace(/^the\s+/, "").replace(/\s*\(.*$/, "").replace(/\s*[×x]\s*\d.*$/, "").replace(/\s+\d+$/, "").replace(/[^a-z0-9]+/g, " ").trim();
const shouting = s => { const a = s.replace(/[^A-Za-z]/g, ""); return (a.length > 2) && (s.replace(/[^A-Z]/g, "").length >= a.length * 0.7); };
const esc = v => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;");

/* -------------------------------------------- */
/*  The table of contents                       */
/* -------------------------------------------- */

/**
 * The contents pages at the front of a book: which pages they are, and the chapters they list with their pages.
 * A chapter is an entry set as a title or in capitals.
 */
export function readContents(text) {
  const pages = [];
  let current = null;
  for ( const raw of String(text).replace(/\r/g, "").split("\n") ) {
    const m = raw.match(/^\[\[p\.(-?\d+)\]\]$/);
    if ( m ) { pages.push(current = { page: Number(m[1]), lines: [] }); continue; }
    if ( current && raw.trim() ) current.lines.push(raw.trim());
  }
  const out = { pages: new Set(), chapters: [] };
  const front = Math.max(8, Math.ceil(pages.length * 0.08));
  for ( const p of pages.slice(0, front) ) {
    const numbered = p.lines.filter(l => /\D\s*\d{1,3}\*?$/.test(l) || /^(#+\s*)?\d{1,3}\s+\D/.test(l));
    // The last page of the contents can be short, or shared with something else.
    const runsOn = out.pages.has(p.page - 1) && (p.lines.length < 60) && (numbered.length >= p.lines.length * 0.25);
    if ( !runsOn && ((p.lines.length < 6) || (numbered.length < p.lines.length * 0.5)) ) continue;
    out.pages.add(p.page);
    for ( const l of p.lines ) {
      const heading = /^#+ /.test(l);
      // A line that also starts with a number is two columns run together: its page cannot be trusted.
      const m = plain(l.replace(/^#+\s*/, "")).match(/^(\D.*?[^\d\s])\s*(\d{1,3})$/);
      if ( !m || !heading ) continue;
      const name = headingName(m[1].replace(/[:.\s]+$/, ""));
      if ( name.length >= 3 ) out.chapters.push({ name, page: Number(m[2]) });
    }
  }
  const last = out.pages.size ? Math.max(...out.pages) : -Infinity;
  out.chapters = out.chapters.filter((c, n, all) => (c.page > last) && (all.findIndex(x => x.page === c.page) === n)).sort((a, b) => a.page - b.page);
  // One or two titles with a page beside them are not a list of chapters.
  if ( out.chapters.length < 3 ) out.chapters = [];
  return out;
}

/* -------------------------------------------- */
/*  Lines                                       */
/* -------------------------------------------- */

/**
 * The book's lines with their titles settled: the contents pages left out, large type that is a line of an entry
 * or a sentence of a box made ordinary text again, and each chapter of the contents given its title where the
 * book prints that title as a picture.
 */
function prepare(text) {
  const furniture = new Map();
  let lines = readLines(text, { furniture });
  const toc = readContents(text);
  if ( toc.pages.size ) { const last = Math.max(...toc.pages); lines = lines.filter(l => (l.page === null) || (l.page > last)); }
  // A manuscript's tables stand between "[TABLE]" and "[END TABLE]": their rows are no titles, whatever size they
  // are set in. The first line may be the table's own title.
  for ( let i = 0; i < lines.length; i++ ) {
    if ( lines[i].blank || !TABLE_START.test(plain(lines[i].text)) ) continue;
    let end = -1;
    for ( let k = i + 1; (k < lines.length) && (k < i + 400); k++ ) {
      if ( lines[k].blank ) continue;
      const t = plain(lines[k].text);
      if ( TABLE_END.test(t) ) { end = k; break; }
      if ( TABLE_START.test(t) ) break;
    }
    if ( end < 0 ) continue;
    let first = true;
    for ( let k = i + 1; k < end; k++ ) {
      if ( lines[k].blank ) continue;
      if ( lines[k].heading && !(first && titleLike(headingName(lines[k].text))) ) lines[k] = { ...lines[k], heading: false, table: true };
      else if ( !lines[k].heading ) lines[k] = { ...lines[k], table: true };
      first = false;
    }
    lines[i] = { ...lines[i], heading: false, blank: true, text: "" };
    lines[end] = { ...lines[end], heading: false, blank: true, text: "" };
    i = end;
  }
  const out = [];
  const after = i => lines.slice(i + 1).find(x => !x.blank);
  // How many brackets the stat block being read has open: its value runs on until they close.
  let depth = 0;
  const count = t => t.split("(").length - t.split(")").length;
  const stat = (l, t) => { while ( out.at(-1)?.blank ) out.pop(); depth += count(t); out.push({ ...l, heading: false, stat: true, text: t }); };
  for ( const [i, l] of lines.entries() ) {
    if ( l.blank ) { out.push(l); continue; }
    // "Dread Powers: Actions" is the title of a list, not the line of a stat block it reads like.
    if ( /^(Qualities|Dread Powers|Antagonist Powers|Powers|Arts|Antitheses):\s*(Actions|Reactions)$/i.test(plain(l.text)) ) { depth = 0; out.push({ ...l, heading: true, stat: false }); continue; }
    if ( l.stat && !l.heading ) { const t = plain(l.text); depth = (STAT_ANY.test(t) || /^Special:/.test(t)) ? count(t) : depth + count(t); out.push(l); continue; }
    if ( !(l.heading && out.findLast(x => !x.blank)?.stat) ) depth = 0;
    // A name in capitals with its rating in dots ("ARMOR EXPERT (••)") is a title, whatever size it is set in.
    if ( !l.heading && !l.stat && /^[A-Z0-9][A-Z0-9 ’'&,:\/-]{2,48}\s*\((?:[^()•]*;\s*)?•+(?:\s*(?:TO|to|-|–)\s*•+)?\)$/.test(plain(l.text)) ) { depth = 0; out.push({ ...l, heading: true }); continue; }
    if ( !l.heading || l.stat ) { out.push(l); continue; }
    const t = plain(l.text);
    // "— Boneshaker, Iprecean Ichori" under a line of speech says who spoke it.
    if ( /^[—–]\s*\S/.test(t) ) { out.push({ ...l, heading: false, text: `*${t}*` }); continue; }
    // A stat block set in large type: the end of a list that wrapped ("Piercing, Transcendent)") is no title.
    const prev = out.findLast(x => !x.blank);
    const next = after(i);
    if ( prev?.stat && !STAT_START.test(t) && ((depth > 0) || ((t.includes(",") || (count(t) < 0) || /[×x]\s*\d$/.test(t)) && (!next || next.stat || next.heading))) ) { stat(l, t); continue; }
    if ( /^advance(ment)?s:?$/i.test(t) ) { out.push({ ...l, heading: false, text: ADVANCES }); continue; }
    // "Path PLAY A MINISTER IF YOU WANT TO:" is the title "Path" run into the box beside it.
    const run = t.match(/^((?:Lineage )?Path)\s+(PLAY\b.*)$/);
    if ( run ) { out.push({ ...l, text: run[1] }, { ...l, heading: false, text: run[2] }); continue; }
    if ( FIELD.test(t) ) { out.push({ ...l, heading: false, text: t }); continue; }
    const name = headingName(t);
    // A sentence set large ("The caster calls a storm out of a clear sky") has ordinary words in lower case;
    // small capitals ("drAgoNS of gAiA") only look that way.
    const sentence = !/[a-z][A-Z]/.test(t) && (t.split(/\s+/).filter(w => /^[a-z’'-]{4,}[.,;:!?]?$/.test(w)).length >= 2);
    if ( (t.length > 64) || sentence || !titleLike(name) || /^[a-z]/.test(t) || /[-–,]$/.test(t) ) { out.push({ ...l, heading: false, large: true, text: `*${t.replace(/\*/g, "")}*` }); continue; }
    out.push(l);
  }
  // A name printed in the text's own type on the line above a stat block ("Summoned Snake", then "Template: Pest")
  // is that block's title.
  for ( let i = 1; i < out.length; i++ ) {
    if ( out[i].blank || out[i].heading || !STAT_START.test(plain(out[i].text)) ) continue;
    let p = i - 1;
    while ( (p >= 0) && out[p].blank ) p--;
    if ( (p < 0) || out[p].heading || out[p].stat || out[p].large || out[p].table || /^\*/.test(out[p].text) ) continue;
    const t = plain(out[p].text);
    if ( (t.length > 40) || (t.split(/\s+/).length > 5) || /[.?!,:;)]$/.test(t) || FIELD.test(t) || STAT_ANY.test(t) || !titleLike(headingName(t)) || !/^[A-Z]/.test(t) || GENERIC.test(t) ) continue;
    let pp = p - 1;
    while ( (pp >= 0) && out[pp].blank ) pp--;
    const closed = (pp < 0) || out[pp].heading || (out[pp].page !== out[p].page) || /[.!?:”"*)]$/.test(out[pp].text.trim());
    if ( closed ) out[p] = { ...out[p], heading: true, level: 9, runin: true };
  }
  // Chapters: the title the contents name, on the page they name. Where the page has no such title, give it one.
  const same = (a, b) => key(a) === key(b);
  for ( const c of toc.chapters ) {
    const at = out.findIndex(l => (l.page !== null) && (l.page >= c.page));
    if ( (at < 0) || (out[at].page > c.page + 1) ) continue;
    const real = out.findIndex((l, i) => (i >= at) && l.heading && (l.page <= c.page + 1) && same(headingName(l.text), c.name));
    // The chapter starts at the top of its page, whatever text stands above the title there.
    const above = (real < 0) ? 0 : out.slice(at, real).filter(l => !l.blank && !l.heading).length;
    if ( (real >= 0) && (above <= 2) ) out[real] = { ...out[real], chapter: c.name };
    else out.splice(at, 0, { text: c.name, heading: true, page: c.page, blank: false, chapter: c.name, synthetic: true }, { text: "", heading: false, page: c.page, blank: true });
  }
  return { lines: out, toc, furniture };
}

/** Every name a stat block lists under its Qualities and its powers, with the kind of power. */
function listedNames(lines) {
  const qualities = new Set();
  const powers = new Map();
  for ( let i = 0; i < lines.length; i++ ) {
    const m = lines[i].blank ? null : plain(lines[i].text).match(/^(Qualities|Arts|Dread Powers|Antitheses|Powers)\s*(?:\([^)]*\))?:\s*(.*)$/);
    if ( !m ) continue;
    let value = m[2];
    for ( let k = i + 1; (k < lines.length) && !lines[k].blank && !lines[k].heading && !STAT_ANY.test(plain(lines[k].text)) && !/^Special:/.test(plain(lines[k].text)) && (k < i + 5); k++ ) value += ` ${plain(lines[k].text)}`;
    for ( const n of splitList(value) ) {
      const k = key(n);
      if ( !k || /^\d|^(none|any|actions|reactions)$/.test(k) || (k.length > 40) ) continue;
      if ( m[1] === "Qualities" ) qualities.add(k);
      else powers.set(k, { Arts: "Antagonist Art", "Dread Powers": "Dread Power", Antitheses: "Antithesis", Powers: "Antagonist Power" }[m[1]]);
    }
  }
  return { qualities, powers };
}

/* -------------------------------------------- */
/*  Shapes                                      */
/* -------------------------------------------- */

/** "Fame (••)", "Escape Artist (L)", "Creature of Darkness (L to LL)": the name, the lowest rating and the range. */
function rated(raw, game) {
  const glyph = game === "curseborne" ? "[•L]+|Y+" : "•+|Y+";
  // "(• to •••)", "(Y TO YYY)", "(Armed and Unarmed; •• to •••)"
  const m = plain(raw).match(new RegExp(`\\s*\\(\\s*([^()•]*?;\\s*)?((?:${glyph})(?:\\s*(?:to|TO|or|OR|-|–)\\s*(?:${glyph}))?)\\s*\\)\\s*$`));
  if ( !m ) return null;
  const text = m[2].replace(/[LY]/g, "•").replace(/TO/, "to").replace(/OR/, "or");
  const note = (m[1] ?? "").replace(/;\s*$/, "").trim();
  return { name: plain(raw).slice(0, m.index), rating: Math.min(5, Math.min(...text.split(/\s*(?:to|or|-|–)\s*/).map(d => d.length))), text, note: note ? titleCase(note).replace(/ And /g, " and ") : "" };
}

/** A title as the book means it. Curseborne's small capitals print a lower-case l as a capital: "FieLd Medic". */
function nameOf(raw, game) {
  let t = plain(raw);
  if ( game === "curseborne" ) t = t.split(" ").map(w => (/[a-z]/.test(w) ? w.replace(/(?!^)L/g, "l") : w)).join(" ");
  return headingName(t);
}

const first = (body, n = 5) => filled(body).slice(0, n).map(l => plain(l.text));
const has = (body, re) => filled(body).some(l => re.test(plain(l.text)));

/** What kind of list a title opens, if it opens one. */
function groupOf(name) {
  const n = name.toLowerCase();
  if ( /^((new|antagonist|monstrous|crew|rig|example) )?qualit(y|ies)$/.test(n) ) return { kind: "quality" };
  if ( /^((new|example) )?(dread powers?|antagonist powers?|antagonist arts?|antitheses|antithesis|dire powers)(: .*)?$/.test(n) ) {
    return { kind: "power", suite: /dread/.test(n) ? "Dread Power" : (/antithes/.test(n) ? "Antithesis" : (/art/.test(n) ? "Antagonist Art" : "Antagonist Power")) };
  }
  if ( /^(actions|reactions)$/.test(n) ) return { kind: "power", keep: true };
  const tags = n.match(/^((new|example) )?(?:([\w’'-]+) )?(?:[\w’'-]+ )?tags?$/);
  if ( tags ) return { kind: "tag", tag: { weapon: "weapon", armor: "armor", armour: "armor", tool: "gear", gear: "gear", vehicle: "vehicle" }[tags[3]] ?? "other" };
  // At the Gates: the techniques of an Art, the spells of a Pillar and of each of its Blocks.
  const art = name.match(/^the art of (.+)$/i);
  if ( art ) return { kind: "technique", art: art[1] };
  const pillar = name.match(/^the pillars? of (.+)$/i);
  if ( pillar ) return { kind: "pillar", pillar: /^magic$/i.test(pillar[1]) ? "" : pillar[1] };
  // The World Below: Theses and Syntheses are kept as Edges, Sorceries as spells.
  if ( /^(thesis|theses)$/.test(n) ) return { kind: "edge", edge: "thesis", label: "Theses" };
  if ( /^(synthesis|syntheses)$/.test(n) ) return { kind: "edge", edge: "synthesis", label: "Syntheses" };
  if ( /^(sorcery|sorceries|[\w’' -]+ sorceries)$/.test(n) ) return { kind: "sorcery" };
  if ( /^(gear|relics|artifacts|heirlooms)$/.test(n) ) return { kind: "heirloom", label: name };
  if ( /edges$/.test(n) ) return { kind: "edge", label: name };
  if ( /rituals$/.test(n) ) return { kind: "ritual", label: name };
  if ( /paths$/.test(n) ) return { kind: "path", label: name.replace(/^(new|example)\s+/i, "").replace(/\s*paths$/i, "") };
  return null;
}

/* -------------------------------------------- */
/*  A manuscript's tables of equipment          */
/* -------------------------------------------- */

const SMALL_WORD = /^(a|an|and|as|at|by|for|from|in|into|of|on|or|the|to|with)$/;

/**
 * "Head of the Fallen This flail has a silver skull for its head": a manuscript sets a row's cells one after the
 * other with nothing between them. The name is in title case; the description is a sentence, so its first word
 * is followed by words in lower case.
 * @returns {[string, string]|null}
 */
export function splitNameDescription(text) {
  // "Hzetik HelmFinely scaled": the cells stand so close that the words ran together.
  const words = text.replace(/([a-z’'])([A-Z][a-z])/g, "$1 $2").split(/\s+/).filter(Boolean);
  const cap = w => /^[A-Z0-9“"‘']/.test(w);
  for ( let k = 1; k < words.length - 1; k++ ) {
    if ( !cap(words[k]) ) continue;
    let n = k + 1;
    while ( (n < words.length) && SMALL_WORD.test(words[n]) ) n++;
    if ( (n >= words.length) || cap(words[n]) ) continue;
    // "Forgotten Blade A Yorothi longsword": the sentence starts at its article.
    const at = ((k > 1) && /^(A|An|The)$/.test(words[k - 1])) ? k - 1 : k;
    return [words.slice(0, at).join(" "), words.slice(at).join(" ")];
  }
  return null;
}

/**
 * The rows of a manuscript's table of weapons, armor or tools: a name, what it is, and its tags in italics, with
 * a line now and then that names the kind of thing the rows under it are ("Short Blades", "Bludgeons").
 */
function readGearRows(rows, { kind, page, warnings }) {
  const out = [];
  let group = "";
  let open = [];
  rows.forEach((x, n) => {
    const raw = x.text.trim();
    const t = plain(raw);
    if ( !open.length ) {
      const header = t.match(/^(.*?)\s*Description\s+Tags$/i);
      if ( header ) { if ( header[1] && !/^(name|item|weapons?|armou?r|tools?)$/i.test(header[1]) ) group = header[1]; return; }
      if ( !raw.includes("*") && (t.length <= 40) && (t.split(/\s+/).length <= 5) && !/[.,;:]$/.test(t) && titleLike(t) && rows[n + 1] ) { group = t; return; }
    }
    open.push(x);
    const next = rows[n + 1];
    if ( !/\*[^*]+\*(\s*[×x]\s*\d+)?\s*[.,]?$/.test(raw) || (next && /^\*/.test(next.text.trim())) ) return;
    const text = open.map(o => o.text.trim()).join(" ");
    const first = open[0];
    open = [];
    const tail = text.match(/((?:\*[^*]+\*(?:\s*[×x]\s*\d+)?\s*[,.]?\s*)+)$/);
    const cells = splitNameDescription(plain(text.slice(0, tail.index)));
    if ( !cells ) { warnings.push(`A row of the table on p.${first.page ?? page ?? "?"} could not be split into a name and a description: "${plain(text).slice(0, 60)}…"`); return; }
    const tags = plain(tail[1]).replace(/([a-z])\s*[x×]\s*(\d)/g, "$1 ×$2").replace(/\s*,\s*/g, ", ").replace(/[.,]\s*$/, "").trim();
    const padded = [...tags.matchAll(/\bPadded\b(?:\s*[×x]\s*(\d))?/gi)].reduce((sum, m) => sum + Number(m[1] ?? 1), 0);
    out.push(item("equipment", cells[0], first.page ?? page, {
      kind, enhancement: (kind === "weapon") ? 1 : 0, armor: (kind === "armor") ? padded : 0, tags,
      description: `${group ? `<p><em>${esc(group)}</em></p>` : ""}<p>${esc(cells[1])}</p>`
    }));
  });
  return out;
}

/* -------------------------------------------- */
/*  The reader                                  */
/* -------------------------------------------- */

/**
 * @param {string} text                 The book's text, with the PDF reader's page and title marks.
 * @param {object} [options]
 * @param {string} [options.game]       The game the book is for ("curseborne", "atg", "twb"…), when known.
 * @param {boolean} [options.sections]  Keep every other titled section as a journal page (default true).
 */
export function parseAny(text, { game = "core", sections = true } = {}) {
  const warnings = [];
  const { lines, toc, furniture } = prepare(text);
  const listed = listedNames(lines);
  // A book that gives its powers a "Type:" line gives it to all of them.
  const typedPowers = lines.filter(l => !l.blank && /^Type:\s/.test(plain(l.text))).length >= 3;
  const consumed = new Array(lines.length).fill(false);
  const take = (a, b) => { for ( let k = a; k < b; k++ ) consumed[k] = true; };
  const entries = [];

  // Chapters, from the contents. Without contents the whole book is one.
  const marks = lines.map((l, i) => (l.chapter ? i : -1)).filter(i => i >= 0);
  const spans = marks.length ? marks.map((at, n) => ({ name: lines[at].chapter, from: at, to: marks[n + 1] ?? lines.length })) : [];
  if ( !spans.length || (spans[0].from > 0) ) spans.unshift({ name: "", from: 0, to: spans[0]?.from ?? lines.length });
  const chapterOf = i => spans.findLast(s => s.from <= i) ?? spans[0];
  // Where the book sets its titles in several sizes, a title stands under the nearest one above it set larger.
  const levelled = new Set(lines.filter(l => l.heading && l.level && !l.runin).map(l => l.level)).size > 1;
  const parentOf = i => {
    if ( !levelled || !lines[i].level ) return -1;
    for ( let k = i - 1; k >= 0; k-- ) if ( lines[k].heading && lines[k].level && (lines[k].level < lines[i].level) ) return k;
    return -1;
  };

  /* ---- Antagonists ---- */

  const nameable = l => {
    if ( !l.heading ) return false;
    const n = headingName(l.text);
    return (n.length <= 50) && /^[A-Z]/.test(n) && !/[.?!,:;]$/.test(n) && !GENERIC.test(n) && !listed.qualities.has(key(n)) && !listed.powers.has(key(n));
  };
  // A stat block with no title above it since the block before: name it, so it is read all the same.
  for ( const span of spans ) {
    let named = false;
    let pooled = true;
    for ( let i = span.from; i < span.to; i++ ) {
      const l = lines[i];
      if ( l.blank ) continue;
      if ( nameable(l) ) { named = true; continue; }
      const t = plain(l.text);
      if ( !STAT_START.test(t) ) continue;
      // The pools of a block a box cut in two ("Template: …", a story seed, "Primary Pool: …") are no new block.
      const carriesOn = /^Primary Pool/.test(t) && !pooled;
      if ( !named && !carriesOn ) {
        // The running title at the foot of the page names the chapter, in capitals; failing that, no name at all.
        const running = [0, 1, -1, 2].map(d => furniture.get((l.page ?? 0) + d)).find(t => t && (/[a-z][A-Z]/.test(t) || shouting(t)));
        const name = running ? headingName(running) : `Unnamed antagonist (p.${l.page ?? "?"})`;
        if ( running ) warnings.push(`A stat block on p.${l.page ?? "?"} has no name printed above it; it was named "${name}" after the running title of its page.`);
        lines.splice(i, 0, { text: name, heading: true, page: l.page, blank: false, synthetic: true });
        consumed.push(false);
        for ( const s of spans ) { if ( s.from > i ) s.from++; if ( s.to > i ) s.to++; }
        if ( !running ) warnings.push(`A stat block on p.${l.page ?? "?"} has no name printed above it; it is called "${name}". Rename it in the list below.`);
        i++;
      }
      // Run past the block's own lines: they never name the next one.
      pooled = /^Primary Pool/.test(t);
      let last = i;
      for ( let k = i + 1; k < span.to; k++ ) {
        const x = lines[k];
        if ( x.blank ) continue;
        if ( x.heading ) break;
        const u = plain(x.text);
        if ( !STAT_ANY.test(u) && !/^[a-z(×]/.test(u) && !/[,(]$/.test(plain(lines[last].text)) ) break;
        if ( /^Primary Pool/.test(u) ) pooled = true;
        last = k;
      }
      i = last;
      named = false;
    }
  }
  // Character sheets printed as text: read first, so their Skills and Contacts are not taken for a Path's.
  const sheets = readCharacterSheets(lines, { game });
  for ( const c of sheets ) take(c._at.title, c._at.end);
  // What the sheets list by name (a Path, a spell, a Thesis) says what the title of that name is.
  const onSheets = new Map();
  for ( const c of sheets ) for ( const it of c.items ) if ( (it.type !== "equipment") && !onSheets.has(key(it.name)) ) onSheets.set(key(it.name), it);
  const skip = { test: n => GENERIC.test(n) || listed.qualities.has(key(n)) || listed.powers.has(key(n)) };
  const actors = [];
  for ( const span of spans ) {
    // "Injuries: Half" under a power's title is the power's own line: keep it out of the stat block above it.
    let inside = false;
    const part = lines.slice(span.from, span.to).map((l, k, all) => {
      if ( l.heading ) {
        const n = headingName(l.text);
        const below = all.slice(k + 1).filter(x => !x.blank).slice(0, 3).map(x => plain(x.text));
        inside = listed.qualities.has(key(n)) || listed.powers.has(key(n)) || below.some(t => /^(Type|Prerequisites?|Cost):/.test(t));
        return l;
      }
      return (inside && !l.blank && STAT_ANY.test(plain(l.text)) && !STAT_START.test(plain(l.text))) ? { ...l, text: `\u200b${l.text}` } : l;
    });
    if ( !part.some(l => !l.blank && STAT_START.test(plain(l.text))) ) continue;
    for ( const e of readStatBlocks(part, warnings, { game, skip }) ) {
      const at = e._at;
      // "Primary Pool: See Milestone Two" is a form to fill in, not a creature.
      const numbers = [e.system.pools?.primary?.value, e.system.pools?.secondary?.value, e.system.pools?.desperation?.value, e.system.defense?.value, e.system.injuries?.max].some(v => Number(v) > 0);
      const told = part.slice(at.start, at.end + 1).filter(x => !x.blank && /:\s*See\b/.test(plain(x.text))).length;
      if ( !numbers || (told >= 3) ) { warnings.push(`"${e.name}" (p.${e.page || "?"}) is set out like a stat block but gives no numbers of its own; it was left as text.`); continue; }
      actors.push({ entry: e, span, title: at.title + span.from, start: at.start + span.from, end: at.end + span.from, base: at.base });
    }
  }
  for ( const a of actors ) take(a.title, a.end + 1);

  /* ---- Paths ---- */

  const heads = lines.map((l, i) => (l.heading ? i : -1)).filter(i => i >= 0);
  const nextHead = i => heads.find(h => h > i) ?? lines.length;
  // A write-up opens on a line of large type at the head of its page (a motto, a boast, a line of speech).
  const opener = k => {
    // A box that starts a page is no opening line: it is long, or begins with its title in capitals.
    if ( !lines[k].large || (lines[k].text.length > 160) || /^\*?[A-Z]{4,}\b/.test(lines[k].text) ) return false;
    for ( let j = k - 1; j >= 0; j-- ) { if ( lines[j].blank ) continue; return (lines[j].page !== lines[k].page); }
    return true;
  };
  let group = null;
  let groupTitle = "";
  let groupLevel = 0;
  let groupAt = -1;
  let pathEnd = 0;
  for ( const i of heads ) {
    if ( consumed[i] ) continue;
    const l = lines[i];
    const name = nameOf(l.text, game);
    const g = groupOf(name);
    if ( g?.kind === "path" ) { groupTitle = g.label; groupLevel = 0; groupAt = -1; }
    // "Dialectics", "Callings": what the Paths under the title are, until a title as large as it comes.
    else if ( PATH_GROUPS[name.toLowerCase()] ) { groupTitle = PATH_GROUPS[name.toLowerCase()]; groupLevel = l.level ?? 0; groupAt = i; }
    else if ( (groupAt >= 0) && (l.chapter || (i - groupAt > 1500) || ((levelled && groupLevel) ? (l.level && (l.level <= groupLevel)) : /^(chapter|part|appendix)\b/i.test(name))) ) { groupTitle = ""; groupLevel = 0; groupAt = -1; }
    // The World Below: "Community: Furundin", "Dogma: Cult of the Mother Serpent". A Dogma has no Skills of its own.
    const dawn = (game === "twb") ? plain(l.text).match(DAWN) : null;
    if ( dawn ) {
      let end = lines.length;
      for ( const h of heads ) {
        if ( h <= i ) continue;
        const n = nameOf(lines[h].text, game);
        const larger = levelled && lines[h].level && l.level && (lines[h].level <= l.level);
        if ( consumed[h] || larger || DAWN.test(plain(lines[h].text)) || /\b(table|quick reference)$/i.test(n) || groupOf(n) || PATH_GROUPS[n.toLowerCase()]
          || (!levelled && /^(ancestr(y|ies)|communit(y|ies)|settlements?|dogmas?|guilds?)( and (communities|settlements))?$/i.test(n)) ) { end = h; break; }
      }
      const kind = titleCase(dawn[1].toLowerCase());
      let body = lines.slice(i + 1, end);
      // Pasted text has no sizes to tell where a write-up stops: a community's ends at its Skills.
      const at = body.findIndex(x => !x.blank && /^Skills:/.test(plain(x.text)));
      if ( !levelled && (at >= 0) ) { let k = at + 1; while ( (k < body.length) && !body[k].blank && !body[k].heading && (k < at + 3) ) k++; end = i + 1 + k; body = body.slice(0, k); }
      if ( size(body) >= 200 ) {
        const skills = label(body, /^Skills:\s*/);
        const shown = body.map(x => (x.heading ? { ...x, heading: false, text: `**${headingName(x.text)}**` } : x));
        entries.push(item("path", headingName(dawn[2]), l.page, { game, category: `Dawn (${kind})`, major: false,
          skills: SKILLS.filter(k => new RegExp(`\\b${k}\\b`, "i").test(skills)).map(skillKey), arenas: "", description: html(shown) }));
        take(i, end);
        pathEnd = end;
        continue;
      }
    }
    const plainPath = /^(lineage )?path$/i.test(name);
    // A Family's Path runs to the foot of its page; any other entry to the next title.
    let end = nextHead(i);
    if ( plainPath ) {
      // A Family's Path runs on, over the page if need be, to the words that open the next Family's write-up.
      end = lines.findIndex((x, k) => (k > i) && ((opener(k) && ((x.page ?? 0) > (l.page ?? 0))) || ((x.page ?? 0) > (l.page ?? 0) + 2) || (x.heading && /^(lineage )?path$/i.test(headingName(x.text)))));
      if ( end < 0 ) end = lines.length;
    }
    const body = lines.slice(i + 1, end).filter((x, k) => !consumed[i + 1 + k]);
    if ( !has(body, /^(Path )?Skills:/) || !has(body, /^((Major |Minor )?Path Attributes|Contacts|Secret Spells?):/) ) continue;
    const system = { game, description: "" };
    const skills = label(body, /^(Path )?Skills:\s*/);
    system.skills = SKILLS.filter(s => new RegExp(`\\b${s}\\b`, "i").test(skills)).map(skillKey);
    const major = label(body, /^Major Path Attributes:\s*/);
    const minor = label(body, /^Minor Path Attributes:\s*/);
    const flat = label(body, /^Path Attributes:\s*/);
    system.arenas = [major && `Major: ${major}`, minor && `Minor: ${minor}`, flat].filter(Boolean).join("; ");
    const contacts = label(body, /^Contacts:\s*/);
    if ( contacts ) system.contacts = contacts;
    const secret = label(body, /^Secret Spells?:\s*/);
    if ( secret ) system.secretSpell = secret;
    let title = name;
    let from = i + 1;
    // The Skills stand under the last part of a write-up ("Synthesis", under "Draconal"): the Path is named after
    // the title the parts stand under, where no other Path has been read since, it is no title of a list, and the
    // parts between are all set like the last one.
    if ( !plainPath && levelled ) {
      const p = parentOf(i);
      const pn = (p >= 0) ? nameOf(lines[p].text, game) : "";
      const parts = heads.filter(h => (h > p) && (h < i));
      const list = !pn || groupOf(pn) || PATH_GROUPS[pn.toLowerCase()] || GENERIC.test(pn) || lines[p].chapter || /^(chapter|part|appendix|book)\b/i.test(pn) || !titleLike(pn) || (pn.length > 50);
      const skilled = (p >= 0) && lines.slice(p, i).some(x => !x.blank && /^(Path )?Skills:/.test(plain(x.text)));
      if ( (p >= pathEnd) && !consumed[p] && !list && !skilled && parts.length && parts.every(h => !consumed[h] && (lines[h].level === l.level)) ) {
        title = pn;
        from = p + 1;
      }
    }
    // Pasted text has no sizes: under "Dialectics" or "Callings", a Path is named after the first title since the
    // list's own or the Path before it.
    if ( !plainPath && !levelled && (groupAt >= 0) ) {
      const first = heads.find(h => (h > Math.max(groupAt, pathEnd - 1)) && (h < i) && !consumed[h] && (i - h < 400));
      const fn = (first !== undefined) ? nameOf(lines[first].text, game) : "";
      if ( fn && titleLike(fn) && !groupOf(fn) && !GENERIC.test(fn) && !lines.slice(first, i).some(x => !x.blank && /^(Path )?Skills:/.test(plain(x.text))) ) { title = fn; from = first + 1; }
    }
    if ( plainPath ) {
      // The Family's own name is printed as a picture; its Path names it all the same.
      const around = [...lines.slice(Math.max(pathEnd, i - 14), i), ...body].filter(x => !x.blank).map(x => plain(x.text)).join(" ");
      const urge = around.match(/Major Path [A-Z][a-z]+,\s*([A-Z][^:]{2,40}?)(?:\s+Family)?\s*:/);
      const play = around.match(/PLAY (?:AN?\s+|THE\s+|ONE OF THE\s+)?(.{2,40}?)\s+IF YOU WANT TO/);
      const duty = around.match(/Path Attributes:[^:]*?\b([A-Z][a-z]+) Duty:/);
      title = urge ? urge[1] : (play ? titleCase(play[1]) : (duty ? duty[1] : `${name} (p.${l.page ?? "?"})`));
      if ( !urge && !play && !duty ) warnings.push(`A Path on p.${l.page ?? "?"} has no name printed in its text; it is called "${title}".`);
      system.category = /^lineage/i.test(name) ? "Lineage" : (secret || major ? "Family" : "Path");
      system.major = /^lineage/i.test(name);
      // Its write-up is the page before, as far back as the entry before it.
      if ( !/^lineage/i.test(name) ) {
        // From the words that open it, up to three pages back; failing that, the page before.
        let start = -1;
        for ( let k = i - 1; (k >= pathEnd) && ((lines[k].page ?? 0) >= (l.page ?? 0) - 3) && !consumed[k]; k-- ) if ( opener(k) ) { start = k; break; }
        if ( start < 0 ) start = lines.findIndex((x, k) => (k >= pathEnd) && (k < i) && !consumed[k] && ((x.page ?? 0) >= (l.page ?? 0) - 1));
        if ( start >= 0 ) from = start;
      }
    }
    else system.category = groupTitle || (flat && !major ? "Role" : "Path");
    // A write-up read from the title above its parts keeps every part's title; one found from its Path box does not
    // repeat the word "Path".
    const whole = !plainPath && (from <= i);
    const shown = lines.slice(Math.min(from, i + 1), end).filter((x, k) => whole || ((Math.min(from, i + 1) + k) !== i)).map(x => (x.heading ? { ...x, heading: false, text: `**${headingName(x.text)}**` } : x));
    system.description = html(shown);
    entries.push(item("path", title, lines[whole ? from - 1 : Math.min(from, i)].page ?? l.page, system));
    take(whole ? from - 1 : Math.min(from, i), end);
    pathEnd = end;
  }

  /* ---- Everything else with a title ---- */

  const left = [];
  group = null;
  let lead = "";
  let pillar = "";
  let block = "";
  for ( const i of heads ) {
    if ( consumed[i] ) { continue; }
    const l = lines[i];
    const end = nextHead(i);
    const body = lines.slice(i + 1, end).filter((x, k) => !consumed[i + 1 + k]);
    const raw = plain(l.text);
    const r = rated(raw, game);
    const name = nameOf(r ? r.name : raw, game);
    const page = l.page;
    const top = first(body);
    const chars = size(body);
    const g = groupOf(name);
    const made = e => { entries.push(e); Object.defineProperty(e, "_line", { value: i, enumerable: false }); take(i, end); };
    // A title set larger than the title of the list being read ends the list.
    if ( group?.level && l.level && (l.level < group.level) && !g ) group = null;
    // A box of advice in the middle of a list is not one of its entries, and does not end it.
    if ( chars && !g && filled(body).every(x => x.large) ) { left.push({ at: i, end, name, page, body, generic: GENERIC.test(name), group: false }); continue; }
    // The entries of one list are all set alike: a title in other type is the next section, not one more entry.
    const caps = shouting(raw);
    const alike = () => { if ( group.caps === undefined ) group.caps = caps; return group.caps === caps; };

    // A manuscript's table of weapons, armor or tools, under its title.
    const gear = !r && name.match(/^(?:(?:new|example|sample|more)\s+)?(weapons|armou?r|tools|gear|equipment)$/i);
    if ( gear && (body.filter(x => !x.blank && x.table).length >= 2) ) {
      const kind = /armou?r/i.test(gear[1]) ? "armor" : (/weapons/i.test(gear[1]) ? "weapon" : "gear");
      const found = readGearRows(body.filter(x => !x.blank && x.table), { kind, page, warnings });
      if ( found.length ) { for ( const e of found ) made(e); continue; }
    }
    // A spell: its cost and attunements (Curseborne), its keyword (At the Gates), its Wisdom (The World Below).
    const costs = top.find(t => /^Cost:/.test(t)) ?? "";
    // At the Gates: a spell names its cooldown; it belongs to the Pillar and Block whose titles stand above it.
    const cooldown = top.map(t => t.match(/^Cooldown:\s*(dynamic|elevated|iconic)/i)?.[1]).find(Boolean);
    if ( cooldown ) {
      made(item("spell", name, page, { game: "atg", cooldown: cooldown.toLowerCase(), pillar: pillar ?? "", block: block ?? "", description: described(body, "Cooldown|Prerequisites?") }));
      continue;
    }
    if ( g?.kind === "pillar" ) { pillar = g.pillar; block = ""; }
    const blockTitle = pillar && name.match(/^(.+) Block$/);
    if ( blockTitle ) block = blockTitle[1];
    if ( (group?.kind === "technique") && !g && chars && (chars <= 2400) && !/:/.test(name) && (top.some(t => /^Prerequisites?:/.test(t)) || (name.split(" ").length <= 4)) && !blockTitle ) {
      made(item("technique", name, page, { art: group.art, prerequisites: label(body, /^Prerequisites?:\s*/), readiness: label(body, /^.*?\bReadiness:\s*/), desperation: label(body, /^.*?\bDesperation:\s*/), description: html(body) }));
      continue;
    }
    // A maneuver: a Trick with a title of its own, priced in hits.
    if ( /^Cost:\s*[^.]*\bhits?\b/i.test(costs) ) {
      made(item("trick", name, page, { category: "maneuver", cost: costs.replace(/^Cost:\s*/, "").replace(/\s*hits?\b.*$/i, ""), requires: label(body, /^Prerequisites?:\s*/), description: described(body) }));
      continue;
    }
    if ( top.some(t => /^(Entanglement|Attunements?):/.test(t)) || /curse di/i.test(costs) || (costs && (game === "curseborne") && !top.some(t => /^Type:/.test(t)))
      || top.some(t => /^Keywords?:\s*\*?(dynamic|elevated|iconic)/i.test(t)) || top.some(t => /^(Wisdom|Dice Pool):/.test(t)) ) {
      const system = { ...(game === "core" ? {} : { game }), cost: label(body, /^Cost:\s*/), attunements: label(body, /^Attunements?:\s*/) };
      const wisdom = label(body, /^Wisdom:\s*/);
      if ( wisdom ) { system.pillar = wisdom.replace(/\s+Style:.*$/i, ""); system.pool = label(body, /^Dice Pool:\s*/); }
      if ( r ) system.rating = r.rating;
      const word = top.join(" ").match(/Keywords?:[^.]*?\b(dynamic|elevated|iconic)/i)?.[1].toLowerCase();
      if ( word ) system.cooldown = word;
      const cut = body.findIndex(x => x.text === ADVANCES);
      const text = (cut < 0) ? body : body.slice(0, cut);
      const ritual = group?.kind === "ritual";
      system.description = (ritual ? "<p><em>Ritual</em></p>" : (lead ? `<p><em>${esc(lead)}</em></p>` : "")) + described(text);
      if ( cut >= 0 ) {
        const adv = body.slice(cut + 1).flatMap(x => (/^[A-Z][^:.]{1,50}\(Entanglement \d+\):/.test(plain(x.text)) ? [{ ...x, blank: true, text: "" }, x] : [x]));
        system.advances = html(adv).replace(/<p>([^<:]{1,60}\(Entanglement \d+\)):/g, "<p><strong>$1:</strong>");
      }
      made(item("spell", name, page, system));
      continue;
    }
    // A power: it says what kind of action it is, or a stat block lists it among its powers.
    const typed = top.some(t => /^Type:\s/.test(t)) || (top.some(t => new RegExp(`^Prerequisites?:\\s*(${TIERS})\\b`).test(t)) && !listed.qualities.has(key(name)));
    const power = listed.powers.get(key(name));
    // Under a list's title, an entry with no mark of its own is short and plainly named.
    const plainName = !g && !/:/.test(name) && (name.split(" ").length <= 4) && !GENERIC.test(name);
    if ( typed || (power && chars && (chars <= 2400)) || ((group?.kind === "power") && !typedPowers && chars && (chars <= 1200) && plainName) ) {
      const injuries = label(body, /^Injuries:\s*/);
      made(item("power", name, page, {
        suite: power ?? group?.suite ?? { curseborne: "Dread Power", twb: "Antithesis", atg: "Antagonist Art" }[game] ?? "Antagonist Power",
        rating: r?.rating ?? 0, cost: [label(body, /^Type:\s*/), injuries && `Injuries: ${injuries}`].filter(Boolean).join("; "), description: described(body)
      }));
      continue;
    }
    // A ritual: under "… Rituals", an entry that opens on what it asks of the one who works it.
    if ( (group?.kind === "ritual") && !g && !r && chars && (chars <= 4000) && top.slice(0, 2).some(t => /^Prerequisites?:/.test(t)) ) {
      const whose = group.label.replace(/\s*rituals$/i, "");
      const kind = (game === "twb") ? `Kalm ritual${whose && !/^kalm$/i.test(whose) ? ` (${whose})` : ""}` : group.label.replace(/s$/i, "");
      made(item("spell", name, page, { ...(game === "core" ? {} : { game }), ...(game === "twb" ? { style: "simple" } : {}), rating: 1, prerequisites: label(body, /^Prerequisites?:\s*/), description: `<p><em>${esc(kind)}</em></p>` + described(body) }));
      continue;
    }
    // Rated in dots: an Heirloom under Gear, Relics or Artifacts, otherwise an Edge.
    if ( r && chars ) {
      const listedAs = onSheets.get(key(name));
      if ( (group?.kind === "sorcery") || (listedAs?.type === "spell") ) {
        made(item("spell", name, page, { ...(game === "core" ? {} : { game }), rating: r.rating, prerequisites: label(body, /^Prerequisites?:\s*/), description: described(body) }));
        continue;
      }
      const edgeKind = group?.edge ?? ((listedAs?.type === "edge") ? listedAs.system.kind : "edge");
      if ( edgeKind !== "edge" ) {
        made(item("edge", name, page, { kind: edgeKind, rating: Math.max(1, r.rating), prerequisites: label(body, /^Prerequisites?:\s*/), description: (/to|or|-|–/.test(r.text) ? `<p><strong>Rating:</strong> ${r.text}</p>` : "") + described(body) }));
        continue;
      }
      if ( (group?.kind === "heirloom") || top.some(t => /^(Armor|Enhancement):.*\bTags:/.test(t)) ) {
        const tags = filled(body).map(x => plain(x.text)).join(" ").match(/\bTags:\s*([A-Z][\w ,()×-]*?)(?=\s+[A-Z][a-z]+ [a-z]|$)/)?.[1] ?? "";
        made(item("equipment", name, page, {
          kind: "gear", rank: r.rating, enhancement: Math.min(3, Number(top.join(" ").match(/Enhancement:\s*\+?(\d)/)?.[1] ?? 0)), armor: Number(top.join(" ").match(/Armor:\s*(\d)/)?.[1] ?? 0),
          tags: [group?.label ? `Heirloom (${group.label})` : "", r.text, tags.replace(/\s*,\s*$/, "")].filter(Boolean).join(", "), description: described(body)
        }));
      }
      else {
        const lead2 = [(group?.kind === "edge") ? `<p><em>${esc(group.label)}</em></p>` : "", (r.note || /to|or|-|–/.test(r.text)) ? `<p><strong>Rating:</strong> ${[r.note, r.text].filter(Boolean).join("; ")}</p>` : ""].join("");
        made(item("edge", name, page, { kind: "edge", rating: Math.max(1, r.rating), prerequisites: label(body, /^Prerequisites?:\s*/), description: lead2 + described(body) }));
      }
      continue;
    }
    // Status and area effects: "(Combat)", "(Minor to Major)", or the line that says how it ends.
    const paren = name.match(/\s*\(([^()]*)\)\s*$/);
    if ( chars && paren && /^(minor|moderate|major)(\s+to\s+(minor|moderate|major))?$/i.test(paren[1].trim()) ) {
      made(item("areaEffect", name.slice(0, paren.index), page, { level: titleCase(paren[1]).replace(" To ", " to "), description: html(body) }));
      continue;
    }
    if ( chars && ((paren && /^(combat|social)(\s*,\s*(combat|social))*$/i.test(paren[1].trim())) || has(body, /^Resolution:/)) ) {
      const kinds = paren?.[1] ?? "";
      made(item("statusEffect", /combat|social/i.test(kinds) ? name.slice(0, paren.index) : name, page, { category: /social/i.test(kinds) && !/combat/i.test(kinds) ? "social" : (/combat/i.test(kinds) ? "combat" : "general"), description: html(body) }));
      continue;
    }
    // At the Gates: a technique closes on its Readiness and Desperation.
    if ( chars && has(body, /\b(Readiness|Desperation):/) ) {
      made(item("technique", name, page, { readiness: label(body, /^.*?\bReadiness:\s*/), desperation: label(body, /^.*?\bDesperation:\s*/), description: html(body) }));
      continue;
    }
    // Named on a character sheet: a Path, a spell, an Edge, whatever the sheet lists it as.
    const known = !g && chars && (chars <= 6000) && onSheets.get(key(name));
    if ( known ) {
      const system = { ...JSON.parse(JSON.stringify(known.system)), description: described(body) };
      if ( known.type === "path" ) system.skills = [];
      if ( known.type === "edge" ) system.prerequisites = label(body, /^Prerequisites?:\s*/);
      made(item(known.type, name, page, system));
      continue;
    }
    // A Quality: under "Qualities", or named among a stat block's Qualities.
    if ( !g && chars && (chars <= 2400) && (listed.qualities.has(key(name)) || ((group?.kind === "quality") && (chars <= 1500) && plainName && alike())) ) {
      made(item("quality", name, page, { description: html(body) }));
      continue;
    }
    if ( chars && (group?.kind === "tag") && (chars <= 1200) && plainName && alike() ) {
      made(item("tag", name, page, { kind: group.tag, description: html(body) }));
      continue;
    }
    // A list's own title, or a section of the book.
    if ( g ) {
      if ( !(g.keep && (group?.kind === "power")) ) { group = g; group.level = l.level ?? 0; }
      // "New Weapon Tag" over one "Warping: …" paragraph, or "Weapon Tags" over a list of them: each tag is named
      // at the head of its paragraph. A Trick a tag grants ("Salt Shock (3 hits): …") stays in the tag's text.
      if ( (g.kind === "tag") && chars ) {
        const starts = [];
        body.forEach((x, k) => {
          if ( x.blank || x.heading || x.table || /^\*/.test(x.text) ) return;
          const m = plain(x.text).match(/^([A-Z][\w’'-]*(?: [\w’'-]+){0,3}):\s+[A-Z0-9“"‘'(+−-]/);
          // A line the text wrapped onto ("…they roll with a" / "Complication: unless bought off…") opens no tag.
          const above = body.slice(0, k).findLast(y => !y.blank);
          const wrapped = above && !above.heading && !/[.!?)”"*:]$/.test(above.text.trim());
          if ( m && !wrapped && !FIELD.test(`${m[1]}:`) && !/\b(hits?|Tricks?)$/i.test(m[1]) ) starts.push(k);
        });
        if ( starts.length ) {
          starts.forEach((at, n) => {
            const part = body.slice(at, starts[n + 1] ?? body.length);
            const [, tag, rest] = plain(part[0].text).match(/^([^:]+):\s*(.*)$/);
            // A bullet the book sets as a letter of a symbol font ("Y All-terrain") is no part of the name.
            made(item("tag", tag.replace(/^[=€yY.•❚♥]\s+(?=[A-Z])/, ""), part[0].page ?? page, { kind: g.tag, description: html([{ ...part[0], text: part[0].text.replace(/^\**[^:]+:\**\s*/, "") || rest }, ...part.slice(1)]) }));
          });
          continue;
        }
      }
    }
    // Anything else ends the list, unless the list's entries carry a mark of their own and this title is set
    // smaller than the list's (a part of its introduction) or, where sizes are not known, has nothing under it.
    else if ( !(MARKED.has(group?.kind) && ((group.level && l.level) ? (l.level > group.level) : !chars)) ) group = null;
    // The title above a run of spells is their Practice; any short title may be the next one.
    if ( chars <= 400 ) lead = name;
    if ( chars ) left.push({ at: i, end, name, page, body, generic: GENERIC.test(name), group: Boolean(g) });
  }

  /* ---- The text around the antagonists, and the people a chapter names without numbers ---- */

  const section = s => [{ text: `**${s.name}**`, heading: false, blank: false }, { text: "", blank: true }, ...s.body, { text: "", blank: true }];
  const used = new Set();
  const byChapter = new Map();
  for ( const a of actors ) { if ( !byChapter.has(a.span) ) byChapter.set(a.span, []); byChapter.get(a.span).push(a); }
  for ( const [span, mine] of byChapter ) {
    const here = left.filter(s => (s.at >= span.from) && (s.at < span.to));
    const bases = [...new Set(mine.map(a => a.base))];
    // A chapter named after its one creature is about that creature from end to end.
    const about = (bases.length === 1) && Boolean(span.name) && (key(span.name).startsWith(key(bases[0]).replace(/s$/, "")) || key(bases[0]).startsWith(key(span.name).replace(/s$/, "")));
    // A person with a write-up and "Escalations" but no numbers of their own uses the chapter's creature.
    const people = [];
    here.forEach((s, n) => {
      if ( s.generic || s.group || (s.name.length > 40) ) return;
      const after = here.slice(n + 1).find(x => !/^story seeds?$/i.test(x.name));
      if ( after && /^escalations?$/i.test(after.name) ) people.push({ s, parts: [s, after] });
    });
    for ( const seeds of here.filter(s => /^story seeds?$/i.test(s.name)) ) {
      const near = people.reduce((best, p) => (!best || (Math.abs(p.s.at - seeds.at) < Math.abs(best.s.at - seeds.at)) ? p : best), null);
      if ( near ) near.parts.splice(1, 0, seeds);
    }
    for ( const p of people ) {
      const before = mine.filter(a => a.title < p.s.at);
      const tier = p.s.name.match(new RegExp(`\\((${TIERS})\\)$`, "i"))?.[1];
      const model = (tier && before.findLast(a => (a.entry.system.role ?? "").toLowerCase() === tier.toLowerCase())) || before.find(a => a.base === before.at(-1)?.base) || mine[0];
      if ( !model ) continue;
      const name = p.s.name.replace(new RegExp(`\\s*\\((${TIERS})\\)$`, "i"), "");
      const system = JSON.parse(JSON.stringify(model.entry.system));
      system.notes = `<p><em>${esc(`No stat block of its own in the book: uses the traits of ${model.entry.name}.`)}</em></p>` + html(p.parts.flatMap((x, n) => (n ? section(x) : x.body.concat({ text: "", blank: true }))));
      const made = { kind: "antagonist", name, page: p.s.page ?? "", system, items: JSON.parse(JSON.stringify(model.entry.items)) };
      Object.defineProperty(made, "_span", { value: span, enumerable: false });
      Object.defineProperty(made, "_model", { value: model.entry, enumerable: false });
      entries.push(made);
      warnings.push(`${name} (p.${p.s.page ?? "?"}) has no stat block of its own; it was given the traits of ${model.entry.name}.`);
      for ( const x of p.parts ) used.add(x);
    }
    // Notes: what stands between the name and the numbers, what follows the numbers, and (for a chapter about
    // one creature) the rest of the chapter.
    for ( const a of mine ) {
      const intro = lines.slice(a.title + 1, a.start).filter(x => !x.heading);
      const tail = [];
      for ( let k = a.end + 1; (k < lines.length) && !lines[k].heading; k++ ) if ( !consumed[k] ) tail.push(lines[k]);
      const rest = about ? here.filter(s => !used.has(s) && !s.group) : [];
      a.entry.system.notes = html([...intro, { text: "", blank: true }, ...tail, { text: "", blank: true }, ...rest.flatMap(section)]);
      Object.defineProperty(a.entry, "_span", { value: span, enumerable: false });
    }
    if ( about ) for ( const s of here ) if ( !s.group ) used.add(s);
    for ( const a of mine ) for ( let k = a.end + 1; (k < lines.length) && !lines[k].heading; k++ ) consumed[k] = true;
  }
  entries.unshift(...sheets, ...actors.map(a => a.entry));

  // A creature's Qualities and powers take the text printed nearest to it: a chapter often words them for its own.
  const texts = entries.filter(e => (e.kind === "item") && ((e.type === "quality") || (e.type === "power")) && (e._line !== undefined));
  for ( const a of actors ) {
    for ( const it of a.entry.items ) {
      if ( it.system?.description || ((it.type !== "quality") && (it.type !== "power")) ) continue;
      let same = texts.filter(e => (e.type === it.type) && (key(e.name) === key(it.name)));
      if ( !same.length ) same = texts.filter(e => key(e.name) === key(it.name));
      const near = same.reduce((best, e) => (!best || (Math.abs(e._line - a.title) < Math.abs(best._line - a.title)) ? e : best), null);
      if ( near ) it.system = { ...(near.type === it.type ? near.system : { description: near.system.description }), ...Object.fromEntries(Object.entries(it.system ?? {}).filter(([, v]) => v)) };
    }
  }
  for ( const e of entries ) if ( e._model ) e.items = JSON.parse(JSON.stringify(e._model.items));

  /* ---- Tricks, equipment tables, and whatever is left ---- */

  entries.push(...readEquipmentTables(lines, { game }));
  entries.push(...bookTricks(lines, entries));
  let kept = 0;
  if ( sections ) {
    for ( const s of left ) {
      if ( used.has(s) || consumed[s.at] || s.group || /^(credits|(table of )?contents)$/i.test(s.name) || (size(s.body) < 40) ) continue;
      const chapter = chapterOf(s.at).name;
      // Text that belongs to no entry: a page of the book's journal, under its chapter.
      entries.push({ kind: "page", name: s.name, page: s.page ?? "", system: { description: html(s.body) }, folder: chapter ? [chapter] : [] });
      kept++;
    }
  }
  else kept = left.filter(s => !used.has(s) && !consumed[s.at] && !s.group).length;

  // The same thing printed twice (a Quality repeated for every creature that has it) is kept once; two sections
  // of one name say where each is from.
  const seen = new Map();
  const out = [];
  let repeats = 0;
  for ( const e of entries ) {
    const k = `${e.kind}|${e.type ?? ""}|${e.name.toLowerCase()}`;
    if ( !seen.has(k) ) { seen.set(k, e); out.push(e); continue; }
    if ( (e.kind === "item") && (e.type !== "path") ) { repeats++; continue; }
    const tail = ((e.kind === "page") && e.folder[0]) ? e.folder[0] : `p.${e.page || "?"}`;
    let name = `${e.name} (${tail})`;
    if ( seen.has(`${e.kind}|${e.type ?? ""}|${name.toLowerCase()}`) ) name = `${e.name} (${tail}, p.${e.page || "?"})`;
    if ( seen.has(`${e.kind}|${e.type ?? ""}|${name.toLowerCase()}`) ) { repeats++; continue; }
    e.name = name;
    seen.set(`${e.kind}|${e.type ?? ""}|${name.toLowerCase()}`, e);
    out.push(e);
  }

  // Antagonists are filed by chapter when the chapter holds several.
  const count = new Map();
  for ( const e of out ) if ( (e.kind === "antagonist") && e._span?.name ) count.set(e._span, (count.get(e._span) ?? 0) + 1);
  for ( const e of out ) if ( e.kind === "antagonist" ) e.folder = (e._span?.name && (count.get(e._span) > 1)) ? [e._span.name] : [];

  if ( repeats ) warnings.push(`${repeats} entries the book prints more than once were kept once each (the first printing).`);
  if ( kept && sections ) warnings.push(`${kept} other titled sections go into one journal named after the book, a page each, in the book's order.`);
  if ( kept && !sections ) warnings.push(`${kept} other titled sections were left out. Tick "Keep the rest of the book as a journal" to bring them in as pages.`);
  if ( sheets.length ) warnings.push(`${sheets.length} character sheet${sheets.length > 1 ? "s were" : " was"} read as player characters: ${sheets.map(c => c.name).join(", ")}.`);
  if ( toc.chapters.length ) warnings.push(`Chapters were taken from the contents page: ${toc.chapters.map(c => c.name).join(", ")}.`);
  return { entries: out, warnings };
}
