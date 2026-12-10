/**
 * Trinity Continuum: Steam Wars, read from its draft manuscript: Role, Alliance and Origin Paths, Edges, status and
 * area effects, tags, the Complications and status effects of a steam rig, headcabs, rig classes, crew and rig
 * Qualities, Storyguide characters and every Trick.
 */
import { readManuscript } from "./manuscript.mjs";

export const BOOK = "Trinity Continuum: Steam Wars";
const closes = /^(Skills|Major Path Attributes|Minor Path Attributes):/i;
const RIG_LINES = /^(size|handling|armor|speed|height|crew|booms|legs|boarding party|special rules|armaments?)\b|^\d|\b(guns?|cannons?)\.?$/i;

const SECTIONS = [
  { kind: "path", label: "Roles", begin: /^roles$/i, until: /^alliances$/i, merge: true, closes, category: "Role" },
  { kind: "path", label: "Alliances", begin: /^alliances$/i, until: /^origins$/i, merge: true, closes, category: "Alliance" },
  { kind: "path", label: "Origins", begin: /^origins$/i, after: /^alliances$/i, until: /^edges$/i, category: "Origin" },
  { kind: "edge", label: "Edges", begin: /^edges$/i, after: /^origins$/i, until: /^chapter three/i, groups: /^(Mental|Social|Physical|Luck) Edges$/i, dotted: true },
  { kind: "edge", label: "Coal Affinity", begin: /^new edge: coal affinity$/i, until: /^rig bonds$/i, skip: /^tricks$/i, dotted: true },
  { kind: "status", label: "Status effects", begin: /^status effects$/i, until: /^action sequences$/i },
  { kind: "area", label: "Area effects", begin: /^areas and area effects$/i, until: /^range bands$/i },
  { kind: "tag", tag: "weapon", label: "Weapon tags", begin: /^weapon tags$/i, until: /^armor$/i },
  { kind: "tag", tag: "armor", label: "Armor tags", begin: /^armor tags$/i, until: /^tools$/i },
  { kind: "tag", tag: "gear", label: "Tool tags", begin: /^tools$/i, after: /^armor tags$/i, until: /^equipment list$/i },
  { kind: "area", label: "Rig Complications", begin: /^rig complications$/i, until: /^rig status effects$/i, note: "Rig Complication" },
  { kind: "status", label: "Rig status effects", begin: /^rig status effects$/i, until: /^additional systems$/i, note: "Rig status effect", skip: /^(d10 effect|result)$/i },
  { kind: "area", label: "Rig warfare area effects", begin: /^rig warfare area effects$/i, until: /^rig warfare status effects$/i, note: "Rig warfare" },
  { kind: "status", label: "Rig warfare status effects", begin: /^rig warfare status effects$/i, until: /^repairs and maintenance$/i, note: "Rig warfare" },
  { kind: "gear", label: "Headcabs", begin: /^headcabs$/i, until: /^classes of fighting rig$/i, tags: "Headcab", equipment: "vehicle" },
  { kind: "gear", label: "Rig classes", begin: /^classes of fighting rig$/i, until: /^booms$/i, tags: "Rig Class", equipment: "vehicle", fold: RIG_LINES, also: /^[A-Z][a-z]+ Class$/ },
  { kind: "gear", label: "Prebuilt rigs", begin: /^prebuilt rigs$/i, until: /^other machines$/i, tags: "Prebuilt Rig", equipment: "vehicle", fold: RIG_LINES, loose: true },
  { kind: "gear", label: "Other machines", begin: /^other machines$/i, until: /^chapter five/i, tags: "Machine", equipment: "vehicle", fold: RIG_LINES },
  { kind: "quality", label: "Crew Qualities", begin: /^crew qualities$/i, until: /^battlefield combatants$/i },
  { kind: "quality", label: "Rig Qualities", begin: /^optional rule: rig qualities$/i, until: /^battlefield rigs$/i, note: "Rig Quality" },
  { kind: "antagonist", label: "Storyguide characters", begin: /^chapter six: storyguide characters/i, until: /^storyguide rigs$/i, skip: /^(crew qualities|explaining antagonist pools)$/i },
  { kind: "antagonist", label: "Storyguide rigs", begin: /^battlefield rigs$/i }
];

export function looksLike(text) {
  return /Steam Wars/.test(text) && /steam rig/i.test(text) && /steam dice/i.test(text);
}

export const parseSteamWars = text => readManuscript(text, { name: BOOK, game: "sw", sections: SECTIONS });
