import { SPU, SYSTEM_ID } from "./config.mjs";
import { rollAction } from "./dice.mjs";

/** The sheet a game uses for its characters; "" is the shared Storypath Ultra sheet. */
const sheetFor = line => (SPU.games[line]?.sheet ? `${SYSTEM_ID}.${SPU.games[line].sheet}` : "");

export class SPUActor extends Actor {
  /** @override */
  static getDefaultArtwork(actorData) {
    const img = SPU.actorIcons[actorData.type];
    return img ? { img, texture: { src: img } } : super.getDefaultArtwork(actorData);
  }

  /** @override */
  async _preCreate(data, options, user) {
    if ( (await super._preCreate(data, options, user)) === false ) return false;
    // Player characters share one sheet between the sidebar and every token.
    if ( this.type === "character" ) {
      this.updateSource({ prototypeToken: { actorLink: true, disposition: CONST.TOKEN_DISPOSITIONS.FRIENDLY } });
      // A new character belongs to the world's game unless it says otherwise, and opens on that game's sheet.
      const line = data.system?.game ?? game.settings.get(SYSTEM_ID, "gameLine");
      if ( line in SPU.games ) {
        this.updateSource({ "system.game": line });
        if ( !data.flags?.core?.sheetClass && sheetFor(line) ) this.updateSource({ "flags.core.sheetClass": sheetFor(line) });
      }
    }
  }

  /** @override */
  async _preUpdate(changed, options, user) {
    if ( (await super._preUpdate(changed, options, user)) === false ) return false;
    // Changing a character's game changes its sheet with it.
    const line = changed.system?.game;
    if ( (this.type === "character") && (line !== undefined) && (line !== this.system.game) ) {
      foundry.utils.setProperty(changed, "flags.core.sheetClass", sheetFor(line));
    }
  }

  /** @override */
  _onUpdate(changed, options, userId) {
    super._onUpdate(changed, options, userId);
    // Curseborne: a held spell ends when the curse dice drop below what it needs (p.248).
    const dice = changed.system?.curse?.dice;
    if ( (dice === undefined) || (userId !== game.user.id) ) return;
    const ended = this.items.filter(i => (i.type === "spell") && i.system.active && (Number(i.system.cost.match(/\bhold\s+(\d+)/i)?.[1] ?? 0) > dice));
    if ( !ended.length ) return;
    this.updateEmbeddedDocuments("Item", ended.map(i => ({ _id: i.id, "system.active": false })));
    ui.notifications.info(game.i18n.format("SPU.Curse.spellsEnded", { names: ended.map(i => i.name).join(", ") }));
  }

  /** Roll an action for this actor. See {@link rollAction}. */
  rollAction(config = {}) {
    return rollAction({ ...config, actor: this });
  }
}

export class SPUItem extends Item {
  /** @override */
  async _preCreate(data, options, user) {
    if ( (await super._preCreate(data, options, user)) === false ) return false;
    // A new spell or Path belongs to its owner's game, or else to the world's game.
    if ( ["spell", "path"].includes(this.type) && !data.system?.game ) {
      const allowed = (this.type === "spell") ? SPU.spellGames : Object.keys(SPU.games);
      const line = [this.parent?.system?.game, game.settings.get(SYSTEM_ID, "gameLine")].find(g => allowed.includes(g));
      if ( line ) this.updateSource({ "system.game": line });
    }
  }

  /**
   * The Enhancements this item can lend to a roll: those set up on it, and a piece of equipment's own rating.
   * @returns {{key: string, label: string, value: number, stacking: boolean, hint: string, item: string, off: boolean}[]}
   */
  get rollEnhancements() {
    const out = [];
    const off = (this.type === "equipment") && !this.system.equipped;
    // Where an Enhancement says nothing of when it applies, the start of the item's own text stands in.
    const text = String(this.system.description ?? "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
    const about = text.length > 260 ? `${text.slice(0, 260)}…` : text;
    if ( (this.type === "equipment") && (this.system.enhancement > 0) ) {
      out.push({ key: `${this.id}-rating`, label: this.name, value: this.system.enhancement, stacking: false, hint: this.system.tags || about, item: this.name, off });
    }
    for ( const e of this.system.enhancements ?? [] ) {
      out.push({ key: `${this.id}-${e.id}`, label: e.label || this.name, value: e.value, stacking: e.stacking, hint: e.hint || about, item: this.name, off });
    }
    return out;
  }

  /** @override */
  static getDefaultArtwork(itemData) {
    const kind = (itemData.type === "equipment") ? SPU.equipmentIcons[itemData.system?.kind] : null;
    const img = kind ?? SPU.itemIcons[itemData.type];
    return img ? { img } : super.getDefaultArtwork(itemData);
  }
}
