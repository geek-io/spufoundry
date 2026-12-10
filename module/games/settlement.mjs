import { SPU, SYSTEM_ID } from "../config.mjs";
import { SPUActorSheet } from "../sheets/actor-sheet.mjs";
import { KALM_EVENTS, kalmRow, RETALIATIONS } from "./twb-data.mjs";

/**
 * The World Below: the party's home settlement and the Kalm season between adventures (pp.155-169).
 */

const f = foundry.data.fields;
const text = () => new f.StringField({ required: true, blank: true, initial: "" });
const int = (initial, min = 0) => new f.NumberField({ required: true, nullable: false, integer: true, initial, min });
const list = () => new f.ArrayField(new f.SchemaField({ text: text() }));
const tpl = path => `systems/${SYSTEM_ID}/templates/${path}.hbs`;
const esc = value => Handlebars.escapeExpression(String(value ?? ""));

/** A settlement has traits like a Storyguide character's (p.157). */
export class SettlementData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    const pool = initial => new f.SchemaField({ value: int(initial), actions: text() });
    return {
      drive: text(),
      pools: new f.SchemaField({ primary: pool(8), secondary: pool(6), desperation: pool(4) }),
      defense: new f.SchemaField({ value: int(8) }),
      // Injuries count down: at 0 the settlement is wiped out or breaks up.
      injuries: new f.SchemaField({ value: int(4), max: int(4, 1) }),
      initiative: new f.SchemaField({ value: int(4) }),
      specialists: list(),
      features: list(),
      industries: list(),
      tradeRoutes: list(),
      special: new f.HTMLField(),
      kalm: new f.SchemaField({ aspiration: text(), achieved: new f.BooleanField({ initial: false }), modifier: int(0, -100) }),
      developments: new f.ArrayField(new f.SchemaField({ text: text(), breakthroughs: int(0) })),
      history: new f.ArrayField(new f.SchemaField({ season: text(), event: text(), outcome: text() })),
      notes: new f.HTMLField()
    };
  }

  /** @override */
  prepareDerivedData() {
    this.injuries.value = Math.min(this.injuries.value, this.injuries.max);
  }
}

/** The settlement sheet. */
export class SettlementSheet extends SPUActorSheet {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["settlement", "twb"],
    position: { width: 680, height: 800 },
    actions: { kalmEvent: SettlementSheet.#onKalmEvent, kalmRecord: SettlementSheet.#onKalmRecord }
  };

  /** @override */
  static ARRAYS = ["specialists", "features", "industries", "tradeRoutes", "developments", "history"];

  /** @override */
  static PARTS = { body: { template: tpl("twb/settlement"), scrollable: [""] } };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const system = this.document.system;
    const loc = k => game.i18n.localize(k);
    context.logo = SPU.games.twb.logo;
    context.pools = ["primary", "secondary", "desperation"].map(key => ({ key, label: loc(`SPU.Pool.${key}`), value: system.pools[key].value, actions: system.pools[key].actions }));
    context.injuryBoxes = Array.from({ length: system.injuries.max }, (_, i) => ({ n: i + 1, filled: i < system.injuries.value }));
    context.lists = ["specialists", "features", "industries", "tradeRoutes"].map(key => ({
      key, label: loc(`SPU.Settlement.${key}`), hint: loc(`SPU.Settlement.${key}Hint`), rows: system[key].map((r, index) => ({ ...r, index }))
    }));
    context.developments = system.developments.map((r, index) => ({ ...r, index }));
    context.history = system.history.map((r, index) => ({ ...r, index }));
    context.events = KALM_EVENTS.map(e => ({ name: e.name }));
    context.enriched = { notes: await this._enrich(system.notes), special: await this._enrich(system.special) };
    context.fields = system.schema.fields;
    return context;
  }

  /** One event as chat HTML. */
  static #eventHTML(event, heading) {
    const loc = k => game.i18n.localize(k);
    const resisted = event.kind !== "success";
    const rows = resisted
      ? `<p><strong>${loc("SPU.Kalm.resist")}:</strong> ${esc(event.resist)}</p>${event.fail ? `<p><strong>${loc("SPU.Kalm.fail")}:</strong> ${esc(event.fail)}</p>` : ""}<p class="spu-momentum-note">${game.i18n.format("SPU.Kalm.resistRoll", { difficulty: event.kind === "disaster" ? 3 : 2 })}</p>`
      : `<p><strong>${loc("SPU.Kalm.effect")}:</strong> ${esc(event.resist)}</p>`;
    return `<h4>${esc(heading)}: ${esc(event.name)} <small>(${loc(`SPU.Kalm.kind.${event.kind}`)}, p.${event.page})</small></h4><p>${esc(event.summary)}</p>${rows}`;
  }

  /** Roll this season's Kalm Event (p.157). Completed Aspirations let the party take a result further down the table. */
  static async #onKalmEvent() {
    const loc = k => game.i18n.localize(k);
    const system = this.document.system;
    const data = await foundry.applications.api.DialogV2.input({
      window: { title: loc("SPU.Kalm.rollTitle"), icon: "fa-solid fa-dice-d10" },
      classes: ["spu", "spu-dialog"],
      position: { width: 420 },
      content: `<div class="spu-roll-form">
        <div class="form-group"><label>${loc("SPU.Kalm.partyDone")}</label><input type="checkbox" name="party"><p class="hint">${loc("SPU.Kalm.partyDoneHint")}</p></div>
        <div class="form-group"><label>${loc("SPU.Kalm.kalmDone")}</label><input type="checkbox" name="kalm" ${system.kalm.achieved ? "checked" : ""}><p class="hint">${loc("SPU.Kalm.kalmDoneHint")}</p></div>
        <div class="form-group"><label>${loc("SPU.Kalm.modifier")}</label><input type="number" name="modifier" value="${system.kalm.modifier}" step="1"><p class="hint">${loc("SPU.Kalm.modifierHint")}</p></div>
      </div>`,
      ok: { label: loc("SPU.Roll.roll") },
      rejectClose: false
    });
    if ( !data ) return;
    const roll = await new Roll("1d100").evaluate();
    const total = Math.max(1, Math.min(100, roll.total + (Number(data.modifier) || 0)));
    const base = kalmRow(total);
    const down = n => KALM_EVENTS[(base + n) % KALM_EVENTS.length];
    const options = [[KALM_EVENTS[base], loc("SPU.Kalm.rolled")]];
    if ( data.party ) options.push([down(2), loc("SPU.Kalm.twoDown")]);
    if ( data.kalm ) options.push([down(4), loc("SPU.Kalm.fourDown")]);
    const body = options.map(([event, heading]) => SettlementSheet.#eventHTML(event, heading)).join("<hr>");
    const choose = options.length > 1 ? `<p class="spu-momentum-note">${loc("SPU.Kalm.choose")}</p>` : "";
    await roll.toMessage({
      speaker: ChatMessage.getSpeaker({ actor: this.document }),
      content: `<div class="spu-roll twb-card"><p><strong>${loc("SPU.Kalm.event")}</strong> — 1d100: ${roll.total}${total !== roll.total ? ` → ${total}` : ""}</p>${body}${choose}</div>`
    });
    // With one possible result it goes straight into the settlement's history.
    const updates = { "system.kalm.modifier": 0 };
    if ( options.length === 1 ) updates["system.history"] = [...system.toObject().history, { season: "", event: options[0][0].name, outcome: "" }];
    await this.document.update(updates);
  }

  /** Add the event picked in the list to the history. */
  static async #onKalmRecord() {
    const name = this.element.querySelector("select.kalm-pick")?.value;
    if ( !name ) return;
    await this.document.update({ "system.history": [...this.document.system.toObject().history, { season: "", event: name, outcome: "" }] });
  }
}

/** Chat card buttons: roll a Kaotic Retaliation. Call in ready. */
export function setupTWB() {
  Hooks.on("renderChatMessageHTML", (message, html) => {
    for ( const button of html.querySelectorAll("button[data-spu-retaliation]") ) {
      button.addEventListener("click", async () => {
        const severity = Number(button.dataset.spuRetaliation);
        const table = RETALIATIONS[severity];
        if ( !table ) return;
        const roll = await new Roll("2d10").evaluate();
        const [name, effect] = table.results[roll.total - 1];
        const label = game.i18n.localize(`SPU.TWB.severity.${severity}`);
        await roll.toMessage({
          speaker: message.speaker,
          content: `<div class="spu-roll twb-card"><h4>${game.i18n.format("SPU.TWB.retaliationTitle", { severity: label })} <small>(p.${table.page})</small></h4><p><strong>${roll.total}: ${esc(name)}.</strong> ${esc(effect)}</p></div>`
        });
      });
    }
  });
}
