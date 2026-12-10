/**
 * Jadestorm, read from its draft manuscript: the parts of a Hook Path (bloodline, origin, philosophy), Nether and
 * Discipline Paths, Edges, status and area effects, tags, Sorceries of the three tiers, Chains, antagonist
 * Qualities and Moves, the foes of Eos and every Trick.
 */
import { readManuscript } from "./manuscript.mjs";

export const BOOK = "Jadestorm";
const closes = /^(Skills|Major Path Attributes|Minor Path Attributes):/i;

const SECTIONS = [
  { kind: "path", label: "Bloodlines", begin: /^bloodlines$/i, until: /^origins$/i, category: "Hook: Bloodline" },
  { kind: "path", label: "Origins", begin: /^origins$/i, after: /^bloodlines$/i, until: /^philosophies$/i, category: "Hook: Origin" },
  { kind: "path", label: "Philosophies", begin: /^philosophies$/i, until: /^nether paths$/i, category: "Hook: Philosophy" },
  { kind: "path", label: "Nether Paths", begin: /^nether paths$/i, until: /^discipline paths$/i, merge: true, closes, category: "Nether" },
  { kind: "path", label: "Discipline Paths", begin: /^discipline paths$/i, until: /^chapter three/i, merge: true, closes, category: "Discipline" },
  // "Status Effects" is also the title of a summary early in Chapter Four; the list itself comes after "Conquering Jade".
  { kind: "status", label: "Status effects", begin: /^status effects$/i, after: /^conquering jade$/i, until: /^action sequences$/i },
  { kind: "area", label: "Area effects", begin: /^areas and area effects$/i, until: /^range bands$/i },
  { kind: "tag", tag: "weapon", label: "Weapon tags", begin: /^weapon tags$/i, until: /^armor$/i },
  { kind: "tag", tag: "armor", label: "Armor tags", begin: /^armor tags$/i, until: /^tools$/i },
  { kind: "tag", tag: "gear", label: "Tool tags", begin: /^tool tags$/i, until: /^equipment of eos$/i },
  { kind: "tag", tag: "other", label: "Mundane tags", begin: /^mundane tags$/i, until: /^magical crafting$/i },
  { kind: "tag", tag: "other", label: "Magical tags", begin: /^magical tags$/i, until: /^trap crafting$/i },
  { kind: "edge", label: "Edges", begin: /^edges$/i, after: /^chapter five/i, until: /^the nature of jade$/i, dotted: true },
  { kind: "spell", label: "Sorceries", begin: /^gateway sorceries$/i, keepTitle: true, until: /^chains$/i, groups: /^(Gateway|Storm|Crown) Sorceries$/i,
    needs: /^Sorcery Skill:/i, map: { "Prerequisites": "prerequisites", "Sorcery Skill": "pool", "Difficulty": "difficulty", "Duration": "duration", "Effect": "" } },
  { kind: "spell", label: "Chains", begin: /^chains of the jadebearers$/i, until: /^chapter six/i, pillar: "Chain",
    needs: /^Skill:/i, map: { "Skill": "pool", "Prerequisites": "prerequisites", "Action Type": "", "Difficulty": "difficulty", "Duration": "duration" } },
  { kind: "antagonist", label: "Antagonist templates", begin: /^templates$/i, after: /^chapter eight/i, until: /^wavering and breaking$/i },
  { kind: "quality", label: "Qualities", begin: /^qualities$/i, after: /^chapter eight/i, until: /^moves$/i, skip: /^(gateway|storm|crown) sorcery$/i, merge: false },
  { kind: "power", label: "Moves", begin: /^moves$/i, after: /^chapter eight/i, until: /^principles of encounter design$/i, suite: "Move" },
  { kind: "antagonist", label: "The foes of Eos", begin: /^the myriad foes of eos$/i, until: /^appendix i\b/i }
];

export function looksLike(text) {
  return /Jadestorm/.test(text) && /Jadebearer/.test(text) && /Malefic/.test(text);
}

export const parseJadestorm = text => readManuscript(text, { name: BOOK, game: "jadestorm", sections: SECTIONS });
