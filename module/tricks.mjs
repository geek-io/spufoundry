/**
 * What kind of Trick a Trick is, and what it costs. Used to file imported Tricks into folders, to group the
 * Tricks offered when hits are spent, and by the compendium browser.
 *
 * Every Storypath Ultra book prints the same core lists (General, Defense, Combat, Influence, Integrity…) and
 * adds its own. A Trick is placed by, in order: what it needs (a summoned creature's magic, or an Edge or tag
 * that grants it), the list it was printed in, its category, and lastly its name for the lists every book shares.
 *
 * Pure JavaScript, so the importer's tests can run it outside Foundry.
 */

/** The kinds of Trick, in the order they are offered. */
export const TRICK_TYPES = ["universal", "combat", "social", "investigation", "crafting", "magic", "vehicle", "largeScale", "wrestling", "granted", "other"];

const TYPE_LABELS = {
  universal: "Universal Tricks", combat: "Combat Tricks", social: "Social Tricks", investigation: "Investigation Tricks",
  crafting: "Crafting Tricks", magic: "Magic and Supernatural Tricks", vehicle: "Vehicle, Chase and Space Tricks",
  largeScale: "Large-Scale Combat Tricks", wrestling: "Wrestling Moves", granted: "Granted Tricks", other: "Other Tricks"
};

/** The lists inside a kind that every book shares. */
const SECTION_LABELS = {
  general: "General", teamwork: "Teamwork", universalCombat: "Universal Combat", defense: "Defense", closeCombat: "Close Combat",
  ranged: "Ranged Combat", weaponTag: "Weapon Tags", maneuver: "Maneuvers", movement: "Movement", influence: "Influence",
  integrity: "Integrity"
};

/** The Tricks of the lists every book reprints, for a Trick printed without its list's title above it. */
const KNOWN = {
  general: ["Assist", "Bolster", "Complicate", "Shockwave", "Darken"],
  universalCombat: ["Attention", "Critical", "Distraction", "Feint", "Pull Your Punch", "Harder!", "Shred", "Corrupter", "Infectious"],
  defense: ["Dive to Cover", "Dodge", "Roll Away", "Sidestep", "Move Away"],
  closeCombat: ["Break-up Grapple", "Break Up Grapple", "Disarm", "Establish Grapple", "Knockdown/Trip", "Knockdown", "Seize", "Shove",
    "Sunder", "Throw Person", "Lockdown", "Disengage", "Overwhelm", "Cleave", "Pound", "Run Through", "Trip"],
  ranged: ["Destroy Object", "Pin Down", "Ranged Trip"],
  weaponTag: ["Electrocute", "Burn", "Freeze", "Howl", "Suffer", "Poison", "Occluded", "Occlusive", "Stun", "Wound", "Numb", "Drain",
    "Warp", "Dreamridden", "Mercurial Breakdown", "Confusing", "Stagger", "Broken Bone", "Blinding Agony", "Searing", "Puppet",
    "Insidious", "Feed the Beast", "Skewer", "Fragmented", "Leech", "Improved Shove"],
  investigation: ["Extra Evidence", "Question and Answer", "Unexpected Lead", "Perfect Specimen"],
  influence: ["Deepen Bond", "Encourage or Prevent Thought", "Imprint", "Persuade", "Shift Attitude", "Doubts Banished", "Inspirational Speech", "Self-Doubt"],
  integrity: ["Resist", "Cruel Intentions"],
  crafting: ["Multi-Craft", "Efficient Process", "Quick Fix", "Imbue Magic", "Exceptional", "Legendary", "Meticulously Planned", "Multi-Purpose", "Duplicate", "Jade Store"],
  teamwork: ["Set-Up", "Combo-Attack", "Working Smarter", "Transfer Soul", "Loan Magic", "Mingle Soul"]
};
const KNOWN_BY_NAME = new Map(Object.entries(KNOWN).flatMap(([k, names]) => names.map(n => [n.toLowerCase(), k])));

/** Where each shared list belongs. */
const SECTION_TYPE = {
  general: "universal", teamwork: "universal", universalCombat: "combat", defense: "combat", closeCombat: "combat", ranged: "combat",
  weaponTag: "combat", maneuver: "combat", movement: "combat", influence: "social", integrity: "social",
  investigation: "investigation", crafting: "crafting"
};

const CATEGORY_SECTION = { general: "general", defense: "defense", closeCombat: "closeCombat", ranged: "ranged", influence: "influence", integrity: "integrity", maneuver: "maneuver" };

/** The list a Trick was printed in, as the importer notes it at the top of the description: "<p><em>Melee Tricks</em></p>". */
export function trickSection(system = {}) {
  const m = String(system.description ?? "").match(/^\s*<p>\s*<em>([^<]{2,60})<\/em>\s*<\/p>/);
  return m ? m[1].trim() : "";
}

/** "Melee Tricks", "Close Combat (Melee) Tricks", "Combat" → a shared list, or null for a book's own. */
function sharedSection(title) {
  const t = title.toLowerCase();
  if ( /universal combat/.test(t) ) return "universalCombat";
  if ( /general|universal/.test(t) ) return "general";
  if ( /teamwork/.test(t) ) return "teamwork";
  if ( /^combat( tricks)?$/.test(t) ) return "universalCombat";
  if ( /defen[sc]e/.test(t) ) return "defense";
  if ( /melee|close combat/.test(t) ) return "closeCombat";
  if ( /ranged/.test(t) ) return "ranged";
  if ( /weapon tag/.test(t) ) return "weaponTag";
  if ( /^movement/.test(t) ) return "movement";
  if ( /maneuver/.test(t) ) return "maneuver";
  if ( /influence|social/.test(t) ) return "influence";
  if ( /integrity/.test(t) ) return "integrity";
  if ( /investigation/.test(t) ) return "investigation";
  if ( /crafting/.test(t) ) return "crafting";
  return null;
}

/** A book's own list: which kind it is. */
function bookListType(title) {
  const t = title.toLowerCase();
  if ( /magic|sorcery|spell|curse dice|miracle|esper/.test(t) ) return "magic";
  if ( /vehicle|chase|space/.test(t) ) return "vehicle";
  if ( /\bmoves?\b/.test(t) ) return "wrestling";
  if ( /rig combat|attack|assess|reinforce|combat/.test(t) ) return "combat";
  return "other";
}

/**
 * The kind of a Trick and the list within that kind.
 * @param {string} name
 * @param {object} system   The Trick's system data: category, requires, description.
 * @returns {{type: string, section: string}}  section is a key of the shared lists or a book's own title ("" for none).
 */
export function classifyTrick(name, system = {}) {
  const requires = String(system.requires ?? "").trim();
  const printed = trickSection(system);
  const summoned = requires.match(/^Summoned:\s*(.+)$/i);
  if ( summoned ) return { type: "magic", section: printed || `${summoned[1].trim()}’s Magic` };
  if ( /^Has:/i.test(requires) ) {
    // A shared Trick that needs something first (Disengage needs Grappled; Wound, a Wounding weapon) stays with its list.
    const known = KNOWN_BY_NAME.get(String(name).replace(/\s*\([^()]*\)\s*$/, "").trim().toLowerCase());
    return known ? { type: SECTION_TYPE[known] ?? "other", section: known } : { type: "granted", section: "" };
  }
  const category = system.category ?? "other";
  if ( category === "largeScale" ) return { type: "largeScale", section: "" };
  if ( category === "move" ) return { type: "wrestling", section: printed };
  if ( printed && !/^tricks?$/i.test(printed) ) {
    const shared = sharedSection(printed);
    // A teamwork Trick that is an attack (Combo-Attack) is bought in a fight.
    if ( (shared === "teamwork") && /attack|strike/i.test(name) ) return { type: "combat", section: shared };
    if ( shared ) return { type: SECTION_TYPE[shared] ?? "other", section: shared };
    return { type: bookListType(printed), section: printed };
  }
  if ( CATEGORY_SECTION[category] ) return { type: SECTION_TYPE[CATEGORY_SECTION[category]], section: CATEGORY_SECTION[category] };
  if ( category === "spell" ) return { type: "magic", section: "" };
  const known = KNOWN_BY_NAME.get(String(name).replace(/\s*\([^()]*\)\s*$/, "").trim().toLowerCase());
  if ( known === "teamwork" && /attack|strike/i.test(name) ) return { type: "combat", section: known };
  if ( known ) return { type: SECTION_TYPE[known] ?? "other", section: known };
  return { type: "other", section: "" };
}

/** Translate when Foundry is there, with the English words as a fallback. */
function loc(key, fallback) {
  const i18n = globalThis.game?.i18n;
  return (i18n?.has?.(key) ? i18n.localize(key) : fallback);
}

export const trickTypeLabel = type => loc(`SPU.TrickType.${type}`, TYPE_LABELS[type] ?? TYPE_LABELS.other);

/** A list's name for showing: the shared lists by their own name, a book's list as it is printed. */
export function trickSectionLabel(section, type) {
  if ( !section ) return "";
  if ( SECTION_LABELS[section] ) return loc(`SPU.TrickSection.${section}`, SECTION_LABELS[section]);
  // The kind already says it: no "Investigation" folder inside "Investigation Tricks".
  if ( (section === type) || (SECTION_TYPE[section] && (SECTION_TYPE[section] === section)) ) return "";
  return section;
}

/** The folders an imported Trick goes in, below "Tricks": ["Combat Tricks", "Defense"]. */
export function trickFolder(name, system) {
  const { type, section } = classifyTrick(name, system);
  return [trickTypeLabel(type), trickSectionLabel(section, type)].filter(Boolean);
}

/**
 * What a Trick costs, from its printed cost: "2 hits" is fixed; "1–3 hits", "2+ hits", "variable hits",
 * "X hits" and "1 hit quarry, 2 hits hunter" are chosen when bought. "0 hits" and "free" cost nothing.
 * @returns {{min: number, max: number|null, variable: boolean}}
 */
export function trickCostRange(text) {
  const t = String(text ?? "").trim().toLowerCase();
  if ( !t ) return { min: 1, max: null, variable: true };
  if ( /^free\b/.test(t) ) return { min: 0, max: 0, variable: false };
  const numbers = [...t.matchAll(/\d+/g)].map(m => Number(m[0]));
  if ( /variable|\bx\b/.test(t) || !numbers.length ) return { min: Math.max(1, numbers[0] ?? 1), max: null, variable: true };
  const range = t.match(/(\d+)\s*[-–—]\s*(\d+)/);
  if ( range ) return { min: Number(range[1]), max: Math.max(Number(range[1]), Number(range[2])), variable: true };
  if ( /\d\s*\+/.test(t) ) return { min: numbers[0], max: null, variable: true };
  const distinct = [...new Set(numbers)];
  if ( distinct.length > 1 ) return { min: Math.min(...distinct), max: Math.max(...distinct), variable: true };
  return { min: numbers[0], max: numbers[0], variable: false };
}

/**
 * The hits to put in the cost box when a Trick is picked: a fixed cost as printed; a cost chosen when bought
 * starts at 1 (or the least the Trick allows) for the player to raise.
 */
export function trickStartCost(text) {
  const r = trickCostRange(text);
  return r.variable ? Math.max(1, r.min) : r.min;
}
