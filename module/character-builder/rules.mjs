/**
 * The Character Builder's rules: each game's character creation steps, the draft a player fills in, what is still
 * missing from it, the chat card it is saved on, and the character it becomes.
 *
 * Nothing here touches Foundry, so it can be checked on its own. Page numbers are those of each game's book; the
 * three games read from draft manuscripts (Steam Wars, Jadestorm, Monster Kingdoms) can change before they print.
 */

import { SPU } from "../config.mjs";
import { checkPrerequisites, sameName, normName } from "../prerequisites.mjs";

export const ATTRIBUTE_KEYS = Object.keys(SPU.attributes);
export const SKILL_KEYS = SPU.skills;
export const ARENAS = SPU.arenas;
const MAX_DOTS = 5;

/** What a Major and a Minor Path give (Core Manual p.24). */
const RANKS = { major: { skills: 6, attributes: 10, contacts: 3 }, minor: { skills: 3, attributes: 4, contacts: 1 } };

const int = value => Math.trunc(Number(value) || 0);
const str = value => String(value ?? "").trim();
const esc = value => str(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const sum = values => values.reduce((n, v) => n + int(v), 0);

/* -------------------------------------------- */
/*  The games                                   */
/* -------------------------------------------- */

const slot = (key, picks, options = {}) => ({ key, picks: picks.map(p => (typeof p === "string" ? { key: p, match: p } : p)), ...options });
const one = (key, match = key, options = {}) => slot(key, [{ key: "path", match }], options);
const field = (key, path, kind = "text", options = {}) => ({ key, path, kind, ...options });

/**
 * Each game: its Path slots, which of them can be the Major Path, how contacts are counted, the groups of things a
 * character picks (Edges, spells and so on), and the steps in the order the book gives them.
 *
 * - A slot's `picks` are the Path items it is made of; `match` is read against a Path's group ("Dawn (Guild)").
 * - `majors` lists the slots a player may choose as the Major Path; one slot there means it is fixed.
 * - `contacts` is "path" (dots per Path: 3 for the Major, 1 for each Minor) or a total to share between Paths.
 * - A group's `budget` is {dots} or {count}; a number, or {major, minor} read from the rank of the slot in `by`.
 *   An `optional` group shows its count but is never reported as missing: a game need not print gear lists.
 */
export const GAMES = {
  core: {
    slots: [one("major", null), one("minor1", null), one("minor2", null)],
    majors: ["major"], contacts: "path", freeSkills: 4, freeSkillChoices: [3, 4],
    groups: { edges: { types: ["edge"], filter: { kind: "edge" }, budget: null } },
    steps: [
      { key: "concept", parts: [{ type: "identity" }] },
      { key: "major", parts: [{ type: "path", slot: "major" }] },
      { key: "minor", parts: [{ type: "path", slot: "minor1" }, { type: "path", slot: "minor2" }, { type: "bonds" }] },
      { key: "finalize", parts: [{ type: "skills" }, { type: "picks", group: "edges" }, { type: "fields", fields: [field("template", "notes", "area")] }, { type: "stats" }] },
      { key: "aspirations", parts: [{ type: "aspirations" }] }
    ]
  },

  atg: {
    slots: [one("heritage", "heritage"), one("upbringing", "upbringing"), one("profession", "^profession")],
    // At the Gates has no Major and Minor Paths: a Heritage and an Upbringing each give 4 Attribute dots and 3 Skill
    // dots, a Profession 10 and 6 (p.81). The Profession is counted like a Major Path; it is never called one.
    majors: ["profession"], ranks: false, contacts: 5, freeSkills: 4,
    // What a Heritage's Perk and an Upbringing give is read from those Paths and written on the sheet.
    advantagesFrom: ["heritage", "upbringing"],
    groups: {
      // A Profession's own technique comes with it; the second is any of its Art the character qualifies for.
      techniques: { types: ["technique"], budget: { count: 2 }, narrow: { art: { slot: "profession", field: "art" } } },
      // Three spells from the Pillar the character chose, of any of its Blocks.
      spells: { types: ["spell"], filter: { game: "atg" }, budget: { count: 3 }, narrow: { pillar: { choice: "pillar" } } },
      gear: { types: ["equipment"], budget: null }
    },
    auto: [
      { group: "techniques", slot: "profession", field: "techniques", first: true },
      { group: "gear", slot: "profession", field: "equipment" }
    ],
    steps: [
      { key: "concept", parts: [{ type: "identity" }] },
      { key: "heritage", parts: [{ type: "path", slot: "heritage" }, { type: "perks", slot: "heritage" }] },
      { key: "upbringing", parts: [{ type: "path", slot: "upbringing" }, { type: "perks", slot: "upbringing" }] },
      { key: "profession", parts: [{ type: "path", slot: "profession" }, { type: "picks", group: "techniques" },
        { type: "choices", fields: [
          field("pillar", "magic.pillar", "choice", { required: true, from: { slot: "profession", field: "magic" }, distinct: "pillar", of: { types: ["spell"], filter: { game: "atg" } } }),
          field("keystone", "magic.keystone", "choice", { required: true, distinct: "block", of: { types: ["spell"], filter: { game: "atg" } }, within: { pillar: "pillar" } })] },
        { type: "picks", group: "spells" }, { type: "picks", group: "gear" }] },
      { key: "round", parts: [{ type: "skills" }, { type: "contacts" },
        { type: "fields", fields: [field("echelon", "soul.echelon", "number", { min: 1, max: 5, initial: 1 })] }, { type: "stats" }] },
      { key: "bonds", parts: [{ type: "bonds" }] },
      { key: "aspirations", parts: [{ type: "aspirations" }] }
    ]
  },

  curseborne: {
    slots: [one("lineage", "lineage", { eachSkill: true }), one("family", "family", { eachSkill: true, follows: "lineage" }), one("role", "^role")],
    majors: ["lineage", "family"], contacts: 5, freeSkills: 4,
    groups: {
      edges: { types: ["edge"], filter: { kind: "edge" }, budget: { dots: 5 } },
      spells: { types: ["spell"], filter: { game: "curseborne" }, budget: { count: 3 } }
    },
    steps: [
      { key: "concept", parts: [{ type: "identity" }] },
      { key: "lineage", parts: [{ type: "path", slot: "lineage" },
        { type: "fields", fields: [field("tormentLineage", "torments.accursed", "text", { required: true }), field("tormentPersonal", "torments.personal", "text", { required: true })] }] },
      { key: "family", parts: [{ type: "path", slot: "family" }, { type: "fields", fields: [field("motifs", "motifs", "text"), field("inheritance", "inheritance", "area")] }] },
      { key: "role", parts: [{ type: "path", slot: "role" }] },
      { key: "finalize", parts: [{ type: "skills" }, { type: "contacts" },
        { type: "fields", fields: [field("entanglement", "curse.entanglement", "number", { min: 1, max: 10, initial: 1 })] }, { type: "stats" }] },
      { key: "edges", parts: [{ type: "picks", group: "edges" }, { type: "picks", group: "spells" }] },
      { key: "bonds", parts: [{ type: "bonds" }] },
      { key: "aspirations", parts: [{ type: "aspirations" }] }
    ]
  },

  twb: {
    slots: [slot("dawn", ["ancestry", { key: "community", match: "community|settlement" }, "dogma", "guild"]), one("dialectic", "dialectic"), one("calling", "calling")],
    majors: ["dawn", "dialectic", "calling"], contacts: "path", freeSkills: 4,
    groups: {
      theses: { types: ["edge"], filter: { kind: "thesis" }, budget: { dots: { major: 8, minor: 7 }, by: "dawn" } },
      syntheses: { types: ["edge"], filter: { kind: "synthesis" }, budget: { dots: { major: 6, minor: 5 }, by: "dialectic" } },
      sorceries: { types: ["spell"], filter: { game: "twb" }, budget: { dots: { major: 4, minor: 3 }, by: "calling" } },
      gear: { types: ["equipment"], budget: { count: 2 }, optional: true }
    },
    steps: [
      { key: "concept", parts: [{ type: "identity" }] },
      { key: "dawn", parts: [{ type: "path", slot: "dawn" }, { type: "aspirations" }, { type: "generators", count: 1 }] },
      { key: "dialectic", parts: [{ type: "path", slot: "dialectic" }] },
      { key: "calling", parts: [{ type: "path", slot: "calling" }] },
      { key: "interest", parts: [{ type: "skills" }] },
      { key: "talents", parts: [{ type: "picks", group: "theses" }, { type: "picks", group: "syntheses" }, { type: "picks", group: "sorceries" }] },
      { key: "party", parts: [{ type: "bonds" }, { type: "picks", group: "gear" },
        { type: "fields", fields: [field("personal", "biography", "area"), field("party", "aspirations.party", "text")] }, { type: "stats" }] }
    ]
  },

  sw: {
    slots: [one("role", "role"), one("alliance", "alliance"), one("origin", "origin")],
    majors: ["role"], contacts: "path", freeSkills: 4,
    groups: { edges: { types: ["edge"], filter: { kind: "edge" }, budget: { dots: 5 } }, gear: { types: ["equipment"], budget: { count: 2 }, optional: true } },
    steps: [
      { key: "concept", parts: [{ type: "identity" }] },
      { key: "role", parts: [{ type: "path", slot: "role" }] },
      { key: "alliance", parts: [{ type: "path", slot: "alliance" }] },
      { key: "origin", parts: [{ type: "path", slot: "origin" }] },
      { key: "finalize", parts: [{ type: "picks", group: "edges" }, { type: "skills" }, { type: "stats" }, { type: "picks", group: "gear" },
        { type: "fields", fields: [field("personal", "biography", "area")] }, { type: "aspirations" }] },
      { key: "crew", parts: [{ type: "bonds" }, { type: "fields", fields: [field("party", "aspirations.party", "text")] }] }
    ]
  },

  jadestorm: {
    slots: [slot("hook", ["origin", "bloodline", "philosophy"]), one("discipline", "discipline"), one("nether", "nether")],
    majors: ["hook", "discipline", "nether"], contacts: "path", freeSkills: 4,
    groups: {
      edges: { types: ["edge"], filter: { kind: "edge" }, budget: { dots: { major: 7, minor: 5 }, by: "hook" } },
      pathEdge: { types: ["edge"], filter: { kind: "edge" }, budget: { count: 1 }, free: true },
      chains: { types: ["spell"], filter: { game: "jadestorm", pillar: "chain" }, budget: { count: { major: 3, minor: 1 }, by: "discipline" } },
      gateways: { types: ["spell"], filter: { game: "jadestorm", pillar: "gateway" }, budget: { count: { major: 3, minor: 1 }, by: "nether" } },
      gear: { types: ["equipment"], budget: { count: 2 }, optional: true }
    },
    steps: [
      { key: "concept", parts: [{ type: "identity" }] },
      { key: "hook", parts: [{ type: "path", slot: "hook" }, { type: "generators", count: 1 }, { type: "aspirations" }] },
      { key: "discipline", parts: [{ type: "path", slot: "discipline" }] },
      { key: "nether", parts: [{ type: "path", slot: "nether" }] },
      { key: "interest", parts: [{ type: "skills" }] },
      { key: "powers", parts: [{ type: "fields", fields: [field("jade", "jade.value", "number", { min: 0, max: 5, initial: 1 })] }, { type: "picks", group: "edges" },
        { type: "picks", group: "pathEdge" }, { type: "picks", group: "chains" }, { type: "picks", group: "gateways" }] },
      { key: "party", parts: [{ type: "bonds" }, { type: "picks", group: "gear" },
        { type: "fields", fields: [field("personal", "biography", "area"), field("party", "aspirations.party", "text")] }, { type: "stats" }] }
    ]
  },

  mk: {
    slots: [slot("kingdom", ["realm", "heritage", { key: "house", match: "house", follows: "heritage" }, "doctrine"]), one("mantle", "mantle"), one("dusk", "dusk")],
    majors: ["kingdom", "mantle", "dusk"], contacts: "path", freeSkills: 4,
    groups: {
      edges: { types: ["edge"], filter: { kind: "edge" }, budget: { dots: { major: 8, minor: 7 }, by: "kingdom" } },
      sceptres: { types: ["spell"], filter: { game: "mk", pillar: "sceptre" }, budget: { count: { major: 2, minor: 1 }, by: "mantle" } },
      crowns: { types: ["spell"], filter: { game: "mk", pillar: "crown" }, budget: { count: 1 } },
      gear: { types: ["equipment"], budget: { count: 2 }, optional: true }
    },
    steps: [
      { key: "concept", parts: [{ type: "identity" }] },
      { key: "kingdom", parts: [{ type: "path", slot: "kingdom" }, { type: "aspirations" }, { type: "generators", count: 1 }] },
      { key: "mantle", parts: [{ type: "path", slot: "mantle" }] },
      { key: "dusk", parts: [{ type: "path", slot: "dusk" }] },
      { key: "interest", parts: [{ type: "skills" }] },
      { key: "talents", parts: [{ type: "picks", group: "edges" }, { type: "picks", group: "sceptres" }, { type: "picks", group: "crowns" },
        { type: "fields", fields: [field("infamy", "infamy.value", "number", { min: 0, max: 5, initial: 1 })] }] },
      { key: "squad", parts: [{ type: "bonds" }, { type: "picks", group: "gear" },
        { type: "fields", fields: [field("personal", "biography", "area"), field("party", "aspirations.party", "text"), field("background", "notes", "area")] }, { type: "stats" }] }
    ]
  }
};

export const GAME_KEYS = Object.keys(GAMES);
/** The last step of every game: what is missing, the Storyguide's note, and the buttons. */
export const REVIEW = "review";

/** The step keys of a game, with the review at the end. */
export const stepKeys = gameKey => [...(GAMES[gameKey] ?? GAMES.core).steps.map(s => s.key), REVIEW];
export const slotOf = (gameKey, key) => (GAMES[gameKey] ?? GAMES.core).slots.find(s => s.key === key);
const fieldsOf = spec => spec.steps.flatMap(s => s.parts).filter(p => ["fields", "choices"].includes(p.type)).flatMap(p => p.fields);

/**
 * The tags a contact can have, one per dot: every tag any of the games suggests, since they are suggestions and a
 * player may use any of them or write their own. The nine of the Core Manual (p.31) are in every game; the others
 * are listed with the games whose books name them.
 */
const TAG_GAMES = {
  archive: ["atg", "curseborne", "twb", "jadestorm", "mk"], authoritative: ["jadestorm"], bribes: ["twb", "jadestorm", "mk"], cool: ["jadestorm"],
  dangerous: null, fence: null, healer: ["twb", "jadestorm", "mk"], influential: null, informant: null, investigator: null, loyal: ["twb", "jadestorm", "mk"],
  mentor: null, moneyed: null, persistent: ["jadestorm"], popular: ["jadestorm"], powerful: ["jadestorm"], reliable: ["jadestorm"], security: null, sneaky: null,
  sympathetic: ["jadestorm"], training: ["twb", "jadestorm", "mk"]
};
export const CONTACT_TAGS = Object.keys(TAG_GAMES);

/**
 * The tags for a drop-down, each with what it means and, when not every game lists it, which games do.
 * @param {Function} t  (key, data) => text
 */
export function contactTagOptions(t) {
  return CONTACT_TAGS.map(key => {
    const games = TAG_GAMES[key];
    const from = games ? ` ${t("SPU.CB.tagFrom", { games: games.map(g => t(SPU.games[g].label)).join(", ") })}` : "";
    return { key, label: t(`SPU.CB.tag.${key}.label`), hint: `${t(`SPU.CB.tag.${key}.hint`)}${from}` };
  });
}
const tagList = text => str(text).split(",").map(x => x.trim()).filter(Boolean);

/* -------------------------------------------- */
/*  The draft                                   */
/* -------------------------------------------- */

const emptyPath = spec => ({ picks: Object.fromEntries(spec.picks.map(p => [p.key, { uuid: "", name: "" }])), skills: {}, attributes: {} });

/** A blank draft for a game. */
export function emptyDraft(gameKey = "core") {
  const key = GAMES[gameKey] ? gameKey : "core", spec = GAMES[key];
  return {
    v: 1, game: key, name: "", concept: "", img: "", token: "",
    major: spec.majors[0],
    paths: Object.fromEntries(spec.slots.map(s => [s.key, emptyPath(s)])),
    freeSkills: {}, freeSkillBudget: spec.freeSkills,
    contacts: [], bonds: [],
    picks: Object.fromEntries(Object.keys(spec.groups).map(g => [g, []])),
    fields: Object.fromEntries(fieldsOf(spec).map(f => [f.key, f.kind === "number" ? f.initial ?? 0 : ""])),
    generators: [], aspirations: { short1: "", short2: "", long: "" },
    // What the picks a Path brings with it were last made from, so they are made once and can then be changed.
    autoFor: {},
    log: []
  };
}

const dotMap = (input, keys, max = MAX_DOTS) => {
  const out = {};
  for ( const key of keys ) { const n = Math.max(0, Math.min(max, int(input?.[key]))); if ( n ) out[key] = n; }
  return out;
};

/** Whatever was saved, made into a whole draft: unknown keys dropped, numbers put back in range. */
export function normalizeDraft(input) {
  const base = emptyDraft(input?.game), spec = GAMES[base.game];
  if ( !input || (typeof input !== "object") ) return base;
  const draft = { ...base, name: str(input.name), concept: str(input.concept), img: str(input.img), token: str(input.token) };
  draft.major = spec.majors.includes(input.major) ? input.major : spec.majors[0];
  for ( const s of spec.slots ) {
    const from = input.paths?.[s.key] ?? {};
    draft.paths[s.key] = {
      picks: Object.fromEntries(s.picks.map(p => [p.key, { uuid: str(from.picks?.[p.key]?.uuid), name: str(from.picks?.[p.key]?.name) }])),
      skills: dotMap(from.skills, SKILL_KEYS), attributes: dotMap(from.attributes, ATTRIBUTE_KEYS, 4)
    };
  }
  draft.freeSkills = dotMap(input.freeSkills, SKILL_KEYS);
  draft.freeSkillBudget = (spec.freeSkillChoices ?? [spec.freeSkills]).includes(int(input.freeSkillBudget)) ? int(input.freeSkillBudget) : spec.freeSkills;
  draft.contacts = (Array.isArray(input.contacts) ? input.contacts : []).slice(0, 12).map(c => ({
    name: str(c?.name), path: spec.slots.some(s => s.key === c?.path) ? c.path : spec.slots[0].key,
    rating: Math.max(1, Math.min(3, int(c?.rating) || 1)), tags: tagList(c?.tags).slice(0, Math.max(1, Math.min(3, int(c?.rating) || 1))).join(", ") }));
  draft.bonds = (Array.isArray(input.bonds) ? input.bonds : []).slice(0, 12).map(b => ({
    name: str(b?.name), rating: Math.max(1, Math.min(5, int(b?.rating) || 1)), positive: b?.positive !== false, notes: str(b?.notes) }));
  for ( const [group, def] of Object.entries(spec.groups) ) {
    draft.picks[group] = (Array.isArray(input.picks?.[group]) ? input.picks[group] : []).slice(0, 40).map(p => ({
      uuid: str(p?.uuid), name: str(p?.name), type: def.types.includes(p?.type) ? p.type : def.types[0],
      rating: Math.max(1, Math.min(MAX_DOTS, int(p?.rating) || 1)), note: str(p?.note), auto: Boolean(p?.auto) })).filter(p => p.name);
  }
  for ( const f of fieldsOf(spec) ) {
    const value = input.fields?.[f.key];
    draft.fields[f.key] = f.kind === "number" ? Math.max(f.min ?? 0, Math.min(f.max ?? 99, value === undefined || value === "" ? f.initial ?? 0 : int(value))) : str(value);
  }
  draft.generators = (Array.isArray(input.generators) ? input.generators : []).slice(0, 6).map(str);
  draft.aspirations = { short1: str(input.aspirations?.short1), short2: str(input.aspirations?.short2), long: str(input.aspirations?.long) };
  draft.autoFor = Object.fromEntries(Object.entries(input.autoFor ?? {}).filter(([k]) => k in spec.groups).map(([k, v]) => [k, str(v)]));
  draft.log = (Array.isArray(input.log) ? input.log : []).slice(-40).map(str);
  return draft;
}

/* -------------------------------------------- */
/*  Reading the draft                           */
/* -------------------------------------------- */

/** "major" or "minor" for a slot of this draft. */
export function rankOf(draft, slotKey) {
  return draft.major === slotKey ? "major" : "minor";
}

/**
 * The dots a Path gives in each Arena, from the words on the Path item: "Major: 3 Mental, 2 Physical, 5 Social;
 * Minor: 2 Mental, 2 Social" or "Mental 2, Physical 1, Social 1". Null when the Path says nothing.
 */
export function arenaBudget(text, rank) {
  const whole = str(text);
  if ( !whole ) return null;
  const parts = whole.split(/;|\n/).map(p => p.trim()).filter(Boolean);
  const labelled = parts.find(p => new RegExp(`^${rank}\\b`, "i").test(p));
  const use = labelled ?? (parts.some(p => /^(major|minor)\b/i.test(p)) ? "" : whole);
  const out = { mental: 0, physical: 0, social: 0 };
  let found = false;
  for ( const m of use.matchAll(/(\d+)\s*(?:in\s+)?(mental|physical|social)|(mental|physical|social)\s*:?\s*(\d+)/gi) ) {
    out[(m[2] ?? m[3]).toLowerCase()] += int(m[1] ?? m[4]);
    found = true;
  }
  return found ? out : null;
}

/** A budget of a group for this draft: {dots} or {count} as a plain number, or null when the game sets none. */
export function groupBudget(draft, groupKey) {
  const budget = GAMES[draft.game].groups[groupKey]?.budget;
  if ( !budget ) return null;
  const unit = "dots" in budget ? "dots" : "count";
  const amount = typeof budget[unit] === "number" ? budget[unit] : budget[unit][rankOf(draft, budget.by)];
  return { unit, amount };
}

/** What a group's picks come to, in dots or in number. */
export function groupSpent(draft, groupKey) {
  const budget = groupBudget(draft, groupKey), picks = draft.picks[groupKey] ?? [];
  return budget?.unit === "dots" ? sum(picks.map(p => p.rating)) : picks.length;
}

/** Whether a catalog entry belongs in a group's list, or among a Path pick's options. */
export function entryMatches(entry, { types, filter = {} }) {
  if ( types && !types.includes(entry.type) ) return false;
  if ( filter.kind && ((entry.kind || "edge") !== filter.kind) ) return false;
  if ( filter.pillar && !new RegExp(filter.pillar, "i").test(`${entry.pillar ?? ""} ${entry.category ?? ""}`) ) return false;
  return true;
}
export const pathMatches = (entry, pick) => (entry.type === "path") && (!pick.match || new RegExp(pick.match, "i").test(entry.category ?? ""));

/** The words of a name that tell one Lineage or heritage from another: "The Dead" and "Family (Dead)" share "dead". */
const keyWords = name => str(name).toLowerCase().replace(/\([^)]*\)/g, " ").split(/[^a-z]+/).filter(w => w.length > 2 && !["the", "of", "and"].includes(w)).map(w => w.replace(/s$/, ""));
/** Whether a Path's group names the Path picked before it: Families of a Lineage, Houses of a heritage. */
export const followsPick = (entry, earlierName) => {
  const words = keyWords(earlierName);
  if ( !words.length ) return true;
  const group = str(entry.category).toLowerCase();
  return words.some(w => group.includes(w));
};

/** The Skills a slot's Paths teach, and its Arena dots, given the catalog entries picked for it (by uuid). */
export function slotGrants(draft, slotKey, lookup = () => null) {
  const spec = slotOf(draft.game, slotKey), rank = rankOf(draft, slotKey), path = draft.paths[slotKey];
  const entries = spec.picks.map(p => lookup(path.picks[p.key]?.uuid)).filter(Boolean);
  const skills = [...new Set(entries.flatMap(e => e.skills ?? []))].filter(k => SKILL_KEYS.includes(k));
  const arenas = entries.map(e => arenaBudget(e.arenas, rank)).find(Boolean) ?? null;
  return { rank, skills, arenas, budget: RANKS[rank], contactHints: entries.map(e => str(e.contacts)).filter(Boolean).join("; ") };
}

/** The catalog entry picked for a single-Path slot. */
const slotEntry = (draft, slotKey, lookup) => lookup(Object.values(draft.paths[slotKey]?.picks ?? {})[0]?.uuid);

/** Names listed in a Path's own words: "Elementalism or Transformation", "Arcane Mastery, plus one more from Control". */
const listed = text => str(text).split(/,|\bor\b/i).map(x => x.replace(/^\s*(?:the\s+)?(?:pillar|art)\s+of\s+/i, "").trim()).filter(Boolean);

/**
 * The buttons a choice offers: what the Path names, or failing that every value the catalog holds.
 * A Keystone Block is one of the Blocks of the chosen Pillar (At the Gates p.187).
 */
export function choiceOptions(draft, def, { list = [], lookup = () => null } = {}) {
  const pool = list.filter(e => entryMatches(e, def.of) && (!def.of.filter?.game || (e.game === def.of.filter.game)));
  const inside = Object.entries(def.within ?? {}).map(([prop, key]) => [prop, draft.fields[key]]);
  const all = [...new Set(pool.filter(e => inside.every(([prop, value]) => value && sameName(e[prop], value))).map(e => str(e[def.distinct])).filter(Boolean))].sort();
  if ( def.within && inside.some(([, value]) => !value) ) return [];
  const named = def.from ? listed(slotEntry(draft, def.from.slot, lookup)?.[def.from.field]) : [];
  if ( !named.length ) return all;
  // The Path's names, spelled as the catalog spells them where it has them.
  return named.map(n => all.find(a => sameName(a, n)) ?? n);
}

/** Whether a group's rules let this entry in: a technique of the Profession's Art, a spell of the chosen Pillar. */
export function narrowed(draft, groupKey, entry, lookup = () => null) {
  for ( const [prop, rule] of Object.entries(GAMES[draft.game].groups[groupKey]?.narrow ?? {}) ) {
    const want = rule.choice ? draft.fields[rule.choice] : slotEntry(draft, rule.slot, lookup)?.[rule.field];
    if ( want && !listed(want).some(w => sameName(w, entry[prop])) ) return false;
  }
  return true;
}

/** A Profession's starting gear, as its text lists it: one line per thing, "each with…" kept with what it describes. */
export function gearList(text) {
  const out = [];
  for ( const piece of str(text).replace(/\.$/, "").split(/,\s*/) ) {
    const item = piece.replace(/^(?:and|plus)\s+/i, "").trim();
    if ( !item ) continue;
    if ( /^(?:each|both|all)\b/i.test(item) && out.length ) out[out.length - 1] += `, ${item}`;
    else out.push(item.replace(/^(?:an?|the)\s+/i, "").replace(/^./, c => c.toUpperCase()));
  }
  return out;
}

/**
 * Keep what follows from earlier choices in step: the technique and gear a Profession starts with, a Keystone that
 * belongs to the chosen Pillar, spells of that Pillar. What a Path brings is added once, when the Path is chosen;
 * after that the player can change it.
 * @returns {boolean} Whether anything changed.
 */
export function reconcile(draft, { list = [], lookup = () => null } = {}) {
  const spec = GAMES[draft.game];
  let changed = false;
  for ( const rule of spec.auto ?? [] ) {
    const pick = Object.values(draft.paths[rule.slot].picks)[0], entry = lookup(pick?.uuid);
    const from = entry ? entry.uuid : "";
    if ( (draft.autoFor[rule.group] ?? "") === from ) continue;
    const def = spec.groups[rule.group];
    const kept = draft.picks[rule.group].filter(p => !p.auto);
    const names = !entry ? [] : rule.first ? listed(str(entry[rule.field]).split(/,\s*plus\b/i)[0]).slice(0, 1) : gearList(entry[rule.field]);
    const added = names.map(name => {
      const found = list.find(e => def.types.includes(e.type) && sameName(e.name, name) && (e.name.length >= name.length - 2));
      return found ? { uuid: found.uuid, name: found.name, type: found.type, rating: found.rating || 1, note: "", auto: true }
        : { uuid: "", name, type: def.types[0], rating: 1, note: "", auto: true };
    }).filter(a => !kept.some(k => (a.uuid && (k.uuid === a.uuid)) || (!a.uuid && (k.name === a.name))));
    draft.picks[rule.group] = [...added, ...kept];
    draft.autoFor[rule.group] = from;
    changed = true;
  }
  for ( const def of spec.steps.flatMap(s => s.parts).filter(p => p.type === "choices").flatMap(p => p.fields) ) {
    const value = draft.fields[def.key];
    if ( !value ) continue;
    const options = choiceOptions(draft, def, { list, lookup });
    if ( options.length && !options.some(o => sameName(o, value)) ) { draft.fields[def.key] = ""; changed = true; }
    else if ( def.within && !options.length ) { draft.fields[def.key] = ""; changed = true; }
  }
  for ( const [key, def] of Object.entries(spec.groups) ) {
    if ( !def.narrow ) continue;
    const keep = draft.picks[key].filter(p => { const e = lookup(p.uuid); return !e || p.auto || narrowed(draft, key, e, lookup); });
    if ( keep.length !== draft.picks[key].length ) { draft.picks[key] = keep; changed = true; }
  }
  return changed;
}

/**
 * A book's text made easier to read: the sentence that introduces a list ("Momentum Generators for elvs include:")
 * stands on its own line above the list, in bold, instead of trailing the paragraph before it.
 */
export function tidyText(html) {
  return str(html)
    .replace(/<p>((?:(?!<\/p>)[\s\S])*?[.!?”"])\s+([A-Z][^.!?<]{3,90}:)\s*<\/p>(\s*<ul>)/g, "<p>$1</p><p class=\"lead\"><strong>$2</strong></p>$3")
    .replace(/<p>([A-Z][^.!?<]{3,90}:)\s*<\/p>(\s*<ul>)/g, "<p class=\"lead\"><strong>$1</strong></p>$2");
}

/** The Momentum Generators a Path suggests, from the list its text gives under that name. */
export function generatorOptions(html) {
  const out = [];
  for ( const m of str(html).matchAll(/Momentum Generators?[^<]{0,80}:\s*(?:<\/strong>)?\s*<\/p>\s*<ul>([\s\S]*?)<\/ul>/gi) ) {
    for ( const li of m[1].matchAll(/<li>([\s\S]*?)<\/li>/gi) ) {
      const text = li[1].replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
      if ( text && !out.includes(text) ) out.push(text);
    }
  }
  return out;
}

/** What a Path's own text says it gives beyond dots: a Heritage's Perk, an Upbringing's advantages. */
export function advantageText(html) {
  const text = str(html);
  const at = text.search(/<strong>\s*Attributes:?\s*<\/strong>/i);
  if ( at < 0 ) return "";
  // The Perk's own heading and lead-in stand just before the line of Attributes and Skills.
  const heading = text.lastIndexOf("<h3>", at);
  const lead = heading >= 0 ? text.slice(heading, text.lastIndexOf("<p>", at)) : "";
  const em = text.indexOf("<em>", at);
  return em < 0 ? lead : `${lead}<p>${text.slice(em)}`;
}

/** The finished Attributes and Skills: one dot in each Attribute, then every Path's dots and the free Skill dots. */
export function totals(draft) {
  const attributes = Object.fromEntries(ATTRIBUTE_KEYS.map(k => [k, 1]));
  const skills = Object.fromEntries(SKILL_KEYS.map(k => [k, 0]));
  for ( const path of Object.values(draft.paths) ) {
    for ( const [k, n] of Object.entries(path.attributes) ) attributes[k] += n;
    for ( const [k, n] of Object.entries(path.skills) ) skills[k] += n;
  }
  for ( const [k, n] of Object.entries(draft.freeSkills) ) skills[k] += n;
  return { attributes, skills };
}

/** The Initiative pool: the higher of Athletics + Cunning and Empathy + Dexterity (Core Manual p.25). */
export function initiative(draft) {
  const { attributes: a, skills: s } = totals(draft);
  return Math.max(Math.min(5, s.athletics) + Math.min(5, a.cunning), Math.min(5, s.empathy) + Math.min(5, a.dexterity));
}

const pickNames = path => Object.values(path.picks).map(p => p.name).filter(Boolean);

/**
 * The character so far, as prerequisites see it: its Paths, its ratings by name, and what it has picked.
 * @param {Function} t  (key) => the name a book would print: "Close Combat", "Presence".
 */
export function sheetOf(draft, t = key => key) {
  const sums = totals(draft), traits = {};
  for ( const k of SKILL_KEYS ) traits[normName(t(`SPU.Skill.${k}`))] = Math.min(MAX_DOTS, sums.skills[k]);
  for ( const k of ATTRIBUTE_KEYS ) traits[normName(t(`SPU.Attribute.${k}`))] = Math.min(MAX_DOTS, sums.attributes[k]);
  for ( const f of fieldsOf(GAMES[draft.game]) ) if ( f.kind === "number" ) traits[normName(f.key)] = int(draft.fields[f.key]);
  return {
    paths: Object.values(draft.paths).flatMap(pickNames), traits,
    items: Object.values(draft.picks).flat().map(p => ({ name: p.name, rating: p.rating }))
  };
}

/** The names prerequisites can speak of, besides Paths and items: every Skill, Attribute and numbered trait. */
export function traitNames(t = key => key) {
  return new Set([...SKILL_KEYS.map(k => t(`SPU.Skill.${k}`)), ...ATTRIBUTE_KEYS.map(k => t(`SPU.Attribute.${k}`)), "Echelon", "Entanglement", "Jade", "Infamy"].map(normName));
}

/**
 * Whether the character may take a catalog entry: its printed prerequisites, and for an At the Gates spell the
 * Echelon it needs (p.187).
 */
export function entryState(entry, sheet, known) {
  const result = checkPrerequisites(entry.prerequisites, sheet, known);
  const parts = [...result.parts];
  if ( (entry.type === "spell") && (int(entry.echelon) > 1) ) {
    parts.push({ kind: "trait", names: ["Echelon"], text: `Echelon ${entry.echelon}`, state: (sheet.traits.echelon ?? 1) >= entry.echelon ? "met" : "unmet" });
  }
  const states = parts.map(p => p.state);
  const state = !parts.length ? "none" : states.includes("unmet") ? "unmet" : states.includes("unsure") ? "unsure" : "met";
  return { state: result.state === "unmet" ? "unmet" : state, parts, ways: result.ways };
}

/* -------------------------------------------- */
/*  What is missing                             */
/* -------------------------------------------- */

/**
 * Go through the draft step by step.
 * @param {object} draft
 * @param {object} [options]
 * @param {Function} [options.lookup]  Catalog entry for a uuid, to know a Path's Skills and Arena dots.
 * @param {Function} [options.t]       (key, data) => text, for the wording.
 * @returns {{issues: Record<string, string[]>, count: number, complete: boolean}}
 */
export function checkDraft(draft, { lookup = () => null, known = null, t = (key, data) => `${key}${data ? ` ${JSON.stringify(data)}` : ""}` } = {}) {
  const spec = GAMES[draft.game], issues = {};
  const sums = totals(draft);
  const sheet = known ? sheetOf(draft, t) : null;
  const untagged = list => list.filter(c => c.name && (tagList(c.tags).length < c.rating)).map(c => c.name);
  const label = { slot: key => t(`SPU.CB.${draft.game}.slot.${key}`), group: key => t(`SPU.CB.${draft.game}.group.${key}`), field: key => t(`SPU.CB.${draft.game}.field.${key}`) };
  const off = (spent, budget, what) => spent === budget ? null : t(spent < budget ? "SPU.CB.issue.left" : "SPU.CB.issue.over", { n: Math.abs(budget - spent), what });

  for ( const step of spec.steps ) {
    const list = issues[step.key] = [];
    const add = text => { if ( text ) list.push(text); };
    for ( const part of step.parts ) {
      if ( part.type === "identity" ) {
        if ( !draft.name ) add(t("SPU.CB.issue.name"));
        if ( !draft.concept ) add(t("SPU.CB.issue.concept"));
      }
      else if ( part.type === "path" ) {
        const s = slotOf(draft.game, part.slot), path = draft.paths[part.slot], grants = slotGrants(draft, part.slot, lookup), name = label.slot(part.slot);
        for ( const p of s.picks ) if ( !path.picks[p.key]?.name ) add(t("SPU.CB.issue.pick", { what: s.picks.length > 1 ? t(`SPU.CB.${draft.game}.pick.${p.key}`) : name }));
        add(off(sum(Object.values(path.skills)), grants.budget.skills, t("SPU.CB.issue.skillDots", { path: name })));
        if ( grants.skills.length ) {
          const outside = Object.keys(path.skills).filter(k => !grants.skills.includes(k));
          if ( outside.length ) add(t("SPU.CB.issue.notPathSkill", { path: name, skills: outside.map(k => t(`SPU.Skill.${k}`)).join(", ") }));
          const need = Math.min(3, grants.skills.length);
          if ( s.eachSkill && (grants.rank === "major") && (Object.keys(path.skills).length < need) ) add(t("SPU.CB.issue.eachSkill", { path: name, n: need }));
        }
        if ( grants.arenas ) {
          for ( const arena of ARENAS ) {
            const spent = sum(ATTRIBUTE_KEYS.filter(k => SPU.attributes[k] === arena).map(k => path.attributes[k]));
            add(off(spent, grants.arenas[arena], t("SPU.CB.issue.arenaDots", { path: name, arena: t(`SPU.Arena.${arena}`) })));
          }
        }
        else add(off(sum(Object.values(path.attributes)), grants.budget.attributes, t("SPU.CB.issue.attributeDots", { path: name })));
        if ( spec.contacts === "path" ) {
          const mine = draft.contacts.filter(c => c.path === part.slot);
          add(off(sum(mine.map(c => c.rating)), grants.budget.contacts, t("SPU.CB.issue.contactDots", { path: name })));
          if ( untagged(mine).length ) add(t("SPU.CB.issue.tags", { names: untagged(mine).join(", ") }));
        }
      }
      else if ( part.type === "skills" ) {
        add(off(sum(Object.values(draft.freeSkills)), draft.freeSkillBudget, t("SPU.CB.issue.freeSkills")));
        for ( const k of SKILL_KEYS ) if ( sums.skills[k] > MAX_DOTS ) add(t("SPU.CB.issue.cap", { what: t(`SPU.Skill.${k}`), n: sums.skills[k] }));
        for ( const k of ATTRIBUTE_KEYS ) if ( sums.attributes[k] > MAX_DOTS ) add(t("SPU.CB.issue.cap", { what: t(`SPU.Attribute.${k}`), n: sums.attributes[k] }));
      }
      else if ( part.type === "contacts" ) {
        add(off(sum(draft.contacts.map(c => c.rating)), spec.contacts, t("SPU.CB.issue.contactsAll")));
        if ( draft.contacts.length && (draft.contacts.length < 3) ) add(t("SPU.CB.issue.contactCount"));
        const without = spec.slots.filter(s => !draft.contacts.some(c => c.path === s.key)).map(s => label.slot(s.key));
        if ( draft.contacts.length >= 3 && without.length ) add(t("SPU.CB.issue.contactPath", { paths: without.join(", ") }));
        if ( untagged(draft.contacts).length ) add(t("SPU.CB.issue.tags", { names: untagged(draft.contacts).join(", ") }));
      }
      else if ( part.type === "picks" ) {
        const budget = groupBudget(draft, part.group);
        if ( budget && !spec.groups[part.group].optional ) add(off(groupSpent(draft, part.group), budget.amount, t(`SPU.CB.issue.${budget.unit}`, { what: label.group(part.group) })));
        // A pick the character no longer qualifies for, after a change further up.
        if ( sheet ) for ( const pick of draft.picks[part.group] ) {
          const entry = lookup(pick.uuid);
          const state = entry ? entryState(entry, sheet, known) : null;
          if ( state?.state === "unmet" ) add(t("SPU.CB.issue.prereq", { name: pick.name, what: state.parts.filter(p => p.state === "unmet").map(p => p.text).join("; ") }));
        }
      }
      else if ( ["fields", "choices"].includes(part.type) ) {
        for ( const f of part.fields ) if ( f.required && !draft.fields[f.key] ) add(t(part.type === "choices" ? "SPU.CB.issue.pick" : "SPU.CB.issue.field", { what: label.field(f.key) }));
      }
      else if ( part.type === "generators" ) {
        if ( draft.generators.filter(Boolean).length < part.count ) add(t("SPU.CB.issue.generator"));
      }
      else if ( part.type === "aspirations" ) {
        if ( !draft.aspirations.short1 || !draft.aspirations.short2 ) add(t("SPU.CB.issue.short"));
        if ( !draft.aspirations.long ) add(t("SPU.CB.issue.long"));
      }
      else if ( part.type === "bonds" ) {
        if ( !draft.bonds.some(b => b.name) ) add(t("SPU.CB.issue.bonds"));
      }
    }
  }
  const count = sum(Object.values(issues).map(l => l.length));
  return { issues, count, complete: count === 0 };
}

/* -------------------------------------------- */
/*  The chat card                               */
/* -------------------------------------------- */

/** Only the player the draft belongs to, the one who saved it, or a Storyguide may open it. */
export const canOpenDraft = (user, ownerId, authorId) => !!user && (!!user.isGM || (user.id === ownerId) || (user.id === authorId));

/** "created", "submitted", "ready" or "draft". */
export function cardState({ status = "", submitted = false } = {}, complete = false) {
  if ( status === "created" ) return "created";
  if ( submitted ) return "submitted";
  return complete ? "ready" : "draft";
}

/** The card a draft is saved on. */
export function draftCard(input, flags = {}, { lookup, known, t } = {}) {
  const draft = normalizeDraft(input), spec = GAMES[draft.game], check = checkDraft(draft, { lookup, known, t });
  const state = cardState(flags, check.complete);
  const row = (label, value) => str(value) ? `<li><strong>${esc(label)}:</strong> ${esc(value)}</li>` : "";
  const todo = spec.steps.filter(s => check.issues[s.key].length).map(s => t(`SPU.CB.${draft.game}.step.${s.key}.title`));
  const paths = spec.slots.map(s => row(`${t(`SPU.CB.${draft.game}.slot.${s.key}`)}${(spec.ranks !== false) && (rankOf(draft, s.key) === "major") ? " ★" : ""}`, pickNames(draft.paths[s.key]).join(", "))).join("");
  const status = { created: t("SPU.CB.card.created", { name: flags.actorName || draft.name }), submitted: t("SPU.CB.card.submitted"),
    ready: t("SPU.CB.card.ready"), draft: t("SPU.CB.card.draft", { steps: todo.join(", ") }) }[state];
  const name = draft.name || t("SPU.CB.unnamed");
  return `<section class="spu-chb-card" data-status="${state}"><h3>${esc(t("SPU.CB.card.title", { name }))}</h3>
<ul>${row(t("SPU.CB.card.player"), flags.ownerName)}${row(t("SPU.Sheet.game"), t(SPU.games[draft.game].label))}${row(t("SPU.Sheet.concept"), draft.concept)}${paths}</ul>
<p class="spu-chb-status"><strong>${esc(t(`SPU.CB.state.${state}`))}</strong> — ${esc(status)}</p>
${state === "submitted" && todo.length ? `<p class="hint">${esc(t("SPU.CB.card.draft", { steps: todo.join(", ") }))}</p>` : ""}
${str(flags.gmNote) ? `<p class="spu-chb-note"><strong>${esc(t("SPU.CB.card.gm"))}:</strong> ${esc(flags.gmNote).replace(/\n+/g, "<br>")}</p>` : ""}
${flags.savedBy ? `<p class="hint">${esc(t("SPU.CB.card.savedBy", { name: flags.savedBy }))}</p>` : ""}
<div class="spu-chb-buttons">${state === "created" ? `<button type="button" data-spu-chb="sheet">${esc(t("SPU.CB.card.openSheet"))}</button>` : ""}<button type="button" data-spu-chb="open">${esc(t(state === "created" ? "SPU.CB.card.view" : "SPU.CB.card.open"))}</button></div></section>`;
}

/* -------------------------------------------- */
/*  The character                               */
/* -------------------------------------------- */

const paragraphs = text => str(text).split(/\n+/).map(p => p.trim()).filter(Boolean).map(p => `<p>${esc(p)}</p>`).join("");

/**
 * The character a draft becomes: the Actor's own data, and the items to put on it.
 * @returns {{actor: object, items: {uuid: string, name: string, type: string, system: object}[]}}
 */
export function exportDraft(input, { t = key => key } = {}) {
  const draft = normalizeDraft(input), spec = GAMES[draft.game], sums = totals(draft);
  const slotLabel = key => t(`SPU.CB.${draft.game}.slot.${key}`);
  const system = {
    game: draft.game, concept: draft.concept,
    attributes: Object.fromEntries(ATTRIBUTE_KEYS.map(k => [k, { value: Math.min(MAX_DOTS, sums.attributes[k]) }])),
    skills: Object.fromEntries(SKILL_KEYS.map(k => [k, { value: Math.min(MAX_DOTS, sums.skills[k]) }])),
    defense: { value: 1 }, integrity: { value: 1 },
    aspirations: { ...draft.aspirations, party: "" },
    generators: draft.generators.filter(Boolean).map(text => ({ text })),
    contacts: draft.contacts.filter(c => c.name).map(c => ({ name: c.name, rating: c.rating, tags: c.tags, bond: 1,
      path: [slotLabel(c.path), pickNames(draft.paths[c.path]).join(", ")].filter(Boolean).join(": ") })),
    bonds: draft.bonds.filter(b => b.name).map(b => ({ name: b.name, rating: b.rating, positive: b.positive, notes: b.notes }))
  };
  // Each game's own fields land where its sheet reads them; text for a rich-text field becomes paragraphs.
  const set = (path, value) => { const keys = path.split("."); let at = system; for ( const k of keys.slice(0, -1) ) at = at[k] ??= {}; at[keys.at(-1)] = value; };
  const get = path => path.split(".").reduce((at, k) => at?.[k], system);
  for ( const f of fieldsOf(spec) ) {
    const value = draft.fields[f.key];
    if ( f.kind === "number" ) set(f.path, value);
    else if ( !value ) continue;
    else if ( f.kind === "area" ) set(f.path, `${get(f.path) ?? ""}<h3>${esc(t(`SPU.CB.${draft.game}.field.${f.key}`))}</h3>${paragraphs(value)}`);
    else set(f.path, value);
  }
  if ( draft.game === "atg" ) system.soul = { ...system.soul, energy: (system.soul?.echelon ?? 1) * SPU.energyPerEchelon };

  const items = [];
  for ( const s of spec.slots ) {
    const major = rankOf(draft, s.key) === "major", path = draft.paths[s.key];
    for ( const p of s.picks ) {
      const pick = path.picks[p.key];
      if ( !pick?.name ) continue;
      // A Path written in by hand still teaches the Skills its dots went into.
      const own = pick.uuid ? {} : { game: draft.game, category: s.picks.length > 1 ? `${slotLabel(s.key)}: ${t(`SPU.CB.${draft.game}.pick.${p.key}`)}` : slotLabel(s.key), skills: Object.keys(path.skills) };
      items.push({ uuid: pick.uuid, name: pick.name, type: "path", slot: s.key, system: { ...own, major } });
    }
  }
  for ( const [group, picks] of Object.entries(draft.picks) ) {
    const def = spec.groups[group], rated = groupBudget(draft, group)?.unit === "dots";
    for ( const pick of picks ) {
      const own = {};
      if ( rated || (pick.type === "edge") ) own.rating = pick.rating;
      if ( !pick.uuid && def.filter?.kind ) own.kind = def.filter.kind;
      if ( !pick.uuid && def.filter?.game ) own.game = def.filter.game;
      if ( !pick.uuid && def.filter?.pillar ) own.pillar = def.filter.pillar.replace(/^./, c => c.toUpperCase());
      items.push({ uuid: pick.uuid, name: pick.name, type: pick.type, system: own });
    }
  }
  return { actor: { name: draft.name || t("SPU.CB.unnamed"), type: "character", img: draft.img, token: draft.token, system }, items };
}
