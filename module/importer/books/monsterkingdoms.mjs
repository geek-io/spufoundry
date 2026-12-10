/**
 * Monster Kingdoms, read from its draft manuscript: the parts of a Kingdom Path (kingdom, heritage, house, doctrine),
 * Mantle and Dusk Paths, Edges, sceptres, crowns, status and area effects, tags, Monstrous Qualities, Dire Powers,
 * the antagonists of the thirteen kingdoms and every Trick.
 */
import { readManuscript } from "./manuscript.mjs";

export const BOOK = "Monster Kingdoms";
const closes = /^(Skills|Major Path Attributes|Minor Path Attributes):/i;
const HERITAGE = /^(Dwarf|Dragonkin|Elementor|Elf|Feyborn|Fiend|Forlorn|Goblinoid|Human|Orc|Shapeshifter|Vampire|Wraith)$/i;
const MANTLES = /^(No Requirements|Cultist|Executioner|Gauntlet|Goldsman|Harlequin|Magus|Marauder|Mentalist|Rootwinder)$/i;

/** A house belongs to the heritage printed above it. */
const heritageOrHouse = () => { let heritage = ""; return e => (HERITAGE.test(e.name) ? ((heritage = e.name), "Kingdom: Heritage") : `Kingdom: House (${heritage})`); };

const SECTIONS = [
  { kind: "path", label: "Kingdoms", begin: /^kingdom$/i, after: /^chapter two/i, until: /^heritage and house$/i, category: "Kingdom: Realm" },
  { kind: "path", label: "Heritages and houses", begin: /^heritage and house$/i, until: /^doctrines$/i, category: heritageOrHouse() },
  { kind: "path", label: "Doctrines", begin: /^doctrines$/i, until: /^mantles$/i, category: "Kingdom: Doctrine" },
  { kind: "path", label: "Mantles", begin: /^mantles$/i, until: /^dusk$/i, merge: true, closes, category: "Mantle" },
  { kind: "path", label: "Dusk Paths", begin: /^dusk$/i, after: /^mantles$/i, until: /^character creation$/i, merge: true, closes, category: "Dusk" },
  { kind: "status", label: "Status effects", begin: /^status effects$/i, until: /^action sequences$/i },
  { kind: "area", label: "Area effects", begin: /^areas and area effects$/i, until: /^range bands/i },
  { kind: "tag", tag: "armor", label: "Armor tags", begin: /^armor tags$/i, until: /^tools$/i },
  { kind: "tag", tag: "gear", label: "Tool tags", begin: /^tool tags$/i, until: /^weapons$/i },
  { kind: "tag", tag: "weapon", label: "Weapon tags", begin: /^weapon tags$/i, until: /^(misbegotten|example armor)$/i },
  { kind: "edge", label: "Edges", begin: /^edges$/i, after: /^chapter four/i, until: /^sceptres$/i, groups: /^(Mental|Physical|Social)$/i, dotted: true },
  { kind: "spell", label: "Sceptres", begin: /^system: sceptre wielding$/i, until: /^crowns$/i, groups: MANTLES, pillar: "Sceptre", block: e => e.group,
    needs: /^Sceptre Pool:/i, map: { "Sceptre Pool": "pool", "Sceptre Tricks": "tricks" } },
  { kind: "spell", label: "Crowns", begin: /^acquisitor crowns$/i, keepTitle: true, until: /^defiance$/i, groups: /^(.+) Crowns$/i, pillar: "Crown", block: e => e.group,
    needs: /^Mastery:/i, fold: /^tricks$/i, map: { "Mastery": "prerequisites" } },
  { kind: "antagonist", label: "Antagonist templates", begin: /^bestiary of the monster kingdoms$/i, until: /^monstrous qualities$/i },
  { kind: "quality", label: "Monstrous Qualities", begin: /^monstrous qualities$/i, until: /^dire powers$/i },
  { kind: "power", label: "Dire Powers", begin: /^dire powers$/i, until: /^antagonists$/i, suite: "Dire Power" },
  // A creature's name stands above a line of italics saying where it is found, or above a quotation.
  { kind: "antagonist", label: "Antagonists", begin: /^antagonists$/i, after: /^dire powers$/i, until: /^appendix i\b/i, skip: /^(kingdom of .+|anywhere in gewinn)$/i, nameIf: (t, ahead) => /^\*/.test(ahead[0] ?? "") || ahead.some(x => /^[—–-] /.test(x)) }
];

export function looksLike(text) {
  return /Monster Kingdoms/.test(text) && /sceptre/i.test(text) && /crownbearer/i.test(text);
}

export const parseMonsterKingdoms = text => readManuscript(text, { name: BOOK, game: "mk", sections: SECTIONS });
