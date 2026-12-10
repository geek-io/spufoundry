import { SPU } from "../config.mjs";
import { SPUActorSheet } from "../sheets/actor-sheet.mjs";
import { LineSheet, tpl, dots } from "./lines.mjs";

/**
 * Trinity Continuum: Steam Wars. A character has a Role, an Alliance and an Origin, and serves on a steam rig with
 * the rest of the crew. Firing the rig's weapons builds steam dice, which take the place of ordinary dice in a
 * crew member's pool and can turn a success rousing or a failure pernicious. Page numbers are the draft's.
 */

const f = foundry.data.fields;
const int = (initial, min = 0, max) => new f.NumberField({ required: true, nullable: false, integer: true, initial, min, ...(max === undefined ? {} : { max }) });
const text = () => new f.StringField({ required: true, blank: true, initial: "" });
const boxes = (value, count, offset = 0) => Array.from({ length: count }, (_, i) => ({ n: offset + i + 1, filled: (offset + i) < value }));

/** A steam rig: the machine a crew shares (draft pp.127–166). */
export class RigData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      alliance: text(),
      headcab: text(),
      rigClass: text(),
      booms: text(),
      legs: text(),
      crew: text(),
      armaments: text(),
      size: int(3, 0),
      handling: int(0, 0),
      speed: int(2, 0),
      defense: new f.SchemaField({ value: int(1, 0) }),
      // The Initiative pool a prebuilt rig prints; otherwise the pilot rolls Athletics + Cunning (draft p.127).
      initiativePool: int(0, 0),
      armor: new f.SchemaField({ value: int(0, 0), max: int(0, 0) }),
      // Ruin boxes marked, and extra boxes a headcab adds to Scraped.
      ruin: new f.SchemaField({ value: int(0, 0), bonus: int(0, 0, 3) }),
      // Steam dice the rig has built up; a rig holds as many as it has player-character crew (draft p.128).
      steam: new f.SchemaField({ dice: int(0, 0), max: int(4, 0) }),
      benefits: new f.HTMLField(),
      notes: new f.HTMLField()
    };
  }

  /** @override */
  prepareDerivedData() {
    this.armor.value = Math.min(this.armor.value, this.armor.max);
    let counted = 0;
    this.ruin.levels = SPU.ruinLevels.map((level, i) => {
      const size = level.boxes + (i === 0 ? this.ruin.bonus : 0);
      const start = counted;
      counted += size;
      return { id: level.id, start, boxes: size, filled: this.ruin.value >= counted };
    });
    this.ruin.max = counted;
    this.ruin.value = Math.min(this.ruin.value, counted);
    this.steam.dice = Math.min(this.steam.dice, this.steam.max);
    this.initiative = { value: this.initiativePool };
    // What the crew gain as the rig fills its Ruin levels (draft p.144).
    const filled = Object.fromEntries(this.ruin.levels.map(l => [l.id, l.filled]));
    this.ruin.pathDice = filled.scraped ? 1 : 0;
    this.ruin.transfer = filled.ruptured ? 2 : (filled.dented ? 1 : 0);
  }
}

/** The steam rig sheet. */
export class RigSheet extends SPUActorSheet {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["rig", "line", "sw"],
    position: { width: 720, height: 760 },
    actions: { rigSteam: RigSheet.#onSteam, rigShare: RigSheet.#onShare }
  };

  /** @override */
  static PARTS = { body: { template: tpl("lines/rig"), scrollable: [""] } };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const system = this.document.system;
    const loc = k => game.i18n.localize(k);
    context.armorBoxes = boxes(system.armor.value, system.armor.max);
    context.ruinLevels = system.ruin.levels.map(level => ({
      ...level, label: loc(`SPU.Ruin.${level.id}`), hint: loc(`SPU.RuinHint.${level.id}`), boxes: boxes(system.ruin.value, level.boxes, level.start)
    }));
    context.steamDots = dots(system.steam.dice, Math.max(system.steam.max, 1));
    context.groups = [
      ["equipment", "SPU.Rig.armaments"], ["trick", "SPU.Rig.tricks"], ["statusEffect", "SPU.Rig.statusEffects"], ["quality", "SPU.Rig.qualities"]
    ].map(([type, label]) => ({ type, label: loc(label), items: context.items[type] ?? [] }));
    const enrich = html => foundry.applications.ux.TextEditor.implementation.enrichHTML(html ?? "", { secrets: this.document.isOwner, relativeTo: this.document });
    context.enriched = { benefits: await enrich(system.benefits), notes: await enrich(system.notes) };
    context.fields = system.schema.fields;
    context.logo = SPU.games.sw.logo;
    // The crew: the Steam Wars characters of the world, with the steam dice each holds this round.
    context.crew = game.actors.filter(a => (a.type === "character") && (a.system.game === "sw")).map(a => ({ id: a.id, name: a.name, dice: a.system.steam.dice }));
    context.heldByCrew = context.crew.reduce((n, c) => n + c.dice, 0);
    return context;
  }

  /** Firing the rig's weapons adds a steam die; venting takes dice away (draft p.128). */
  static async #onSteam(event, target) {
    const change = Number(target.dataset.change) || 0;
    const system = this.document.system;
    await this.document.update({ "system.steam.dice": Math.max(0, Math.min(system.steam.max, system.steam.dice + change)) });
  }

  /** Tell the table how many steam dice there are to hand out this round. */
  static async #onShare() {
    const n = this.document.system.steam.dice;
    await LineSheet.card(this.document, game.i18n.localize("SPU.Rig.steamDice"), `<p>${game.i18n.format("SPU.Rig.share", { n })}</p>`);
  }
}

/** The Steam Wars character sheet. */
export class SteamWarsCharacterSheet extends LineSheet {
  static LINE = "sw";
  /** @override */
  static DEFAULT_OPTIONS = { classes: ["sw"], actions: { swOpenRig: SteamWarsCharacterSheet.#onOpenRig } };
  static { Object.assign(this, LineSheet.layout("steam", "lines/steam", "ra ra-cog")); }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.steamDots = dots(this.document.system.steam.dice, 10);
    context.rigs = game.actors.filter(a => (a.type === "rig") && a.testUserPermission(game.user, "OBSERVER")).map(a => ({
      id: a.id, name: a.name, dice: a.system.steam.dice, ruin: `${a.system.ruin.value} / ${a.system.ruin.max}`, pathDice: a.system.ruin.pathDice, transfer: a.system.ruin.transfer
    }));
    return context;
  }

  static #onOpenRig(event, target) {
    game.actors.get(target.dataset.actorId)?.sheet.render(true);
  }
}
