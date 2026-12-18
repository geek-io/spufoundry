import { SPU, choices } from "../config.mjs";

const f = foundry.data.fields;
const int = (label, initial, min = 0, max) => new f.NumberField({ required: true, nullable: false, integer: true, initial, min, label, ...(max === undefined ? {} : { max }) });
const text = (label, hint) => new f.StringField({ required: true, blank: true, initial: "", label, ...(hint ? { hint } : {}) });
const choice = (label, keys, prefix, initial) => new f.StringField({ required: true, initial, choices: choices(keys, prefix), label });
const description = () => new f.HTMLField({ label: "SPU.Item.description" });
/**
 * The Enhancements an item can lend to a roll: "Night Vision +2 — on sight in the dark". Each can be picked in the
 * roll window by clicking it.
 */
export const enhancements = () => new f.ArrayField(new f.SchemaField({
  id: new f.StringField({ required: true, blank: false, initial: () => foundry.utils.randomID(8) }),
  label: text("SPU.Item.enhancement.label"),
  // One source gives at most +3 (Core Manual p.18).
  value: int("SPU.Item.enhancement.value", 1, 1, 3),
  // Only the highest Enhancement counts on a roll, unless one says it stacks (Core Manual p.18).
  stacking: new f.BooleanField({ initial: false, label: "SPU.Item.enhancement.stacking" }),
  hint: text("SPU.Item.enhancement.hint")
}), { label: "SPU.Item.enhancements" });

/**
 * The other items an item needs before a character may take it: the Paths, Edges or powers its prerequisites name,
 * each linked so it can be opened from here. The printed line stays beside it for what is not an item, such as a
 * Skill rating.
 */
export const requires = () => new f.ArrayField(new f.SchemaField({
  uuid: text("SPU.Item.requires"),
  name: text("SPU.Sheet.name"),
  rating: int("SPU.Item.rating", 0, 0, 5)
}), { label: "SPU.Item.requires" });

/** Which book and page the entry comes from. */
const source = () => text("SPU.Item.source", "SPU.Item.sourceHint");

/** A Path: who the character is, where they come from, or what role they play. */
export class PathData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      source: source(),
      // Which game the Path is from. Each game adds its own fields; the item sheet shows only that game's.
      game: new f.StringField({ required: true, initial: "core", choices: Object.fromEntries(Object.entries(SPU.games).map(([k, g]) => [k, g.label])), label: "SPU.Sheet.game" }),
      category: text("SPU.Item.path.category", "SPU.Item.path.categoryHint"),
      major: new f.BooleanField({ initial: false, label: "SPU.Item.path.major" }),
      prerequisites: text("SPU.Item.prerequisites"),
      requires: requires(),
      skills: new f.SetField(new f.StringField({ choices: choices(SPU.skills, "SPU.Skill") }), { label: "SPU.Item.path.skills", hint: "SPU.Item.path.skillsHint" }),
      arenas: text("SPU.Item.path.arenas", "SPU.Item.path.arenasHint"),
      contacts: text("SPU.Item.path.contacts"),
      // At the Gates: the techniques and Art a profession teaches, and the Pillars of magic it opens (p.91).
      techniques: text("SPU.Item.path.techniques", "SPU.Item.path.techniquesHint"),
      art: text("SPU.Item.path.art", "SPU.Item.path.artHint"),
      magic: text("SPU.Item.path.magic", "SPU.Item.path.magicHint"),
      // Curseborne: the spell a Lineage or Family teaches its own (Curseborne p.51).
      secretSpell: text("SPU.Item.path.secretSpell", "SPU.Item.path.secretSpellHint"),
      equipment: text("SPU.Item.path.equipment", "SPU.Item.path.equipmentHint"),
      enhancements: enhancements(),
      description: description()
    };
  }
}

/** Fields only one game uses; the item sheet leaves the others out. */
PathData.GAME_FIELDS = { atg: ["techniques", "art", "magic"], curseborne: ["secretSpell"] };
PathData.hiddenFields = system => Object.entries(PathData.GAME_FIELDS).filter(([line]) => line !== system.game).flatMap(([, keys]) => keys);

export class EdgeData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      source: source(),
      kind: new f.StringField({ required: true, initial: "edge", choices: choices(SPU.edgeKinds, "SPU.EdgeKind"), label: "SPU.Item.edge.kind" }),
      rating: int("SPU.Item.rating", 1, 1, 5),
      prerequisites: text("SPU.Item.prerequisites"),
      requires: requires(),
      enhancements: enhancements(),
      description: description()
    };
  }
}

export class PowerData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      source: source(),
      suite: text("SPU.Item.power.suite"),
      rating: int("SPU.Item.rating", 0, 0),
      cost: text("SPU.Item.power.cost"),
      // Uses per scene, as in "Barrier ×2" (The World Below p.325). 0 means no limit.
      uses: int("SPU.Item.power.uses", 0, 0),
      used: int("SPU.Item.power.used", 0, 0),
      enhancements: enhancements(),
      description: description()
    };
  }
}

export class TrickData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      source: source(),
      category: choice("SPU.Item.trick.category", SPU.trickCategories, "SPU.TrickCategory", "general"),
      cost: text("SPU.Item.trick.cost", "SPU.Item.trick.costHint"),
      requires: text("SPU.Item.trick.requires", "SPU.Item.trick.requiresHint"),
      description: description()
    };
  }
}

export class EquipmentData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      source: source(),
      kind: choice("SPU.Item.equipment.kind", SPU.equipmentKinds, "SPU.EquipmentKind", "gear"),
      equipped: new f.BooleanField({ initial: false, label: "SPU.Item.equipment.equipped" }),
      rank: int("SPU.Item.equipment.rank", 0, 0),
      enhancement: int("SPU.Item.equipment.enhancement", 0, 0, 3),
      armor: int("SPU.Item.equipment.armor", 0, 0),
      tags: text("SPU.Item.equipment.tags", "SPU.Item.equipment.tagsHint"),
      enhancements: enhancements(),
      description: description()
    };
  }
}

/** An antagonist Quality. */
export class QualityData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      source: source(),
      enhancements: enhancements(),
      description: description()
    };
  }
}

export class StatusEffectData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      source: source(),
      category: choice("SPU.Item.statusEffect.category", SPU.statusCategories, "SPU.StatusCategory", "general"),
      enhancements: enhancements(),
      description: description()
    };
  }
}

export class AreaEffectData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      source: source(),
      level: text("SPU.Item.areaEffect.level", "SPU.Item.areaEffect.levelHint"),
      enhancements: enhancements(),
      description: description()
    };
  }
}

/** A tag for a weapon, armor, vehicle, trap or other gear. */
export class TagData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      source: source(),
      kind: choice("SPU.Item.tag.kind", SPU.tagKinds, "SPU.TagKind", "other"),
      description: description()
    };
  }
}

/** A system, template or option that is not one of the other item types. */
export class RuleData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      source: source(),
      category: text("SPU.Item.rule.category"),
      description: description()
    };
  }
}
