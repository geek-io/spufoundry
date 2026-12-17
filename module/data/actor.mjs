import { SPU } from "../config.mjs";

const f = foundry.data.fields;
const int = (initial, min = 0, max) => new f.NumberField({ required: true, nullable: false, integer: true, initial, min, ...(max === undefined ? {} : { max }) });
const text = (initial = "") => new f.StringField({ required: true, blank: true, initial });

/** Player character: Attributes, Skills, Paths, Injury Levels, contacts, bonds and Aspirations. */
export class CharacterData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    const attributes = {};
    for ( const key of Object.keys(SPU.attributes) ) attributes[key] = new f.SchemaField({ value: int(1, 1, 5) });
    const skills = {};
    for ( const key of SPU.skills ) skills[key] = new f.SchemaField({ value: int(0, 0, 5) });

    return {
      // Which Storypath Ultra game this character is built for. It decides the sheet.
      game: new f.StringField({ required: true, blank: false, initial: "core", choices: Object.keys(SPU.games) }),
      concept: text(),
      // At the Gates: the Soul, magic and Path advantages. Unused by other games.
      soul: new f.SchemaField({ echelon: int(1, 1, 5), energy: int(SPU.energyPerEchelon, 0), keystoneUsed: new f.BooleanField({ initial: false }) }),
      magic: new f.SchemaField({ pillar: text(), keystone: text() }),
      // Curseborne: Entanglement, held curse dice, Torments, Damnation, Inheritance and Motifs. Unused by other games.
      curse: new f.SchemaField({ entanglement: int(1, 1, 10), dice: int(1, 0) }),
      torments: new f.SchemaField({ accursed: text(), personal: text() }),
      damnation: new f.HTMLField(),
      inheritance: new f.HTMLField(),
      motifs: text(),
      // Steam Wars: the steam dice in this character's pool this round (draft p.128).
      steam: new f.SchemaField({ dice: int(0, 0, 10) }),
      // Jadestorm: the Jade pool, and the most it can hold; a lost duel lowers that (draft p.193).
      jade: new f.SchemaField({ value: int(1, 0, 5), max: int(5, 0, 5), gambles: int(0, 0, 5) }),
      // Monster Kingdoms: infamy, 1 to 5, raised only by crowns (draft p.170).
      infamy: new f.SchemaField({ value: int(1, 0, 5) }),
      sideJob: text(),
      advancedProfession: text(),
      advantages: new f.HTMLField(),
      attributes: new f.SchemaField(attributes),
      skills: new f.SchemaField(skills),
      defense: new f.SchemaField({ value: int(1, 0) }),
      integrity: new f.SchemaField({ value: int(1, 0) }),
      injuries: new f.SchemaField({ value: int(0, 0) }),
      armor: new f.SchemaField({ value: int(0, 0) }),
      experience: new f.SchemaField({ total: int(0, 0), spent: int(0, 0) }),
      aspirations: new f.SchemaField({ short1: text(), short2: text(), long: text(), party: text() }),
      // The World Below: feats that add 1 Momentum to the party's pool when the character does them.
      generators: new f.ArrayField(new f.SchemaField({ text: text() })),
      contacts: new f.ArrayField(new f.SchemaField({
        name: text(),
        path: text(),
        rating: int(1, 1, 3),
        tags: text(),
        bond: int(1, 0, 5)
      })),
      bonds: new f.ArrayField(new f.SchemaField({
        name: text(),
        rating: int(1, 1, 5),
        positive: new f.BooleanField({ initial: true }),
        notes: text()
      })),
      biography: new f.HTMLField(),
      notes: new f.HTMLField()
    };
  }

  /** @override */
  prepareDerivedData() {
    const items = this.parent?.items ?? [];

    // Path Skills come from the character's Path items.
    const pathSkills = new Set();
    for ( const item of items ) {
      if ( item.type === "path" ) for ( const s of item.system.skills ) pathSkills.add(s);
    }
    for ( const [key, skill] of Object.entries(this.skills) ) skill.path = pathSkills.has(key);

    // Armor boxes come from equipped armor and are marked off before Bloodied (p.46).
    let armorMax = 0;
    for ( const item of items ) {
      if ( (item.type === "equipment") && (item.system.kind === "armor") && item.system.equipped ) armorMax += item.system.armor;
    }
    this.armor.max = armorMax;
    this.armor.value = Math.min(this.armor.value, armorMax);

    // Injury boxes and the Injury Levels that are completely filled (p.45).
    this.injuries.max = SPU.injuryLevels.reduce((n, l) => n + l.boxes, 0);
    this.injuries.value = Math.min(this.injuries.value, this.injuries.max);
    let counted = 0;
    this.injuries.levels = SPU.injuryLevels.map(level => {
      const start = counted;
      counted += level.boxes;
      return { id: level.id, start, boxes: level.boxes, filled: this.injuries.value >= counted };
    });
    const filled = Object.fromEntries(this.injuries.levels.map(l => [l.id, l.filled]));
    // Bonus to actions using a Path Skill: Bloodied 1 die, Wounded 2 dice, Near Death 3 dice and +2 Enhancement.
    this.injuries.pathDice = filled.nearDeath ? 3 : filled.wounded ? 2 : filled.bloodied ? 1 : 0;
    this.injuries.pathEnhancement = filled.nearDeath ? 2 : 0;
    this.injuries.filledLevels = this.injuries.levels.filter(l => l.filled).length;

    // Initiative pool: the higher of Athletics + Cunning or Empathy + Dexterity (p.25).
    const a = this.attributes;
    const s = this.skills;
    this.initiative = { value: Math.max(s.athletics.value + a.cunning.value, s.empathy.value + a.dexterity.value) };

    this.experience.unspent = this.experience.total - this.experience.spent;

    // Energy cannot go above what the Echelon holds (At the Gates p.164).
    this.soul.max = this.soul.echelon * SPU.energyPerEchelon;
    this.soul.energy = Math.min(this.soul.energy, this.soul.max);

    // Entanglement limits how many curse dice can be held (Curseborne p.245).
    this.curse.max = SPU.curseDiceLimit[this.curse.entanglement] ?? SPU.curseDiceLimit[4];
    this.curse.dice = Math.min(this.curse.dice, this.curse.max);

    // Jade never goes above what the pool can hold (Jadestorm draft p.194).
    this.jade.value = Math.min(this.jade.value, this.jade.max);
  }
}

/** Storyguide character: dice pools in place of Skills and Attributes (p.56). */
export class AntagonistData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    const pool = initial => new f.SchemaField({ value: int(initial, 0), actions: text() });
    return {
      // Which game the antagonist comes from; it decides the look of its sheet and what its powers are called.
      game: new f.StringField({ required: true, blank: false, initial: "core", choices: Object.keys(SPU.games) }),
      source: text(),
      role: text(),
      drive: text(),
      // At the Gates: Echelon and Energy, written as in the book: "3 (12)".
      soul: text(),
      initiativePool: new f.NumberField({ required: true, nullable: true, integer: true, initial: null, min: 0 }),
      pools: new f.SchemaField({ primary: pool(6), secondary: pool(4), desperation: pool(3) }),
      // As printed ("+2 to Close Combat"); kept as the summary of the list below.
      enhancement: text(),
      // Each Enhancement and the actions it is for, offered in the roll window when the antagonist rolls.
      enhancements: new f.ArrayField(new f.SchemaField({ value: int(1, 0), actions: text() })),
      defense: new f.SchemaField({ value: int(1, 0) }),
      integrity: new f.SchemaField({ value: int(1, 0) }),
      injuries: new f.SchemaField({ value: int(0, 0), max: int(4, 1) }),
      armor: new f.SchemaField({ value: int(0, 0), max: int(0, 0) }),
      extras: text(),
      notes: new f.HTMLField()
    };
  }

  /** @override */
  prepareDerivedData() {
    this.injuries.value = Math.min(this.injuries.value, this.injuries.max);
    this.armor.value = Math.min(this.armor.value, this.armor.max);
    // An antagonist's Initiative pool equals its Desperation Pool (p.56) unless its stat block prints another.
    this.initiative = { value: this.initiativePool ?? this.pools.desperation.value };
  }
}

