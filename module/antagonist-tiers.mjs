/**
 * The tiers of Storyguide character each Storypath Ultra game prints, weakest first, and how to scale an
 * antagonist from one tier to another. Numbers only, as each book's template lists them; ranges are [min, max].
 * `qualities` and `powers` are how many of each a tier should have (null when the book gives no figure).
 *
 * Pure JavaScript, so it can be tested outside Foundry.
 */

const t = (key, label, [primary, secondary, desperation], enhancement, defense, integrity, injuries, armor, qualities = null, powers = null) =>
  ({ key, label, primary, secondary, desperation, enhancement, defense, integrity, injuries, armor, qualities, powers });

export const ANTAGONIST_TIERS = {
  // Core Manual p.56–57.
  core: [
    t("grunt", "Grunt", [6, 4, 3], 0, [1, 1], [1, 1], [1, 1], [0, 0]),
    t("professional", "Professional", [8, 6, 4], 1, [1, 1], [1, 1], [4, 6], [0, 3]),
    t("villain", "Villain", [10, 8, 5], 3, [1, 2], [1, 2], [7, 9], [0, 3]),
    t("nemesis", "Nemesis", [12, 10, 6], 5, [1, 3], [1, 3], [10, 12], [0, 3])
  ],
  // At the Gates p.249–250.
  atg: [
    t("grunt", "Grunt", [6, 4, 3], 0, [1, 1], [1, 1], [1, 1], [0, 0]),
    t("adept", "Adept", [8, 6, 4], 1, [1, 1], [1, 1], [5, 7], [0, 3]),
    t("elite", "Elite", [10, 8, 5], 3, [1, 2], [1, 2], [8, 10], [0, 3]),
    t("archon", "Archon", [12, 10, 6], 5, [1, 3], [1, 3], [11, 13], [0, 3])
  ],
  // Curseborne p.338–339.
  curseborne: [
    t("shiver", "Shiver", [6, 4, 3], 0, [1, 1], [1, 1], [1, 1], [0, 0], [0, 3], [0, 3]),
    t("fright", "Fright", [8, 6, 4], 1, [1, 1], [1, 1], [4, 4], [0, 3], [1, 4], [1, 4]),
    t("terror", "Terror", [10, 8, 5], 2, [2, 2], [2, 2], [7, 7], [1, 3], [1, 5], [1, 5]),
    t("nightmare", "Nightmare", [12, 10, 6], 3, [3, 3], [3, 3], [10, 10], [0, 3], [1, 6], [1, 6])
  ],
  // The World Below p.319–320.
  twb: [
    t("pest", "Pest", [6, 4, 3], 0, [1, 1], [1, 1], [1, 1], [0, 0], [0, 5], [0, 3]),
    t("blight", "Blight", [8, 6, 4], 1, [2, 2], [1, 1], [4, 4], [0, 0], [1, 7], [1, 5]),
    t("scourge", "Scourge", [10, 8, 5], 2, [3, 3], [2, 2], [7, 7], [1, 1], [1, 9], [1, 7]),
    t("horror", "Horror", [12, 10, 6], 3, [3, 3], [3, 3], [10, 10], [2, 2], [1, 11], [1, 9])
  ],
  // Steam Wars (draft) p.233–235: three kinds of Storyguide character, no powers.
  sw: [
    t("nonCombatant", "Non-Combatant", [5, 3, 2], 0, [1, 1], [1, 1], [1, 1], [0, 0], [0, 0], null),
    t("generalist", "Generalist", [6, 4, 3], 0, [1, 1], [1, 1], [1, 2], [0, 2], [0, 2], null),
    t("specialist", "Specialist", [8, 6, 4], 1, [1, 3], [1, 3], [4, 6], [0, 3], [1, 3], null)
  ],
  // Jadestorm (draft) p.370–372.
  jadestorm: [
    t("nascent", "Nascent", [6, 4, 3], 0, [1, 1], [1, 1], [1, 1], [0, 0], [0, 5], [0, 3]),
    t("risen", "Risen", [8, 6, 4], 1, [2, 2], [1, 1], [4, 4], [0, 0], [1, 7], [1, 5]),
    t("worthy", "Worthy", [10, 8, 5], 2, [3, 3], [2, 2], [7, 7], [1, 1], [1, 9], [1, 7]),
    t("eternal", "Eternal", [12, 10, 6], 3, [3, 3], [3, 3], [10, 10], [2, 2], [1, 11], [1, 9])
  ],
  // Monster Kingdoms (draft) p.368–370; the Tyrant and Beyond templates print no armor.
  mk: [
    t("scum", "Scum", [6, 4, 3], 0, [1, 1], [1, 1], [1, 1], [0, 0], [0, 5], [0, 3]),
    t("bastard", "Bastard", [8, 6, 4], 1, [2, 2], [1, 1], [4, 4], [0, 0], [1, 7], [1, 5]),
    t("tyrant", "Tyrant", [10, 8, 5], 2, [3, 3], [2, 2], [7, 7], [0, 3], [1, 9], [1, 7]),
    t("beyond", "Beyond", [12, 10, 6], 3, [3, 3], [3, 3], [10, 10], [0, 3], [1, 11], [1, 9])
  ]
};

/** What each game calls an antagonist's powers. */
export const POWER_NAMES = { core: "Powers", atg: "Arts", curseborne: "Dread Powers", twb: "Antitheses", sw: "Powers", jadestorm: "Moves", mk: "Dire Powers" };

export const tiersOf = game => ANTAGONIST_TIERS[game] ?? ANTAGONIST_TIERS.core;

/** Every tier name of every game, longest first, for finding one inside a name or a role. */
const ALL_LABELS = [...new Set(Object.values(ANTAGONIST_TIERS).flat().map(x => x.label))].sort((a, b) => b.length - a.length);

/**
 * The tier an antagonist is at: named in its role ("Scourge", "Elite daemon") or its name ("Cops (Fright)"),
 * in its own game first; failing that, the tier of its game whose Primary Pool is nearest its own.
 * @returns {{index: number, tier: object, named: string|null}}
 */
export function detectTier(game, system = {}, name = "") {
  const tiers = tiersOf(game);
  const words = `${system.role ?? ""} ${name ?? ""}`.toLowerCase();
  const has = label => new RegExp(`(^|[^a-z])${label.toLowerCase().replace(/[-]/g, "[- ]?")}([^a-z]|$)`).test(words);
  let index = tiers.findIndex(x => has(x.label));
  let named = index >= 0 ? tiers[index].label : null;
  if ( index < 0 ) {
    // Another game's tier: the same step on this game's ladder.
    for ( const [g, list] of Object.entries(ANTAGONIST_TIERS) ) {
      if ( g === game ) continue;
      const i = list.findIndex(x => has(x.label));
      if ( i >= 0 ) { index = Math.round(i * (tiers.length - 1) / Math.max(1, list.length - 1)); named = list[i].label; break; }
    }
  }
  if ( index < 0 ) {
    const p = Number(system.pools?.primary?.value ?? 0);
    index = tiers.reduce((best, x, i) => (Math.abs(x.primary - p) < Math.abs(tiers[best].primary - p) ? i : best), 0);
  }
  return { index, tier: tiers[index], named };
}


/**
 * Scale an antagonist's traits from one tier to another: pools move by the difference between the two
 * templates; Defense, Integrity, injuries and armor move by the difference between the templates' ranges and
 * land inside the new range. Returns only the changed system fields, ready for an update.
 * @param {object} system  The antagonist's system data.
 * @param {object} from    The tier it is at.
 * @param {object} to      The tier it goes to.
 */
export function scaleTraits(system, from, to) {
  const out = {};
  const pool = k => Math.max(1, Number(system.pools?.[k]?.value ?? from[k]) + (to[k] - from[k]));
  for ( const k of ["primary", "secondary", "desperation"] ) out[`pools.${k}.value`] = pool(k);
  // Inside the old range, keep the same place in the new one; above or below it (natural armor, a sturdier
  // beast than its template), keep the same distance from the new range.
  const shift = (value, [a0, a1], [b0, b1], min = 0) => {
    const v = Number(value ?? a0);
    let n;
    if ( v > a1 ) n = b1 + (v - a1);
    else if ( v < a0 ) n = b0 - (a0 - v);
    else n = (a1 === a0) ? Math.round((b0 + b1) / 2) : Math.round(b0 + ((v - a0) / (a1 - a0)) * (b1 - b0));
    return Math.max(min, n);
  };
  out["defense.value"] = shift(system.defense?.value, from.defense, to.defense, 1);
  out["integrity.value"] = shift(system.integrity?.value, from.integrity, to.integrity, 1);
  out["injuries.max"] = shift(system.injuries?.max, from.injuries, to.injuries, 1);
  out["armor.max"] = shift(system.armor?.max, from.armor, to.armor, 0);
  out["injuries.value"] = Math.min(Number(system.injuries?.value ?? 0), out["injuries.max"]);
  out["armor.value"] = Math.min(Number(system.armor?.value ?? 0), out["armor.max"]);
  // A printed Initiative pool moves with the Desperation Pool it usually equals.
  if ( (system.initiativePool !== null) && (system.initiativePool !== undefined) && (system.initiativePool !== "") ) {
    out.initiativePool = Math.max(0, Number(system.initiativePool) + (to.desperation - from.desperation));
  }
  return out;
}

/** The traits of a fresh antagonist at a tier: the template's numbers, the low end of each range. */
export function tierTraits(tier) {
  return {
    "pools.primary.value": tier.primary, "pools.secondary.value": tier.secondary, "pools.desperation.value": tier.desperation,
    "defense.value": tier.defense[0], "integrity.value": tier.integrity[0], "injuries.max": tier.injuries[0], "injuries.value": 0,
    "armor.max": tier.armor[0], "armor.value": 0, initiativePool: null
  };
}

/** Put the new tier's name where the old one was: "Cops (Fright)" → "Cops (Terror)"; a role of "Blight" → "Scourge". */
export function retier(text, fromLabel, toLabel) {
  const s = String(text ?? "");
  if ( !fromLabel ) return s;
  const re = new RegExp(`(^|[^A-Za-z])${fromLabel.replace(/[-]/g, "[- ]?")}(?=[^A-Za-z]|$)`, "i");
  return re.test(s) ? s.replace(re, (m, pre) => `${pre}${toLabel}`) : s;
}

/** Which game a compendium or an item's source belongs to, from its title or the book it names. */
export function rulesetOf(...texts) {
  const s = texts.filter(Boolean).join(" ").toLowerCase();
  if ( /at the gates|\batg\b/.test(s) ) return "atg";
  if ( /curseborne/.test(s) ) return "curseborne";
  if ( /world below|\btwb\b/.test(s) ) return "twb";
  if ( /steam wars/.test(s) ) return "sw";
  if ( /jadestorm/.test(s) ) return "jadestorm";
  if ( /monster kingdoms/.test(s) ) return "mk";
  if ( /storypath|core|tasty bit/.test(s) ) return "core";
  return "";
}

/**
 * Read Enhancements written as text into a list: "+2 to Close Combat", "+1 (Stealth), +2 (Fight)",
 * "Close Combat +2; Stealth +1". A bare "+3" is one Enhancement for every action.
 * @returns {{value: number, actions: string}[]}
 */
export function parseEnhancements(text) {
  const out = [];
  for ( const raw of String(text ?? "").split(/[;\n]|,(?![^()]*\))/) ) {
    const part = raw.trim();
    if ( !part ) continue;
    const m = part.match(/^\+?\s*(\d+)\s*(?:to|on|for|with|in)?\s*(.*)$/i) ?? part.match(/^(.*?)\s*\+\s*(\d+)\s*$/);
    // A piece with no number goes with the one before it: "+1 to Hunt, Stealth".
    if ( !m ) { if ( out.length ) out.at(-1).actions = [out.at(-1).actions, part].filter(Boolean).join(", "); continue; }
    const [value, actions] = /^\+?\s*\d/.test(part) ? [Number(m[1]), m[2]] : [Number(m[2]), m[1]];
    out.push({ value, actions: actions.replace(/^\(|\)$/g, "").replace(/^(all )?actions?$/i, "").trim() });
  }
  return out;
}

/** Write a list of Enhancements back as one line: "+2 Close Combat; +1 Stealth". */
export function enhancementText(list = []) {
  return list.filter(e => e.value > 0).map(e => `+${e.value}${e.actions ? ` ${e.actions}` : ""}`).join("; ");
}
