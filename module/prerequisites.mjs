/**
 * Reads the prerequisites a book prints for an Edge, spell or technique, and tells whether a character meets them.
 *
 * The books write them in a few shapes, and all of them are read here:
 *   "Medicine 3" · "Culture or Enigmas 2" · "Artistry • or Empathy •"            a Skill or Attribute at a rating
 *   "Outcast Lineage" · "Diviner Path" · "Scout or Technician Paths"            one of the character's Paths
 *   "Dialectic: Plutonic; Culture or Esoterica ••••"                            a Path, and a trait
 *   "Ancestry: Darv, Community: Bura, Dogma: Fortuna, or Settlement: Fortress"  any one of several Paths
 *   "Calling: Holy, Persuasion ••, Composure •••, or Calling: Kaosist, …"       one whole set, or another
 *   "Animae, Dracon, Ash-Daun" · "Riddle"                                       Paths or other Edges, by name
 *
 * Nothing here touches Foundry. What cannot be read is reported as "unsure", never as met or unmet, so that an
 * odd line in a book hides nothing by mistake.
 */

const clean = value => String(value ?? "").replace(/\s+/g, " ").trim();
/** Names compared loosely: no case, no "The", no punctuation, no plural s. */
export const normName = value => clean(value).toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim().replace(/^the /, "").replace(/s$/, "");
/** The same name, or one cut short by the page ("The Temple of the Benevolent" for "…Benevolent Earth"). */
export const sameName = (a, b) => {
  const x = normName(a), y = normName(b);
  if ( !x || !y ) return false;
  return (x === y) || ((Math.min(x.length, y.length) >= 6) && (x.startsWith(y) || y.startsWith(x)));
};

const PATH_WORDS = "paths?|lineages?|famil(?:y|ies)|roles?|species|professions?|heritages?|upbringings?|ancestr(?:y|ies)|callings?|dialectics?|bloodlines?|origins?";
const LABELLED = /^([A-Za-z][A-Za-z' -]{1,30}):\s*(.+)$/;
const RATED = /^(.+?)\s*(•+|\d+)\+?$/;
const SUFFIXED = new RegExp(`^(.+?)\\s+(${PATH_WORDS})$`, "i");
const rating = mark => (/^\d+$/.test(mark) ? Number(mark) : mark.length);

/**
 * @typedef {object} Known
 * @property {(name: string) => boolean} trait  Whether the name is a Skill, Attribute or other number on the sheet.
 * @property {(name: string) => boolean} path   Whether the name is a Path of the game.
 * @property {(name: string) => boolean} item   Whether the name is an Edge or power of the game.
 */
const NOTHING = { trait: () => false, path: () => false, item: () => false };

/** One name in a requirement: a Path, a trait at a rating, another item, or words that could not be placed. */
function classify(text, known) {
  const body = clean(text).replace(/^(?:and|plus)\s+/i, "").replace(/[.;]+$/, "");
  if ( !body ) return null;
  let m = body.match(LABELLED);
  if ( m && !known.trait(m[1]) ) return { kind: "path", label: m[1].trim(), name: m[2].trim(), text: body };
  m = body.match(RATED);
  if ( m ) {
    const name = m[1].trim(), n = rating(m[2]);
    return known.trait(name) ? { kind: "trait", name, rating: n, text: body } : { kind: "item", name, rating: n, text: body };
  }
  m = body.match(SUFFIXED);
  if ( m ) return { kind: "path", label: m[2], name: m[1].trim(), text: body };
  m = body.match(/^(.+?)\s+(?:techniques?|edges?|spells?|thes[ie]s|synthes[ie]s|sorcer(?:y|ies))$/i);
  if ( m ) return { kind: "item", name: m[1].trim(), rating: 0, text: body };
  if ( known.trait(body) ) return { kind: "trait", name: body, rating: 0, text: body };
  if ( known.path(body) ) return { kind: "path", label: "", name: body, text: body };
  if ( known.item(body) ) return { kind: "item", name: body, rating: 0, text: body };
  return { kind: "bare", name: body, text: body };
}

/** One group between semicolons: the ways it can be met, each a set of Paths (any one) and needs (all of them). */
function readGroup(text, known) {
  const terms = [];
  for ( const raw of text.split(",") ) {
    let body = clean(raw);
    if ( !body ) continue;
    const lead = /^or\s+/i.test(body);
    body = body.replace(/^or\s+/i, "");
    const subs = body.split(/\s+or\s+/i).map(s => classify(s, known)).filter(Boolean);
    if ( !subs.length ) continue;
    // "Culture or Esoterica ••••": the rating is said once, at the end.
    const rated = subs.findLast(s => (s.kind === "trait") && s.rating);
    if ( rated ) for ( const s of subs ) if ( (s.kind === "trait") && !s.rating ) s.rating = rated.rating;
    // "Scout or Technician Paths": so is the word that makes them Paths.
    const pathLike = subs.findLast(s => s.kind === "path");
    if ( pathLike ) for ( const s of subs ) if ( s.kind === "bare" ) Object.assign(s, { kind: "path", label: pathLike.label });
    terms.push({ lead, subs, text: body });
  }
  // "Auctoritas, Keerok, or Nevkarin species": names in a list of Paths are Paths.
  const label = terms.flatMap(t => t.subs).find(s => s.kind === "path")?.label;
  if ( label !== undefined ) for ( const t of terms ) for ( const s of t.subs ) if ( s.kind === "bare" ) Object.assign(s, { kind: "path", label });
  const alts = [];
  let cur = { paths: [], needs: [] };
  for ( const term of terms ) {
    if ( term.subs.every(s => s.kind === "path") ) {
      if ( term.lead && cur.needs.length ) { alts.push(cur); cur = { paths: [], needs: [] }; }
      cur.paths.push(...term.subs);
    }
    else cur.needs.push({ any: term.subs, text: term.text });
  }
  if ( cur.paths.length || cur.needs.length ) alts.push(cur);
  return alts;
}

/**
 * The whole line: the ways to qualify (any one), each a list of groups (all of them), each group the ways to meet
 * it (any one).
 */
export function parsePrerequisites(text, known = NOTHING) {
  const whole = clean(text).replace(/^prerequisites?:\s*/i, "");
  if ( !whole || /^(none|n\/a|—|-)$/i.test(whole) ) return [];
  const ways = [];
  let cur = [];
  for ( const raw of whole.split(";") ) {
    let body = clean(raw);
    if ( !body ) continue;
    if ( /^or\b/i.test(body) && cur.length ) { ways.push(cur); cur = []; }
    // A line cut short by the page can end on a bare "or".
    body = body.replace(/^or\b\s*/i, "").replace(/[\s,]+(?:or|and)?$/i, "");
    if ( !body ) continue;
    const alts = readGroup(body, known);
    if ( alts.length ) cur.push(alts);
  }
  if ( cur.length ) ways.push(cur);
  return ways;
}

const RANK = { met: 2, unsure: 1, unmet: 0 };
const worst = states => states.reduce((a, b) => (RANK[b] < RANK[a] ? b : a), "met");
const best = list => list.reduce((a, b) => (RANK[b.state] > RANK[a.state] ? b : a));

/**
 * @typedef {object} Sheet  What the character has so far.
 * @property {string[]} paths                       The names of its Paths.
 * @property {Record<string, number>} traits        Ratings by normalised name: Skills, Attributes, Echelon and so on.
 * @property {{name: string, rating: number}[]} items  Its Edges, spells and techniques.
 */

function judge(req, sheet) {
  if ( req.kind === "path" ) return sheet.paths.some(p => sameName(p, req.name)) ? "met" : "unmet";
  if ( req.kind === "trait" ) return (sheet.traits[normName(req.name)] ?? 0) >= Math.max(1, req.rating) ? "met" : "unmet";
  if ( req.kind === "item" ) return sheet.items.some(i => sameName(i.name, req.name) && (i.rating >= req.rating)) ? "met" : "unmet";
  return "unsure";
}

/**
 * Whether a character meets a prerequisites line.
 * @param {string} text
 * @param {Sheet} sheet
 * @param {Known} [known]
 * @returns {{state: "none"|"met"|"unsure"|"unmet", parts: {text: string, state: string, kind: string, names: string[]}[], ways: number}}
 *   `parts` are the requirements of the way that comes closest, each with its own state.
 */
export function checkPrerequisites(text, sheet, known = NOTHING) {
  const ways = parsePrerequisites(text, known);
  if ( !ways.length ) return { state: "none", parts: [], ways: 0 };
  const judged = ways.map(groups => {
    const parts = [];
    for ( const alts of groups ) {
      const tried = alts.map(alt => {
        const mine = [];
        if ( alt.paths.length ) {
          const state = alt.paths.some(p => judge(p, sheet) === "met") ? "met" : "unmet";
          mine.push({ kind: "path", state, names: alt.paths.map(p => p.name), text: alt.paths.map(p => p.text).join(" / ") });
        }
        for ( const need of alt.needs ) {
          const states = need.any.map(r => judge(r, sheet));
          const state = states.includes("met") ? "met" : states.includes("unsure") ? "unsure" : "unmet";
          mine.push({ kind: need.any[0].kind === "bare" ? "other" : need.any[0].kind, state, names: need.any.map(r => r.name), text: need.text });
        }
        return { state: worst(mine.map(p => p.state)), parts: mine };
      });
      parts.push(...best(tried).parts);
    }
    return { state: worst(parts.map(p => p.state)), parts };
  });
  const chosen = best(judged);
  return { state: chosen.state, parts: chosen.parts, ways: ways.length };
}

/** Every Path and item a prerequisites line names, for linking them on the item itself. */
export function prerequisiteNames(text, known = NOTHING) {
  const names = [];
  for ( const groups of parsePrerequisites(text, known) ) for ( const alts of groups ) for ( const alt of alts ) {
    for ( const p of alt.paths ) names.push({ name: p.name, rating: 0, kind: "path" });
    for ( const need of alt.needs ) for ( const r of need.any ) if ( r.kind !== "trait" ) names.push({ name: r.name, rating: r.rating ?? 0, kind: r.kind === "item" ? "item" : "other" });
  }
  const seen = new Set();
  return names.filter(n => { const key = normName(n.name); if ( !key || seen.has(key) ) return false; seen.add(key); return true; });
}
