/**
 * What each Skill covers, with the kinds of action each game's book gives as examples and the Attribute it pairs
 * with them. Written in our own words from the Skill chapters: Core Manual pp.26-29, At the Gates pp.126-128,
 * Curseborne pp.183-186, The World Below pp.119-121, and the drafts of Steam Wars (pp.91-94), Jadestorm
 * (pp.113-116) and Monster Kingdoms (pp.134-137). A game lists only what it changes from the Core Manual.
 */

import { SPU } from "./config.mjs";

/** @typedef {{about?: string, uses?: Array<[string, string]>}} SkillNote  Each use: [what it is for, attribute key]. */

/** @type {Record<string, SkillNote>} */
const CORE = {
  artistry: {
    about: "Making art and performing for others.",
    uses: [
      ["Win over an audience with a performance or a piece of work", "presence"],
      ["Recall the history of music, theatre, writers and poets", "intellect"],
      ["Identify an obscure piece, date it, or spot a fake", "cunning"]
    ]
  },
  athletics: {
    about: "Running, jumping, tumbling and other feats of the body.",
    uses: [
      ["Feats of force: leaping, sprinting, hurling, shoving", "might"],
      ["Feats of precision: keeping your footing on a ledge, acrobatics, a thrown knife", "dexterity"],
      ["Lasting through hardship: a long ride, a climb, an open-water swim", "stamina"]
    ]
  },
  closeCombat: {
    about: "Fighting at arm's length, bare-handed or with a melee weapon.",
    uses: [
      ["Strike unarmed or with a hand weapon", "might"],
      ["Size up how well someone fights", "intellect"],
      ["Goad a foe into a reckless swing", "manipulation"]
    ]
  },
  culture: {
    about: "Knowing how a community lives: reading other cultures and fitting in.",
    uses: [
      ["Recall what matters to a culture, or read its social cues", "intellect"],
      ["Pass as one of the group, seem genuine, switch registers with ease", "manipulation"],
      ["Impress, show off, or argue a point the group respects", "presence"]
    ]
  },
  empathy: {
    about: "Understanding people and dealing well with them in all kinds of company.",
    uses: [
      ["Comfort someone, or support them by hearing them out", "presence"],
      ["Read someone's feelings, notice what they hide, learn about them", "manipulation"],
      ["Keep your head under pressure, or calm a tense group", "composure"]
    ]
  },
  enigmas: {
    about: "Puzzles, codes and hard problems, mathematics included.",
    uses: [
      ["Break a code, solve a puzzle, think through a hard problem", "intellect"],
      ["Set up a distraction, bewilder a foe, lay a trap", "cunning"],
      ["Untangle a complicated social situation", "manipulation"]
    ]
  },
  esoterica: {
    about: "Lore of the strange and hidden, and the sense to use it.",
    uses: [
      ["Research a weird event, occult lore or a conspiracy", "intellect"],
      ["Identify a ritual from what it uses, or tell what sort of creature someone is", "cunning"],
      ["Bluff a believer in conspiracies", "manipulation"]
    ]
  },
  larceny: {
    about: "Sleight of hand, stealth and keeping your deeds unseen.",
    uses: [
      ["Hide yourself or an object, or stay unseen", "cunning"],
      ["Pick a lock, get into a closed place, lift something unnoticed", "dexterity"],
      ["Put on a disguise, or pass as someone else", "manipulation"]
    ]
  },
  leadership: {
    about: "Taking charge and getting people to pull together.",
    uses: [
      ["Command a group, unite people at odds, hold a room's attention", "presence"],
      ["Impose your authority, or show you ought to be in charge", "manipulation"],
      ["Work out who holds power in a group, or solve a knotty social problem", "intellect"]
    ]
  },
  medicine: {
    about: "Medical knowledge and treating injuries.",
    uses: [
      ["First aid and quick patch-ups", "cunning"],
      ["Diagnose an illness, recognise a rare disease, choose the right treatment", "intellect"],
      ["Treat or diagnose yourself", "composure"]
    ]
  },
  persuasion: {
    about: "Getting other people to act.",
    uses: [
      ["Make a strong case, by reason or by feeling", "presence"],
      ["Lie, seduce, or trick someone", "manipulation"],
      ["Intimidate with your physical presence", "might"]
    ]
  },
  pilot: {
    about: "Handling animals and vehicles, and long journeys by any means.",
    uses: [
      ["Pull off a stunt, or steer safely through danger", "dexterity"],
      ["Handle a boat or a starship, read a hard map, work out an unfamiliar vehicle", "intellect"],
      ["Win a race, find your way somewhere strange, keep a tired mount going", "resolve"]
    ]
  },
  rangedCombat: {
    about: "Weapons that strike at a distance.",
    uses: [
      ["Fire a pistol", "dexterity"],
      ["Throw a weapon", "might"],
      ["Size up what an enemy can do", "intellect"]
    ]
  },
  science: {
    about: "The sciences and other orderly ways of finding things out, magical laws among them.",
    uses: [
      ["Run an experiment, devise a method, study a new substance", "intellect"],
      ["Recall what goes into a formula, spot a principle, guess what an odd experiment is for", "cunning"],
      ["Impress with your learning, talk shop with scholars, explain a formula to a layperson", "presence"]
    ]
  },
  survival: {
    about: "Living off the wild: foraging, staying alive far from people, dealing with dangerous animals.",
    uses: [
      ["Track, cover your trail, forage, keep hidden from animals", "cunning"],
      ["Keep yourself and others alive in a harsh place, resist poison, push on while hurt", "stamina"],
      ["Learn the lie of the land, stay on course, follow a trail, find something remote", "intellect"]
    ]
  },
  technology: {
    about: "Hands-on work with complex machines, whether science or magic drives them.",
    uses: [
      ["Understand or run a device you have never used", "intellect"],
      ["Fix or build a machine or a part", "dexterity"],
      ["Improvise a fix or a build without the right tools or parts", "cunning"]
    ]
  }
};

/** A use replaced by position: [index, text, attribute]. */
const swap = (key, ...changes) => {
  const uses = CORE[key].uses.map(u => [...u]);
  for ( const [i, text, attr] of changes ) uses[i] = [text, attr ?? uses[i][1]];
  return uses;
};

/** What each game changes. */
const GAMES = {
  core: {},

  atg: {
    athletics: { uses: swap("athletics", [1, "Feats of precision: keeping your footing on a ledge, acrobatics, graceful dancing"]) },
    esoterica: {
      about: "Lore of magic, the Soul and other strange things, and the sense to use it.",
      uses: swap("esoterica",
        [1, "Identify a spell, study Void taint, or recognise a ritual from its parts"],
        [2, "Unleash a magical attack on a foe", "dexterity"])
    },
    pilot: {
      about: "Handling beasts of burden and insect mounts, and long journeys by any means.",
      uses: [
        ["Pull off a stunt, or guide a mount safely through danger", "dexterity"],
        ["Sail a boat, fly an airship, work out an unfamiliar vehicle", "intellect"],
        ["Win a race, find a way through strange country, plot a course from the saddle, keep a tired mount going", "resolve"]
      ]
    },
    rangedCombat: { uses: swap("rangedCombat", [0, "Shoot a bow"]) },
    science: {
      about: "The sciences, from alchemy to geology, and the scientific method.",
      uses: [
        ["Run an experiment, devise a method, study ancient relics", "intellect"],
        ["Recall what goes into a potion, spot a principle, guess what an odd experiment is for", "cunning"],
        ["Impress with your learning, talk with researchers, explain the Soul to a layperson", "presence"]
      ]
    },
    survival: { about: "Living off the wild: foraging, staying alive far from people, dealing with dangerous creatures." }
  },

  curseborne: {
    esoterica: {
      uses: swap("esoterica",
        [1, "Identify a ritual from what it uses, or tell what kind of supernatural creature someone is"],
        [2, "Talk a cultist into doing what you want"])
    },
    pilot: { uses: swap("pilot", [1, "Handle a boat or fly a plane, read a hard map, work out an unfamiliar vehicle"]) },
    rangedCombat: { uses: swap("rangedCombat", [0, "Shoot a pistol"]) },
    science: { uses: swap("science", [2, "Impress with your learning, talk shop with scientists, explain an experiment to a layperson"]) }
  },

  twb: {
    athletics: { uses: swap("athletics", [2, "Lasting through hardship: the long trek between rifts, a climb, a fall"]) },
    esoterica: {
      about: "Lore of Kaos and other strange things, and the sense to use it.",
      uses: swap("esoterica",
        [1, "Recognise an occult symbol, identify a ritual from its parts, or name a Kaos spell"],
        [2, "Perform an occult ritual, build a conspiracy, or hold out against a Kaos spell", "resolve"])
    },
    leadership: { uses: swap("leadership", [0, "Command a group, bring a divided community together, hold a room's attention"]) },
    pilot: {
      about: "Handling beasts of burden and insect mounts, and long journeys by any means.",
      uses: [
        ["Pull off a stunt, or guide a mount safely through danger", "dexterity"],
        ["Handle a boat or a complex vehicle, or work out one you have never seen", "intellect"],
        ["Win a race, find a way through strange country, plot a course from the saddle, keep a tired mount going", "resolve"]
      ]
    },
    rangedCombat: { uses: swap("rangedCombat", [0, "Shoot a bow"]) },
    science: {
      about: "The sciences, from alchemy to geology, and the scientific method.",
      uses: [
        ["Run an experiment, research a discovery, study something Kaos did not cause", "intellect"],
        ["Recall what goes into an alchemical reagent, spot a principle, guess what an odd experiment is for", "cunning"],
        ["Impress with your learning, talk shop with scientists, explain an experiment to a layperson", "presence"]
      ]
    },
    survival: { uses: swap("survival", [2, "Learn the lie of the land, stay on course, use a map, find something remote"]) },
    technology: { about: "Hands-on work with complex tools and relics." }
  },

  sw: {
    enigmas: { uses: swap("enigmas", [0, "Break a code, solve a puzzle, or work out a steam rig's firing solution"]) },
    esoterica: {
      about: "Hidden knowledge: how condensed coal behaves, and the faiths and political intrigues of the world.",
      uses: [
        ["Research how condensed coal works", "intellect"],
        ["Recognise a religious rite", "cunning"],
        ["Bluff a foreign spy into thinking you are in on the plot", "manipulation"]
      ]
    },
    leadership: {
      uses: swap("leadership",
        [0, "Command a steam rig's crew, unite people at odds, hold a room's attention"],
        [2, "Work out who holds power in a crew, or solve a knotty social problem"])
    },
    pilot: {
      about: "Driving steam rigs and other vehicles, riding animals, long journeys.",
      uses: swap("pilot", [1, "Pilot a steam rig, or work out an unfamiliar vehicle"])
    },
    science: {
      about: "The sciences, engineering among them, and drawing power from condensed coal. What coal itself is like belongs to Esoterica.",
      uses: swap("science",
        [1, "Recall what goes into a chemical solution, spot a principle, guess what an odd experiment is for"],
        [2, "Impress with your learning, talk shop with scientists, explain how a rig works to a layperson"])
    },
    survival: { uses: swap("survival", [2, "Learn the lie of the land, stay on course, use a map, find something remote"]) },
    technology: {
      about: "Hands-on work with complex machines such as steam rigs.",
      uses: swap("technology",
        [0, "Understand a device, or run a steam rig you have never used"],
        [1, "Fix a broken rig limb, repair a part, build a machine"])
    }
  },

  jadestorm: {
    culture: { uses: swap("culture", [1, "Pass as one of the group, seem genuine, or explain something so another person understands it"]) },
    esoterica: { uses: swap("esoterica", [2, "Bluff a fanatical cultist"]) },
    pilot: {
      about: "Handling beasts of burden and mounts, and long journeys by any means.",
      uses: swap("pilot", [1, "Handle a boat, read a hard map, work out an unfamiliar vehicle"])
    },
    rangedCombat: { uses: swap("rangedCombat", [0, "Shoot a bow"]) },
    science: {
      uses: [
        ["Run an experiment, devise a method, study a new magical phenomenon", "intellect"],
        ["Recall what goes into an alchemical reagent, spot a principle, guess what an odd experiment is for", "cunning"],
        ["Impress with your learning, talk shop with mystics, explain a magical formula to a layperson", "presence"]
      ]
    },
    technology: { about: "Hands-on work with complex tools and sceptres." }
  }
};
// Monster Kingdoms gives the same examples as Jadestorm.
GAMES.mk = GAMES.jadestorm;

/**
 * The tooltip for a Skill in a game: what it covers, then its example uses, each with its Attribute.
 * @param {string} skill  A key of SPU.skills
 * @param {string} gameKey  A key of SPU.games
 * @returns {string} HTML
 */
export function skillTooltip(skill, gameKey) {
  const base = CORE[skill];
  if ( !base ) return "";
  const own = GAMES[gameKey]?.[skill] ?? {};
  const note = { about: own.about ?? base.about, uses: own.uses ?? base.uses };
  const loc = k => game.i18n.localize(k);
  const esc = s => foundry.utils.escapeHTML ? foundry.utils.escapeHTML(s) : String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" })[c]);
  const gameLabel = loc(SPU.games[gameKey]?.label ?? "SPU.Game.core");
  const uses = note.uses.map(([text, attr]) => `<li>${esc(text)} <em>(+ ${esc(loc(`SPU.Attribute.${attr}`))})</em></li>`).join("");
  return `<div class="spu-skill-tip"><strong>${esc(loc(`SPU.Skill.${skill}`))}</strong> <small>${esc(gameLabel)}</small>`
    + `<p>${esc(note.about)}</p><ul>${uses}</ul></div>`;
}

/**
 * What each Attribute measures, in our own words from the Core Manual (p.30). Every game uses the same nine; what
 * changes from game to game is which Skill actions call on them, and the tooltip lists those from the game's notes.
 */
const ATTRIBUTES = {
  intellect: ["Reasoning, memory and raw brainpower.", "Recall a fact, work out a trajectory, see how to repair a machine, read an old language."],
  cunning: ["Quick thinking: speed of mind over depth.", "Spot what is hidden, read a political situation, solve a riddle, give first aid, shake off pursuit."],
  resolve: ["Strength of will and the staying power of the mind.", "Study evidence, comb an archive, follow tracks, hold out against persuasion, keep focus under pressure."],
  might: ["Raw strength and physical force.", "Lift or throw something heavy, intimidate, land a punch or a sword blow, climb."],
  dexterity: ["Coordination, fine control and aim.", "Leap a gap, pick a lock, keep your balance, shoot, build something delicate."],
  stamina: ["Endurance, and resistance to pain, injury and illness.", "Run a long way, fight on while hurt, recover faster, resist disease or poison."],
  presence: ["Force of personality: convincing and commanding others.", "Give orders, sway someone, inspire a crowd, interrogate, perform, train an animal."],
  manipulation: ["Subtle social skill: reading people and steering them.", "Manage people, lie well, palm an object, catch social cues, seduce."],
  composure: ["Poise: staying unshaken by what others do.", "Keep cool under questioning, stand firm, stay calm in an emergency, cut through red tape, notice a lie."]
};

/**
 * The tooltip for an Attribute in a game: what it measures, what it is used for, and the Skill actions this game's
 * book pairs with it.
 * @param {string} attribute  A key of SPU.attributes
 * @param {string} gameKey    A key of SPU.games
 * @returns {string} HTML
 */
export function attributeTooltip(attribute, gameKey) {
  const note = ATTRIBUTES[attribute];
  if ( !note ) return "";
  const loc = k => game.i18n.localize(k);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" })[c]);
  const pairs = [];
  for ( const skill of SPU.skills ) {
    const uses = GAMES[gameKey]?.[skill]?.uses ?? CORE[skill]?.uses ?? [];
    for ( const [text, attr] of uses ) if ( attr === attribute ) pairs.push(`<li><em>${esc(loc(`SPU.Skill.${skill}`))}:</em> ${esc(text)}</li>`);
  }
  const gameLabel = loc(SPU.games[gameKey]?.label ?? "SPU.Game.core");
  return `<div class="spu-skill-tip"><strong>${esc(loc(`SPU.Attribute.${attribute}`))}</strong> <small>${esc(loc(`SPU.Arena.${SPU.attributes[attribute]}`))} · ${esc(gameLabel)}</small>`
    + `<p>${esc(note[0])}</p><p>${esc(note[1])}</p>${pairs.length ? `<ul>${pairs.join("")}</ul>` : ""}</div>`;
}

/** For tests: every game and Skill the notes cover. */
export const SKILL_NOTE_GAMES = Object.keys(GAMES);
