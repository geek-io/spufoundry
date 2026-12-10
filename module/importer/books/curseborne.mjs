/**
 * Curseborne: read the core rulebook chapter by chapter, the way books/atg.mjs reads At the Gates.
 * Lineages and Families, status and area effects, tags, Heirlooms, Role Paths, Edges, spells and rituals, and the
 * adversaries with their qualities and Dread Powers. Page numbers are those printed in the book.
 */

import { titleCase } from "../parse.mjs";
import { SKILLS, skillKey, plain, headingName, readLines, nextFilled, html, readStatBlocks, label, titleLike, sidebar, walk, rescueHeadings, sidebarLike, readEffects, readNamed, described, joinAcrossSections, readEquipmentTables, capsName, bookTricks } from "./common.mjs";

export const BOOK = "Curseborne";
const GAME = "curseborne";

const SECTIONS = [
  { from: 41, to: 155, kind: "lineage" },
  { from: 187, to: 192, kind: "status" },
  { from: 195, to: 199, kind: "area" },
  { from: 212, to: 216, kind: "tags" },
  { from: 217, to: 221, kind: "heirloom" },
  { from: 228, to: 231, kind: "role" },
  { from: 233, to: 238, kind: "edge" },
  { from: 249, to: 293, kind: "spell" },
  { from: 339, to: 342, kind: "quality" },
  { from: 343, to: 377, kind: "adversary" }
];

/** Lineages, the pages they run over, and their Families in the order the book gives them. */
const LINEAGES = [
  { name: "The Dead", from: 41, to: 61, families: ["Furies", "Mavens", "Poltergeists", "Shades", "Wardens", "Zeds"] },
  { name: "The Hungry", from: 62, to: 87, families: ["Unfamiliar Ascetics", "Black Hearts", "Gaki", "Heirs", "House Báthory", "Iscariots", "Vorare"] },
  { name: "The Outcasts", from: 88, to: 109, families: ["Battleground Angels", "Chimerae", "Keepers of the Broken Vine", "League of the Hidden Crossroads", "Munificents", "Nephilim"] },
  { name: "The Primal", from: 111, to: 133, families: ["The Eight Hands", "Get of Lyka", "Hydes", "Raptors", "Spawn of Vodník", "Sphinx"] },
  { name: "The Sorcerers", from: 135, to: 155, families: ["Archivists", "The Faceless", "The Network", "The Premiere", "Reeves", "The Unburdened"] }
];

/** Does this text look like Curseborne? */
export function looksLike(text) {
  let score = 0;
  if ( /Cost:\s*(Bleed|Hold) \d+ curse di/i.test(text) ) score++;
  if ( /Attunements?:/.test(text) && /Entanglement \d/.test(text) ) score++;
  if ( /Template:\s*(Shiver|Fright|Terror|Nightmare|Shattered Space)/i.test(text) ) score++;
  if ( /Dread Powers:/.test(text) ) score++;
  if ( /Secret Spell:/.test(text) || /Accursed/.test(text) && /Damnation/.test(text) ) score++;
  return score >= 2;
}

/**
 * The book's small capitals print a lower-case l as a capital: "ImpossibLe ATV", "FieLd Medic". Put the l back,
 * and read a rating written in the book's dot glyph, "(LL)" or "(L to LLL)".
 */
function cbName(raw) {
  let text = plain(raw.replace(/^#+\s*/, ""));
  let rating = 0;
  let ratingText = "";
  const dots = text.match(/\s*\(\s*([L•]+(?:\s*to\s*[L•]+)?)\s*\)\s*$/);
  if ( dots ) {
    ratingText = dots[1].replace(/L/g, "•");
    rating = Math.min(5, Math.min(...ratingText.split(/\s*to\s*/).map(d => d.length)));
    text = text.slice(0, dots.index);
  }
  text = text.split(" ").map(w => (/[a-z]/.test(w) ? w.replace(/(?!^)L/g, "l") : w)).join(" ");
  return { name: headingName(text), rating, ratingText };
}

/* -------------------------------------------- */
/*  Parser                                      */
/* -------------------------------------------- */

export function parseCurseborne(text) {
  const lines = readLines(text);
  const warnings = [];
  const entries = [];
  if ( !lines.some(l => l.page !== null) ) {
    warnings.push("Curseborne: the text has no page numbers. Read the PDF so each chapter can be recognised, or choose the generic layout.");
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
  lineage: lines => readLineages(lines),
  status: lines => readEffects(lines, "statusEffect"),
  area: lines => readEffects(lines, "areaEffect"),
  // The tags run up to the equipment list, whose tables follow on the same pages.
  tags: lines => {
    const list = lines.findIndex(l => l.heading && /^equipment list$/i.test(headingName(l.text)));
    return [...readTags(list < 0 ? lines : lines.slice(0, list)), ...readEquipmentTables(list < 0 ? [] : lines.slice(list), { game: GAME })];
  },
  heirloom: lines => readHeirlooms(lines),
  role: lines => readRoles(lines),
  edge: lines => readEdges(lines),
  spell: lines => readSpells(lines),
  quality: lines => readNamed(from(lines, /^qualities$/i), "quality", { stopAt: /^dread powers$/i }),
  adversary: (lines, warnings) => readAdversaries(lines, warnings)
};

/** The lines from the last heading that matches `re` on. */
function from(lines, re) {
  const at = lines.findLastIndex(l => l.heading && re.test(headingName(l.text)));
  return (at < 0) ? lines : lines.slice(at + 1);
}

/**
 * Dread Powers run onto the first page of the adversaries. A Dread Power printed in a box among the adversaries
 * (a heading followed by its Prerequisite and Type lines) is taken out and read with the others.
 */
function readAdversaries(lines, warnings) {
  const at = lines.findIndex(l => l.heading && /^adversaries$/i.test(headingName(l.text)));
  const powers = (at < 0) ? lines : lines.slice(0, at);
  const rest = (at < 0) ? [] : lines.slice(at);
  const keep = [];
  for ( let i = 0; i < rest.length; i++ ) {
    const l = rest[i];
    const j = l.heading ? nextFilled(rest, i) : -1;
    if ( (j > 0) && /^(Prerequisites?|Type):/.test(plain(rest[j].text)) ) {
      let end = i + 1;
      while ( (end < rest.length) && !rest[end].heading && (rest[end].page === l.page) ) end++;
      powers.push(...rest.slice(i, end));
      i = end - 1;
      continue;
    }
    keep.push(l);
  }
  return [
    ...readNamed(powers, "power", { suite: "Dread Power", groups: /^(actions|reactions|dread powers)$/i }),
    ...readStatBlocks(keep, warnings, { game: GAME, skip: /^(adversaries|minions|mundane people|cursed mortals|accursed|strange creatures|shattered spaces)$/i })
  ];
}

/* -------------------------------------------- */
/*  Generic: one entry per heading              */
/* -------------------------------------------- */

/** Several heading lines in a row, or a long one, are a box of fiction or advice, not an entry. */
/** Weapon and armor tags: a heading in capitals under "Weapon Tags" or "Armor Tags". */
function readTags(lines) {
  let kind = "weapon";
  // On some pages the tags' names are set no larger than the text.
  lines = lines.map(l => ((!l.heading && !l.blank && capsName(l.text) && (plain(l.text).length <= 30)) ? { ...l, heading: true } : l));
  const out = walk(lines, {
    start: l => {
      const raw = plain(l.text);
      if ( !/^[A-Z][A-Z ’'()-]+$/.test(raw) || (raw.replace(/[^A-Z]/g, "").length < 3) ) return null;
      return { name: headingName(raw), kind };
    },
    group: l => {
      const name = headingName(l.text).toLowerCase();
      if ( /^weapon/.test(name) ) kind = "weapon";
      else if ( /^armou?r/.test(name) ) kind = "armor";
      else if ( /^tools/.test(name) ) kind = "gear";
    },
    finish: e => (e.lines.some(l => !l.blank) ? { kind: "item", type: "tag", name: e.name, page: e.page, system: { kind: e.kind, description: html(e.lines) } } : null)
  });
  const count = {};
  for ( const t of out ) count[t.name] = (count[t.name] ?? 0) + 1;
  for ( const t of out ) if ( count[t.name] > 1 ) t.name = `${t.name} (${t.system.kind === "armor" ? "Armor" : "Weapon"})`;
  return out;
}

/** Heirlooms: Gear, Relics and Artifacts, each with its rating in dots. */
function readHeirlooms(lines) {
  let group = "";
  return walk(lines, {
    start: l => { const n = cbName(l.text); return n.rating ? { ...n, group } : null; },
    group: l => { const n = headingName(l.text); if ( /^(gear|relics|artifacts)$/i.test(n) ) group = n; },
    finish: e => ({
      kind: "item", type: "equipment", name: e.name, page: e.page,
      system: { kind: "gear", rank: e.rating, tags: [e.group ? `Heirloom (${e.group})` : "Heirloom", e.ratingText].filter(Boolean).join(", "), description: html(e.lines) }
    })
  });
}

/** Role Paths: a heading, its write-up, Concepts, Path Skills and Path Attributes. */
function readRoles(lines) {
  return walk(lines, {
    start: l => {
      const name = headingName(l.text);
      return /^(step|creating|examples?)\b/i.test(name) ? null : { name };
    },
    finish: e => {
      const skills = label(e.lines, /^Path Skills:\s*/);
      if ( !skills ) return null;
      return {
        kind: "item", type: "path", name: e.name, page: e.page,
        system: { game: GAME, category: "Role", skills: SKILLS.filter(s => new RegExp(`\\b${s}\\b`, "i").test(skills)).map(skillKey),
          arenas: label(e.lines, /^Path Attributes:\s*/), description: html(e.lines) }
      };
    }
  });
}

/** Edges, rated in dots, under Action, Influence, Investigation and Supernatural. */
function readEdges(lines) {
  let group = "";
  return walk(lines, {
    start: l => { const n = cbName(l.text); return n.rating ? { ...n, group } : null; },
    group: l => { const n = headingName(l.text); if ( / edges$/i.test(n) ) group = n; },
    finish: e => {
      const head = [e.group ? `<p><em>${e.group}</em></p>` : "", e.ratingText.includes("to") ? `<p><strong>Rating:</strong> ${e.ratingText}</p>` : ""].join("");
      return { kind: "item", type: "edge", name: e.name, page: e.page,
        system: { kind: "edge", rating: Math.max(1, e.rating), prerequisites: label(e.lines, /^Prerequisites?:\s*/), description: head + described(e.lines) } };
    }
  });
}

/** Spells (a heading with a Cost line below it) under their Practice, and rituals. */
function readSpells(lines) {
  let practice = "";
  let ritual = false;
  // ADVANCES is set as a heading; keep it inside its spell as a marker.
  lines = lines.map(l => ((l.heading && /^advances$/i.test(plain(l.text))) ? { ...l, heading: false, text: ADVANCES } : l));
  return walk(lines, {
    start: (l, i) => {
      const j = nextFilled(lines, i);
      const k = (j > 0) ? nextFilled(lines, j) : -1;
      const below = [j, k].filter(x => x > 0).map(x => plain(lines[x].text));
      if ( below.some(t => /^(Cost|Entanglement):/.test(t)) ) return { name: cbName(l.text).name, practice, ritual };
      return null;
    },
    group: l => {
      const n = headingName(l.text);
      if ( /^(rituals|example rituals)$/i.test(n) ) { ritual = true; practice = ""; return; }
      if ( (n.length <= 40) && !/practices$/i.test(n) && !/^(how|casting|clashes|attunements|cursebinding|curse dice|movement|magical influence)/i.test(n) ) practice = n;
    },
    finish: e => {
      const system = { game: GAME, cost: label(e.lines, /^Cost:\s*/), attunements: label(e.lines, /^Attunements?:\s*/) };
      const cut = e.lines.findIndex(l => l.text === ADVANCES);
      const body = (cut < 0) ? e.lines : e.lines.slice(0, cut);
      const lead = e.ritual ? "<p><em>Ritual</em></p>" : (e.practice ? `<p><em>${e.practice}</em></p>` : "");
      system.description = lead + described(body);
      if ( cut >= 0 ) {
        // Each advance starts its own paragraph: "Sonic Assault (Entanglement 2): …".
        const adv = e.lines.slice(cut + 1).flatMap(l => (/^[A-Z][^:.]{1,50}\(Entanglement \d+\):/.test(plain(l.text)) ? ["", l] : [l]));
        system.advances = html(adv).replace(/<p>([^<:]{1,60}\(Entanglement \d+\)):/g, "<p><strong>$1:</strong>");
      }
      return { kind: "item", type: "spell", name: e.name, page: e.page, system };
    }
  });
}
const ADVANCES = "\u0000advances";

/* -------------------------------------------- */
/*  Lineages and Families                       */
/* -------------------------------------------- */

/** Path Skills, Major and Minor Path Attributes, Secret Spell. */
function pathFields(block, system) {
  const skills = label(block, /^Path Skills:\s*/);
  system.skills = SKILLS.filter(s => new RegExp(`\\b${s}\\b`, "i").test(skills)).map(skillKey);
  const major = label(block, /^Major Path Attributes:\s*/);
  const minor = label(block, /^Minor Path Attributes:\s*/);
  system.arenas = [major && `Major: ${complete(major, 10)}`, minor && `Minor: ${complete(minor, 4)}`].filter(Boolean).join("; ");
  const secret = label(block, /^Secret Spells?:\s*/);
  if ( secret ) system.secretSpell = secret;
  return system;
}

/**
 * A few Paths are printed with one number missing ("Mental 2, Physical 1, Social"). Major Path Attributes always
 * add up to 10 and Minor to 4, so the missing number is what is left.
 */
function complete(value, total) {
  const parts = value.split(/,\s*/);
  const bare = parts.filter(p => !/\d/.test(p));
  if ( bare.length !== 1 ) return value;
  const sum = parts.reduce((n, p) => n + Number(p.match(/\d+/)?.[0] ?? 0), 0);
  return (sum < total) ? parts.map(p => (/\d/.test(p) ? p : `${p.trim()} ${total - sum}`)).join(", ") : value;
}

function readLineages(lines) {
  const out = [];
  for ( const lineage of LINEAGES ) {
    const mine = lines.filter(l => (l.page >= lineage.from) && (l.page <= lineage.to));
    if ( !mine.length ) continue;

    // The Lineage Path, with its Damnation and Torments, up to the list of its Practices.
    const at = mine.findIndex(l => l.heading && /^lineage path$/i.test(headingName(l.text)));
    if ( at >= 0 ) {
      let end = mine.findIndex((l, k) => (k > at) && l.heading && /practices$/i.test(headingName(l.text)));
      if ( end < 0 ) end = mine.length;
      const block = mine.slice(at + 1, end).filter(l => !(l.heading && sidebarLike(l)));
      const shown = block.map(l => (l.heading ? { ...l, heading: false, text: `**${headingName(l.text)}**` } : l));
      out.push({ kind: "item", type: "path", name: lineage.name, page: mine[at].page,
        system: pathFields(block, { game: GAME, category: "Lineage", major: true, description: html(shown) }) });
    }

    // Each Family ends with its Path block; its write-up is on the pages before.
    const pathAt = mine.map((l, k) => ((l.heading && /^path$/i.test(headingName(l.text))) ? k : -1)).filter(k => k >= 0);
    let from = null;
    pathAt.forEach((k, n) => {
      const page = mine[k].page;
      const startPage = (from === null) ? page - 1 : Math.max(from, page - 1);
      // The Path block runs to the end of its page.
      const endIndex = mine.findIndex((l, x) => (x > k) && (l.page > page));
      const body = mine.filter((l, x) => (l.page >= startPage) && ((endIndex < 0) || (x < endIndex)) && !(l.heading && sidebarLike(l)));
      const block = mine.slice(k + 1, endIndex < 0 ? mine.length : endIndex);
      const shown = body.map(l => (l.heading ? { ...l, heading: false, text: `**${headingName(l.text)}**` } : l));
      const name = lineage.families[n] ?? `${lineage.name} Family ${n + 1}`;
      out.push({ kind: "item", type: "path", name, page: startPage,
        system: pathFields(block, { game: GAME, category: `Family (${lineage.name.replace(/^The /, "")})`, major: false, description: html(shown) }) });
      from = page + 1;
    });
  }
  return out;
}

