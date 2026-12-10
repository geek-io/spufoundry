/** Static configuration for the Storypath Ultra system. Labels are localization keys. */
export const SYSTEM_ID = "spufoundry";

/** Default artwork from game-icons.net (CC BY 3.0). See assets/icons/ATTRIBUTION.md. */
const icon = name => `systems/${SYSTEM_ID}/assets/icons/${name}.svg`;

const ATTRIBUTES = {
  intellect: "mental", cunning: "mental", resolve: "mental",
  might: "physical", dexterity: "physical", stamina: "physical",
  presence: "social", manipulation: "social", composure: "social"
};

const SKILLS = [
  "artistry", "athletics", "closeCombat", "culture", "empathy", "enigmas", "esoterica", "larceny",
  "leadership", "medicine", "persuasion", "pilot", "rangedCombat", "science", "survival", "technology"
];

export const SPU = {
  /** Game lines this system can present. Each later game adds its own entry (and sheet options). */
  games: {
    core: { label: "SPU.Game.core", sheet: null },
    // At the Gates holds at most twice the number of players in the Momentum pool (p.123).
    atg: { label: "SPU.Game.atg", sheet: "AtGCharacterSheet", momentumCap: 2, logo: `systems/${SYSTEM_ID}/assets/book/at-the-gates-logo.webp` },
    curseborne: { label: "SPU.Game.curseborne", sheet: "CurseborneCharacterSheet", logo: `systems/${SYSTEM_ID}/assets/book/curseborne-logo.webp` },
    // The World Below holds at most three times the number of players in the Momentum pool (p.116).
    twb: { label: "SPU.Game.twb", sheet: "TWBCharacterSheet", momentumCap: 3, logo: `systems/${SYSTEM_ID}/assets/book/the-world-below-logo.webp` },
    // Read from draft manuscripts: these three can change before their books are printed.
    sw: { label: "SPU.Game.sw", sheet: "SteamWarsCharacterSheet", draft: true, logo: `systems/${SYSTEM_ID}/assets/book/steam-wars-logo.webp` },
    jadestorm: { label: "SPU.Game.jadestorm", sheet: "JadestormCharacterSheet", draft: true, logo: `systems/${SYSTEM_ID}/assets/book/jadestorm-logo.webp` },
    mk: { label: "SPU.Game.mk", sheet: "MonsterKingdomsCharacterSheet", draft: true, logo: `systems/${SYSTEM_ID}/assets/book/monster-kingdoms-logo.webp` }
  },

  /**
   * The three Paths of each game's characters, and the words on a Path item's Kind that mark it as part of one.
   * A Jadestorm Hook is a bloodline, an origin and a philosophy; a Monster Kingdoms Kingdom is a realm, a heritage,
   * a house and a doctrine.
   */
  linePaths: {
    sw: [["role", /role/i], ["alliance", /alliance/i], ["origin", /origin/i]],
    jadestorm: [["hook", /hook|bloodline|origin|philosophy/i], ["discipline", /discipline/i], ["nether", /nether/i]],
    mk: [["kingdom", /kingdom|realm|heritage|house|doctrine/i], ["mantle", /mantle/i], ["dusk", /dusk/i]]
  },

  /** Steam Wars: the Ruin levels of a steam rig, in the order they fill (draft p.144). */
  ruinLevels: [
    { id: "scraped", boxes: 3 },
    { id: "dented", boxes: 3 },
    { id: "ruptured", boxes: 2 },
    { id: "inoperative", boxes: 1 }
  ],
  /** Jadestorm: what a Sorcery of each tier can cost in Jade, and the Complication it carries (draft p.202). */
  jadeTiers: { gateway: 1, storm: 2, crown: 3 },
  /** Jadestorm: gambles 1 to 3 double on 9s, gambles 4 and 5 on 8s (draft p.223). */
  jadeGambleDouble: [9, 9, 9, 8, 8],

  /** Curseborne: the curse dice an Accursed can hold at each Entanglement (p.245). The book stops at 4. */
  curseDiceLimit: { 1: 5, 2: 7, 3: 7, 4: 9 },
  /** Games whose characters cast spells, for the Game choice on a spell. */
  spellGames: ["atg", "curseborne", "twb", "jadestorm", "mk"],
  /** The World Below: how a Sorcery is used (p.205), and what an Edge-like talent is called. */
  sorceryStyles: ["simple", "supplemental"],
  edgeKinds: ["edge", "thesis", "synthesis"],

  /** At the Gates: Energy per Echelon (p.164) and the three spell cooldowns (p.187). */
  energyPerEchelon: 4,
  spellCooldowns: ["dynamic", "elevated", "iconic"],

  arenas: ["mental", "physical", "social"],
  attributes: ATTRIBUTES,
  skills: SKILLS,

  /** Dice (Core Manual p.17). */
  dice: { faces: 10, target: 8, double: 10, maxEnhancement: 5 },

  /** Player character Injury Levels, in the order they fill (p.45). */
  injuryLevels: [
    { id: "bloodied", boxes: 2 },
    { id: "wounded", boxes: 2 },
    { id: "maimed", boxes: 2 },
    { id: "nearDeath", boxes: 1 }
  ],

  /** Difficulty and Complication ratings (p.19). */
  difficulties: [0, 1, 2, 3, 4, 5],
  complications: [0, 1, 2, 3],

  /** Experience costs for one dot (p.52). */
  advancement: { skill: 3, attribute: 5, contact: 3, edge: 4, power: 5, powerTrait: 5 },

  equipmentKinds: ["weapon", "armor", "gear", "vehicle"],
  trickCategories: ["general", "defense", "closeCombat", "ranged", "integrity", "influence", "spell", "maneuver", "move", "largeScale", "other"],
  statusCategories: ["general", "combat", "social"],
  tagKinds: ["weapon", "armor", "vehicle", "trap", "gear", "other"],

  itemIcons: {
    path: icon("trail"),
    edge: icon("upgrade"),
    power: icon("lightning-arc"),
    trick: icon("juggler"),
    equipment: icon("knapsack"),
    quality: icon("aura"),
    statusEffect: icon("knocked-out-stars"),
    areaEffect: icon("hazard-sign"),
    tag: icon("price-tag"),
    rule: icon("rule-book"),
    technique: icon("sword-brandish"),
    spell: icon("spell-book")
  },
  equipmentIcons: { weapon: icon("crossed-swords"), armor: icon("breastplate"), gear: icon("knapsack"), vehicle: icon("spaceship") },
  actorIcons: { character: icon("cowled"), antagonist: icon("daemon-skull"), settlement: icon("village"), rig: icon("spaceship") },

  /** Artwork taken from the Core Manual. */
  logo: `systems/${SYSTEM_ID}/assets/book/storypath-ultra-logo.png`
};

/** Build a {key: localizationKey} choices object. */
export function choices(keys, prefix) {
  return Object.fromEntries(keys.map(k => [k, `${prefix}.${k}`]));
}
