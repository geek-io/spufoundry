import { SPU, SYSTEM_ID } from "./config.mjs";
import { setupRollPickers, tallyEnhancements } from "./roll-picker.mjs";
import { Momentum } from "./momentum.mjs";
import { parseEnhancements } from "./antagonist-tiers.mjs";
import { TRICK_TYPES, classifyTrick, trickTypeLabel, trickSectionLabel, trickCostRange, trickStartCost } from "./tricks.mjs";

const tpl = path => `systems/${SYSTEM_ID}/templates/${path}.hbs`;

/**
 * Register the "spu" die modifier: 6d10spu counts each die of 8+ as a hit and each 10 as two hits.
 * 6d10spu9 counts 9s as double hits as well ("double 9s").
 */
export function registerDice() {
  const Die = foundry.dice.terms.Die;
  Die.MODIFIERS.spu = "spuHits";
  Die.prototype.spuHits = function(modifier) {
    const match = modifier.match(/spu([0-9]+)?/i);
    if ( !match ) return false;
    const double = match[1] ? parseInt(match[1]) : SPU.dice.double;
    for ( const r of this.results ) {
      if ( !r.active ) continue;
      const hits = countHits(r.result, double);
      r.count = hits;
      r.success = hits > 0;
    }
  };
}

/** Hits shown by one die. */
export function countHits(result, double = SPU.dice.double, target = SPU.dice.target) {
  if ( result >= double ) return 2;
  return result >= target ? 1 : 0;
}

/**
 * Work out the result of a roll (Core Manual pp.18-21).
 * @param {object} r
 * @param {number} r.diceHits       Hits rolled on the dice.
 * @param {number} r.enhancement    Enhancement, added only when the dice show at least one hit.
 * @param {number} r.difficulty     Hits needed to succeed.
 * @param {number} r.complication   Total Complication rating on the action.
 */
export function resolveRoll({ diceHits, enhancement = 0, difficulty = 1, complication = 0 }) {
  const enhancementApplied = diceHits > 0 ? enhancement : 0;
  const hits = diceHits + enhancementApplied;
  const success = (diceHits > 0 || difficulty === 0) && (hits >= difficulty);
  const extra = success ? hits - difficulty : 0;
  let outcome;
  if ( !success ) outcome = "failure";
  else if ( complication > 0 && extra < complication ) outcome = "consequence";
  else if ( extra > complication ) outcome = "extraordinary";
  else outcome = "success";
  return {
    diceHits, enhancement, enhancementApplied, hits, difficulty, complication, success, extra, outcome,
    automaticFailure: diceHits === 0 && difficulty > 0,
    // A failure adds 1 Momentum; letting a Complication happen anyway (a disaster) adds 2 (p.21).
    momentum: success ? 0 : 1,
    disasterMomentum: (!success && complication > 0) ? 2 : 0
  };
}

/**
 * Ask for the details of a roll, roll it and post the result to chat.
 * @param {object} config
 * @param {Actor} [config.actor]
 * @param {string} [config.label]         Name of the action.
 * @param {string} [config.skill]         Preselected Skill key.
 * @param {string} [config.attribute]     Preselected Attribute key.
 * @param {number} [config.pool]          A fixed dice pool (antagonists, contacts). Skips Skill and Attribute.
 * @param {number} [config.enhancement]
 * @param {boolean} [config.skipDialog]
 */
export async function rollAction(config = {}) {
  const actor = config.actor ?? null;
  const system = actor?.system;
  const usesTraits = (config.pool === undefined) && (actor?.type === "character");
  const loc = k => game.i18n.localize(k);

  let input = {
    skill: config.skill ?? "",
    attribute: config.attribute ?? "",
    pool: config.pool ?? 0,
    bonusDice: 0,
    enhancement: config.enhancement ?? 0,
    difficulty: config.difficulty ?? 1,
    complication: config.complication ?? 0,
    complicationName: "",
    double9: false,
    injuryBonus: true,
    momentum: 0,
    altered: false
  };

  // How several Complications on one action are bought off. The World Below: paying for the largest settles them
  // all (p.117). The Core Manual, At the Gates and Curseborne: each is bought off by itself.
  const line = system?.game ?? game.settings.get(SYSTEM_ID, "gameLine");
  const complicationRule = (line === "twb") ? "largest" : "each";

  const num = v => Number(v) || 0;
  const isCharacter = actor?.type === "character";
  // Steam Wars: the steam dice in this character's pool take the place of that many dice (draft p.128).
  const steamHeld = (isCharacter && (system.game === "sw")) ? system.steam.dice : 0;
  // Jadestorm: a Sorcery, a Chain or a gamble rolls the Jade pool with the Skill, and may cost Jade (draft pp.194, 202, 222).
  let jade = (isCharacter && config.jade) ? { cost: 1, kind: "chain", ...config.jade } : null;
  const jadePool = isCharacter ? (system.jade?.value ?? 0) : 0;
  if ( jade && (jadePool < 1) ) {
    ui.notifications.warn(loc("SPU.Jade.empty"));
    return null;
  }
  // Enhancements the actor's items offer. Those of the item being used start chosen, as does any the roll was
  // opened with (a contact's rating).
  const offered = Array.from(actor?.items ?? []).flatMap(i => i.rollEnhancements ?? [])
    // An antagonist's own Enhancements, each for the actions it names.
    .concat((actor?.type === "antagonist") ? parseEnhancements(system.enhancement).filter(e => e.value > 0).map((e, i) => ({
      key: `antagonist-${i}`, label: e.actions || loc("SPU.Roll.enhancement"), value: e.value, stacking: false,
      hint: e.actions ? game.i18n.format("SPU.Builder.enhancementFor", { n: e.value, actions: e.actions }) : "", item: actor.name, off: false
    })) : [])
    .sort((a, b) => (Number(a.off) - Number(b.off)) || a.label.localeCompare(b.label));
  const startKeys = new Set(config.enhancements ?? config.item?.rollEnhancements?.map(e => e.key) ?? []);
  let picks = offered.filter(e => startKeys.has(e.key)).map(e => ({ key: e.key, label: e.label, value: e.value, stacking: e.stacking, hint: e.hint, item: e.item }));
  if ( num(config.enhancement) > 0 ) picks.unshift({ key: "", label: loc("SPU.Roll.enhancement"), value: num(config.enhancement), stacking: false, hint: "", item: "" });
  let complications = (config.complications ?? []).filter(c => c.rating).map(c => ({ name: c.name ?? "", rating: c.rating }));
  if ( num(config.complication) > 0 ) complications.unshift({ name: "", rating: Math.min(3, num(config.complication)) });

  if ( !config.skipDialog ) {
    const content = await foundry.applications.handlebars.renderTemplate(tpl("dialog/roll"), {
      usesTraits,
      input,
      skills: usesTraits ? SPU.skills.map(k => ({
        key: k, selected: k === input.skill,
        label: `${loc(`SPU.Skill.${k}`)} (${system.skills[k].value})${system.skills[k].path ? ` · ${loc("SPU.Sheet.pathSkill")}` : ""}`
      })) : [],
      attributes: usesTraits ? Object.keys(SPU.attributes).map(k => ({
        key: k, selected: k === input.attribute,
        label: `${loc(`SPU.Attribute.${k}`)} (${system.attributes[k].value})`
      })) : [],
      difficulties: SPU.difficulties.map(n => ({ n, label: loc(`SPU.Difficulty.${n}`), selected: n === input.difficulty })),
      complicationLevels: [1, 2, 3].map(n => ({ n, label: loc(`SPU.Complication.${n}`) })),
      complicationRule: loc(`SPU.Roll.complicationRule.${complicationRule}`),
      sorcery: Boolean(config.sorcery),
      kaosLevel: config.sorcery ? Math.max(0, Math.min(3, Number(game.settings.get(SYSTEM_ID, "kaosLevel")) || 0)) : 0,
      curseDice: ((actor?.type === "character") && (system.game === "curseborne")) ? system.curse.dice : 0,
      steam: isCharacter && (system.game === "sw"),
      steamHeld,
      jadeDice: jade ? jadePool : 0,
      jadeOffer: (!jade && isCharacter && (system.game === "jadestorm")) ? jadePool : 0,
      momentumPool: Momentum.value,
      momentumMax: Math.min(3, Momentum.value),
      injuryDice: usesTraits ? system.injuries.pathDice : 0,
      injuryEnhancement: usesTraits ? system.injuries.pathEnhancement : 0
    });
    const data = await foundry.applications.api.DialogV2.input({
      // The pickers are built once the window is drawn.
      render: (event, dialog) => {
        try { setupRollPickers(dialog.element ?? dialog, { offered, enhancements: picks, complications, max: SPU.dice.maxEnhancement, loc, format: (k, d) => game.i18n.format(k, d) }); }
        catch (err) { console.error("Storypath Ultra | The roll window's pickers could not be set up", err); }
      },
      window: { title: config.label ?? loc("SPU.Roll.title"), icon: "spu-d10" },
      classes: ["spu", "spu-dialog"],
      position: { width: 480 },
      content,
      ok: { label: loc("SPU.Roll.roll"), icon: "spu-d10" },
      rejectClose: false
    });
    if ( !data ) return null;
    input = { ...input, ...data };
    if ( !jade && data.useJade && (jadePool > 0) ) jade = { cost: 1, kind: "chain" };
    const read = (text, fallback) => { try { const v = JSON.parse(text); return Array.isArray(v) ? v : fallback; } catch { return fallback; } };
    picks = read(data.enhancementsPicked, picks).map(p => ({ ...p, label: String(p.label ?? ""), value: Math.max(0, Math.floor(num(p.value))), stacking: Boolean(p.stacking) })).filter(p => p.value > 0);
    complications = read(data.complicationsPicked, complications).map(c => ({ name: String(c.name ?? ""), rating: Math.max(0, Math.min(3, Math.floor(num(c.rating)))) })).filter(c => c.rating > 0);
  }

  // Build the pool.
  const parts = [];
  let pool = 0;
  let enhancement = 0;
  if ( usesTraits ) {
    if ( input.skill ) {
      const v = system.skills[input.skill].value;
      pool += v;
      parts.push(`${loc(`SPU.Skill.${input.skill}`)} ${v}`);
    }
    if ( input.attribute ) {
      const v = system.attributes[input.attribute].value;
      pool += v;
      parts.push(`${loc(`SPU.Attribute.${input.attribute}`)} ${v}`);
    }
    // Filled Injury Levels help actions that use a Path Skill.
    if ( input.injuryBonus && input.skill && system.skills[input.skill].path && system.injuries.pathDice ) {
      pool += system.injuries.pathDice;
      parts.push(`${loc("SPU.Roll.injuryDice")} +${system.injuries.pathDice}`);
      enhancement += system.injuries.pathEnhancement;
    }
  } else {
    pool = num(input.pool);
    if ( !jade?.only ) parts.push(`${loc("SPU.Roll.pool")} ${pool}`);
  }
  const jadeCount = jade ? jadePool : 0;
  if ( jadeCount ) {
    pool += jadeCount;
    parts.push(`${loc("SPU.Jade.label")} ${jadeCount}`);
  }
  // Only the highest Enhancement counts, unless one says it stacks; then it is added on top (Core Manual p.18).
  const tally = tallyEnhancements(picks, Infinity);
  picks.forEach((p, i) => { if ( tally.counted.has(i) ) { enhancement += p.value; parts.push(`${p.label} +${p.value}`); } });
  const leftOut = picks.filter((p, i) => !tally.counted.has(i)).map(p => `${p.label} +${p.value}`).join(", ");
  const bonus = num(input.bonusDice);
  if ( bonus ) {
    pool += bonus;
    parts.push(`${loc("SPU.Roll.bonusDice")} ${bonus > 0 ? "+" : ""}${bonus}`);
  }
  if ( pool < 1 ) {
    ui.notifications.warn(loc("SPU.Roll.noDice"));
    return null;
  }

  const double = config.double ?? (input.double9 ? 9 : SPU.dice.double);
  // Curseborne: held curse dice take the place of that many dice in every pool (p.243).
  const held = ((actor?.type === "character") && (system.game === "curseborne")) ? system.curse.dice : 0;
  const curseCount = Math.min(pool, held);
  const die = `d10spu${double === SPU.dice.double ? "" : double}`;
  const steamCount = (isCharacter && (system.game === "sw")) ? Math.max(0, Math.min(pool, Math.floor(num(input.steam ?? (config.skipDialog ? steamHeld : 0))))) : 0;
  const plainDice = pool - curseCount - steamCount - jadeCount;
  const terms = [];
  if ( curseCount ) terms.push(`${curseCount}${die}[curse]`);
  if ( steamCount ) terms.push(`${steamCount}${die}[steam]`);
  if ( jadeCount ) terms.push(`${jadeCount}${die}[jade]`);
  if ( plainDice > 0 ) terms.push(`${plainDice}${die}`);
  const roll = await new Roll(terms.join(" + ")).evaluate();
  if ( curseCount ) parts.push(game.i18n.format("SPU.Curse.inPool", { n: curseCount }));
  // Momentum bought as Enhancement is only spent when the dice show a hit (Core Manual p.21).
  const wanted = Math.max(0, Math.min(3, num(input.momentum)));
  let momentumSpent = 0;
  if ( wanted && (roll.total > 0) && (Momentum.value >= wanted) && await Momentum.change(-wanted) ) {
    momentumSpent = wanted;
    enhancement += wanted;
    parts.push(`${loc("SPU.Momentum.label")} +${wanted}`);
  }
  // The World Below: the Kaos of the place is Enhancement for the Kaos Wisdom and a Complication for the others (p.204).
  const kaos = config.sorcery ? Math.max(0, Math.min(3, num(input.kaos))) : 0;
  if ( kaos && /^\s*kaos\s*$/i.test(config.sorcery.wisdom ?? "") ) {
    enhancement += kaos;
    parts.push(`${loc("SPU.TWB.kaosLevel")} +${kaos}`);
  }
  else if ( kaos ) complications.push({ name: loc("SPU.TWB.kaosLevel"), rating: kaos });
  // What it takes to be rid of them all.
  const complication = complicationCost(complications, complicationRule);
  // Whatever the sources, the total is never more than +5 (Core Manual p.18).
  const uncapped = enhancement;
  enhancement = Math.min(SPU.dice.maxEnhancement, enhancement);
  const result = resolveRoll({
    diceHits: roll.total,
    enhancement,
    difficulty: num(input.difficulty),
    complication
  });
  result.complications = complications;
  result.complicationRule = complicationRule;

  const dice = roll.dice.flatMap(term => term.results.map(r => ({ result: r.result, hits: countHits(r.result, double), curse: term.flavor === "curse", special: ["steam", "jade"].includes(term.flavor) ? term.flavor : "" })))
    .sort((a, b) => (Number(b.curse) - Number(a.curse)) || (Number(Boolean(b.special)) - Number(Boolean(a.special))) || (b.result - a.result))
    .map(d => ({ ...d, css: `${d.hits === 2 ? "double" : d.hits === 1 ? "hit" : "miss"}${d.curse ? " curse" : ""}${d.special ? ` ${d.special}` : ""}` }));

  // Altered outcomes: a curse die showing a hit twists a success that is more than plain, or any failure (p.244).
  let altered = "";
  if ( curseCount && input.altered && dice.some(d => d.curse && d.hits) ) {
    if ( !result.success ) altered = "cruel";
    else if ( result.outcome !== "success" ) altered = "wicked";
  }

  // Steam Wars: steam dice showing hits on a success make it rousing; steam dice without hits on a failure make it
  // pernicious (draft p.129).
  const legends = [];
  let alteredKey = altered ? `SPU.Curse.${altered}` : "";
  if ( steamCount ) {
    const steam = dice.filter(d => d.special === "steam");
    const steamHits = steam.reduce((n, d) => n + d.hits, 0);
    legends.push(game.i18n.format("SPU.Steam.legend", { n: steamCount, hits: steamHits }));
    if ( result.success && steam.some(d => d.hits) ) alteredKey = "SPU.Steam.rousing";
    else if ( !result.success && steam.some(d => !d.hits) ) alteredKey = "SPU.Steam.pernicious";
  }
  // Jadestorm: any 1 on the Jade dice costs Jade, whatever else the roll shows.
  const jadeNotes = [];
  if ( jadeCount ) {
    legends.push(game.i18n.format("SPU.Jade.legend", { n: jadeCount }));
    if ( dice.some(d => (d.special === "jade") && (d.result === 1)) ) {
      const cost = Math.max(1, Math.floor(num(jade.cost)));
      const left = Math.max(0, jadePool - cost);
      const unpaid = cost - (jadePool - left);
      await actor.update({ "system.jade.value": left });
      jadeNotes.push(game.i18n.format("SPU.Jade.lost", { n: jadePool - left, left }));
      // A Sorcery whose cost the pool cannot cover takes a whole Injury Level for each point short (draft p.202).
      if ( unpaid && (jade.kind === "sorcery") ) jadeNotes.push(game.i18n.format("SPU.Jade.unpaid", { n: unpaid }));
    }
    else jadeNotes.push(loc("SPU.Jade.kept"));
    if ( (jade.kind === "chain") && result.success ) jadeNotes.push(loc("SPU.Jade.mayGamble"));
    if ( (jade.kind === "chain") && !result.success ) jadeNotes.push(loc("SPU.Jade.noGamble"));
  }

  // A player character's failure adds 1 Momentum to the pool straight away.
  const auto = (actor?.type === "character") && !result.success && game.settings.get(SYSTEM_ID, "momentumAuto");
  const momentumAdded = (auto && await Momentum.change(1)) ? 1 : 0;
  const notes = [...jadeNotes];
  if ( momentumSpent ) notes.push(game.i18n.format("SPU.Momentum.spentNote", { n: momentumSpent }));
  else if ( wanted ) notes.push(loc("SPU.Momentum.keptNote"));
  if ( momentumAdded ) notes.push(loc("SPU.Momentum.addedNote"));
  let retaliation = 0;
  if ( config.sorcery ) {
    // What is left of the Complication after buying it down comes back as a Kaotic Retaliation (p.205).
    const left = result.success ? Math.max(0, result.complication - result.extra) : result.complication;
    if ( !result.success ) notes.push(loc("SPU.TWB.sorceryFailed"));
    retaliation = Math.min(3, left);
    if ( retaliation ) notes.push(game.i18n.format("SPU.TWB.retaliation", { severity: loc(`SPU.TWB.severity.${retaliation}`) }));
  }

  // What the card shows. It is kept with the message so the card can be drawn again as hits are spent.
  const card = {
    curseCount,
    curseLegend: curseCount ? game.i18n.format("SPU.Curse.legend", { n: curseCount }) : "",
    altered: alteredKey ? loc(alteredKey) : "",
    alteredHint: alteredKey ? loc(`${alteredKey}Hint`) : "",
    legends,
    retaliation,
    retaliationLabel: retaliation ? game.i18n.format("SPU.TWB.retaliationRoll", { severity: loc(`SPU.TWB.severity.${retaliation}`) }) : "",
    momentumNotes: notes,
    momentumButtons: Boolean(momentumAdded),
    canDisaster: result.complication > 0,
    label: config.label ?? loc("SPU.Roll.title"),
    parts: parts.join(" + "),
    pool, dice, result,
    double9: input.double9,
    capped: uncapped > enhancement ? game.i18n.format("SPU.Roll.capped", { n: uncapped, max: SPU.dice.maxEnhancement }) : "",
    leftOut: leftOut ? game.i18n.format("SPU.Roll.leftOut", { list: leftOut }) : "",
    hasComplication: result.complication > 0,
    enhancementLost: (result.enhancement > 0) && (result.enhancementApplied === 0)
  };
  // Extra hits pay for the Complication first, when they can.
  const state = { bought: complications.map(() => result.success && (result.extra >= result.complication)), tricks: [] };

  return roll.toMessage({
    speaker: ChatMessage.implementation.getSpeaker({ actor }),
    content: await renderCard(card, state),
    flags: { [SYSTEM_ID]: { roll: result, momentumAdded, card, state } }
  });
}

/* -------------------------------------------- */
/*  The result card                             */
/* -------------------------------------------- */

/** What it costs to buy off every one of these Complications. */
export function complicationCost(list, rule = "each") {
  const ratings = list.map(c => c.rating);
  if ( !ratings.length ) return 0;
  return (rule === "largest") ? Math.max(...ratings) : ratings.reduce((a, b) => a + b, 0);
}

/** A roll's Complications and which are bought off. Cards made before 0.1.18 had one, without a name. */
function complicationsOf(result, state) {
  const list = result.complications ?? (result.complication ? [{ name: "", rating: result.complication }] : []);
  const bought = Array.isArray(state.bought) ? list.map((c, i) => Boolean(state.bought[i])) : list.map(() => Boolean(state.bought));
  return { list, bought, rule: result.complicationRule ?? "each" };
}

/** What is left of a roll's extra hits once the Complications bought off and the Tricks bought so far are paid for. */
export function spending(result, state) {
  const { list, bought, rule } = complicationsOf(result, state);
  const complication = result.success ? complicationCost(list.filter((c, i) => bought[i]), rule) : 0;
  const tricks = state.tricks.reduce((n, t) => n + t.cost, 0);
  const remaining = result.extra - complication - tricks;
  let outcome = result.outcome;
  if ( result.success ) {
    if ( bought.includes(false) ) outcome = "consequence";
    else outcome = (result.extra - complication > 0) ? "extraordinary" : "success";
  }
  return { extra: result.extra, complication, tricks, remaining, outcome };
}

/** Draw a roll's chat card. */
async function renderCard(card, state) {
  const loc = k => game.i18n.localize(k);
  const { result } = card;
  const spend = spending(result, state);
  const comps = complicationsOf(result, state);
  return foundry.applications.handlebars.renderTemplate(tpl("chat/roll"), {
    ...card,
    hasComplication: comps.list.length > 0,
    outcome: spend.outcome,
    outcomeLabel: loc(`SPU.Outcome.${spend.outcome}`),
    outcomeHint: game.i18n.format(`SPU.OutcomeHint.${spend.outcome}`, { extra: spend.remaining, complication: comps.list.filter((c, i) => !comps.bought[i]).map(c => c.name || c.rating).join(", ") }),
    spend: {
      ...spend,
      show: result.success,
      left: game.i18n.format("SPU.Card.left", { n: spend.remaining, of: result.extra }),
      rule: (comps.list.length > 1) ? loc(`SPU.Roll.complicationRule.${comps.rule}`) : "",
      complications: comps.list.map((c, index) => {
        // Under "the largest settles all", only what the largest costs beyond what is paid already is owed.
        const cost = (comps.rule === "largest") ? Math.max(0, complicationCost(comps.list, "largest") - spend.complication) : c.rating;
        return {
          index, rating: c.rating, bought: comps.bought[index],
          name: c.name || loc("SPU.Roll.complication"), level: loc(`SPU.Complication.${c.rating}`),
          canBuyOff: !comps.bought[index] && (spend.remaining >= cost),
          buyOff: game.i18n.format("SPU.Card.buyOff", { n: cost })
        };
      }),
      canTrick: spend.remaining > 0,
      list: state.tricks.map((t, index) => ({ ...t, index, costLabel: game.i18n.format("SPU.Card.hits", { n: t.cost }) }))
    }
  });
}

const strip = h => String(h ?? "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

/**
 * Can this actor buy a Trick that needs this? The importer writes what it can check as "Summoned: Flagros" (a
 * creature of that name stands in the scene) or "Has: Detective" (the actor has an item of that name); anything
 * else is shown to the player and left to the table.
 * @returns {{ok: boolean, reason: string}}
 */
export function trickGate(actor, requires) {
  const text = String(requires ?? "").trim();
  const m = text.match(/^(Summoned|Has):\s*(.+)$/i);
  if ( !m ) return { ok: true, reason: "" };
  const stem = n => String(n ?? "").toLowerCase().replace(/\s*\([^()]*\)\s*$/, "").replace(/s$/, "").trim();
  const want = stem(m[2]);
  if ( m[1].toLowerCase() === "summoned" ) {
    const here = Array.from(globalThis.canvas?.scene?.tokens ?? []).some(t => { const n = stem(t.actor?.name ?? t.name); return n && (n.startsWith(want) || want.startsWith(n)); });
    return here ? { ok: true, reason: "" } : { ok: false, reason: game.i18n.format("SPU.Card.needSummoned", { name: m[2] }) };
  }
  if ( !actor ) return { ok: true, reason: "" };
  const has = actor.items.some(i => stem(i.name) === want) || Array.from(actor.statuses ?? []).some(k => stem(k) === want);
  return has ? { ok: true, reason: "" } : { ok: false, reason: game.i18n.format("SPU.Card.needHas", { name: m[2] }) };
}

/**
 * Every Trick that can be bought: the actor's own, the world's, and those in the compendiums. The actor's own come
 * first; the rest are grouped by kind (Universal, Combat, Social…) and, inside a kind, by the list the book
 * prints them in, so Assist or Bolster are as easy to find in a scene of talk as Dodge is in a fight.
 * @returns {{groups: object[], sources: object[], options: object[]}}
 */
export async function trickChoices(actor, remaining) {
  const loc = k => game.i18n.localize(k);
  const seen = new Set();
  const own = [];
  const others = [];
  const sources = [];
  const row = (uuid, name, sys = {}, source) => {
    const gate = trickGate(actor, sys.requires);
    // The list's name the importer set at the top is shown on its own; the hint is what the Trick does.
    const text = strip(String(sys.description ?? "").replace(/^\s*<p>\s*<em>[^<]{2,60}<\/em>\s*<\/p>/, ""));
    const range = trickCostRange(sys.cost);
    const start = trickStartCost(sys.cost);
    const { type, section } = classifyTrick(name, sys);
    const dear = start > remaining;
    return {
      uuid, name, key: `${name.toLowerCase()}|${String(sys.requires ?? "").toLowerCase()}`,
      cost: start, start, min: range.min, max: range.max ?? "", variable: range.variable,
      costText: sys.cost || (range.variable ? loc("SPU.Card.costChosen") : game.i18n.format("SPU.Card.hits", { n: start })),
      requires: String(sys.requires ?? "").replace(/^(Summoned|Has):\s*/i, (x, k) => `${loc(`SPU.Card.req.${k.toLowerCase()}`)} `),
      description: sys.description ?? "", hint: text.slice(0, 600) + (text.length > 600 ? "…" : ""),
      type, section, sectionLabel: trickSectionLabel(section, type),
      source: source.key, sourceLabel: source.label,
      search: [name, trickSectionLabel(section, type), trickTypeLabel(type), sys.requires, source.label].filter(Boolean).join(" ").toLowerCase(),
      // The Gamemaster may let a Trick through that needs what the actor lacks; nobody can pay hits that are not there.
      blocked: dear || (!gate.ok && !game.user.isGM),
      warning: dear ? game.i18n.format("SPU.Card.notEnough", { need: start, have: remaining }) : gate.reason
    };
  };
  const add = (source, list, into = others) => {
    let n = 0;
    for ( const t of list ) {
      if ( seen.has(t.key) ) continue;
      seen.add(t.key);
      into.push(t);
      n++;
    }
    if ( n ) sources.push({ key: source.key, label: source.label, count: n });
  };
  if ( actor ) {
    const source = { key: "actor", label: actor.name };
    add(source, actor.items.filter(i => i.type === "trick").map(i => row(i.uuid, i.name, i.system, source)), own);
  }
  const world = { key: "world", label: loc("SPU.Card.worldTricks") };
  add(world, game.items.filter(i => (i.type === "trick") && i.testUserPermission(game.user, "LIMITED")).map(i => row(i.uuid, i.name, i.system, world)));
  for ( const pack of game.packs ) {
    if ( (pack.documentName !== "Item") || !pack.testUserPermission(game.user, "OBSERVER") ) continue;
    const index = await pack.getIndex({ fields: ["system.cost", "system.requires", "system.description", "system.category"] });
    const source = { key: pack.collection, label: pack.title };
    add(source, index.filter(e => e.type === "trick").map(e => row(e.uuid, e.name, e.system, source)));
  }
  const byName = (a, b) => a.name.localeCompare(b.name);
  const groups = [];
  if ( own.length ) groups.push({ key: "actor", label: game.i18n.format("SPU.Card.ownTricks", { name: actor.name }), open: true, count: own.length, sections: [{ label: "", options: own.sort(byName) }] });
  for ( const type of TRICK_TYPES ) {
    const list = others.filter(t => t.type === type);
    if ( !list.length ) continue;
    // The shared lists first, in the book's order; a book's own lists after them, by name.
    const order = ["general", "teamwork", "universalCombat", "defense", "closeCombat", "ranged", "weaponTag", "maneuver", "movement", "influence", "integrity"];
    const rank = t => { const i = order.indexOf(t.section); return i < 0 ? order.length : i; };
    const sections = [];
    for ( const t of list.sort((a, b) => (rank(a) - rank(b)) || a.sectionLabel.localeCompare(b.sectionLabel) || byName(a, b)) ) {
      let s = sections.at(-1);
      if ( !s || (s.label !== t.sectionLabel) ) sections.push(s = { label: t.sectionLabel, options: [] });
      s.options.push(t);
    }
    groups.push({ key: type, label: trickTypeLabel(type), open: !own.length && (type === "universal"), count: list.length, sections });
  }
  return { groups, sources, options: [...own, ...others] };
}

/** Wire the Trick picker: the search box, the source filter, and the cost that follows the Trick picked. */
function wireTrickPicker(root, remaining) {
  const cost = root.querySelector("input[name='cost']");
  const note = root.querySelector(".spu-cost-note");
  const loc = k => game.i18n.localize(k);
  const pick = radio => {
    const d = radio.dataset;
    const variable = d.variable === "true";
    const max = Math.min(remaining, d.max === "" ? remaining : Number(d.max));
    cost.value = d.start;
    cost.min = d.min;
    cost.max = max;
    cost.readOnly = !variable;
    cost.classList.toggle("fixed", !variable);
    if ( note ) note.textContent = variable
      ? game.i18n.format("SPU.Card.costVariable", { min: Math.max(1, Number(d.min)), max })
      : loc("SPU.Card.costFixed");
  };
  for ( const radio of root.querySelectorAll("input[name='trick']") ) radio.addEventListener("change", () => pick(radio));
  // A Trick named by hand is priced by hand.
  root.querySelector("input[name='name']")?.addEventListener("input", event => {
    if ( !event.currentTarget.value.trim() ) return;
    for ( const r of root.querySelectorAll("input[name='trick']:checked") ) r.checked = false;
    cost.readOnly = false;
    cost.classList.remove("fixed");
    cost.min = 0;
    cost.max = remaining;
    if ( !cost.value ) cost.value = 1;
    if ( note ) note.textContent = loc("SPU.Card.costHint");
  });
  const search = root.querySelector("input[name='spuSearch']");
  const source = root.querySelector("select[name='spuSource']");
  const filter = () => {
    const words = (search?.value ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    const from = source?.value ?? "";
    for ( const group of root.querySelectorAll(".spu-trick-list details.group") ) {
      let shown = 0;
      for ( const section of group.querySelectorAll(".spu-trick-section") ) {
        let inSection = 0;
        for ( const r of section.querySelectorAll(".spu-trick-row") ) {
          const hay = r.dataset.search ?? "";
          const ok = (!from || (r.dataset.source === from)) && words.every(w => hay.includes(w));
          r.hidden = !ok;
          if ( ok ) inSection++;
        }
        section.hidden = !inSection;
        shown += inSection;
      }
      group.hidden = !shown;
      group.querySelector(".count").textContent = shown;
      if ( words.length && shown ) group.open = true;
    }
  };
  search?.addEventListener("input", filter);
  source?.addEventListener("change", filter);
  search?.focus();
}

/** Ask which Trick to buy with the hits that are left. */
export async function chooseTrick(message, remaining) {
  const loc = k => game.i18n.localize(k);
  const actor = ChatMessage.implementation.getSpeakerActor(message.speaker);
  const { groups, sources, options } = await trickChoices(actor, remaining);
  const content = await foundry.applications.handlebars.renderTemplate(tpl("dialog/trick"), {
    groups, sources, remaining, left: game.i18n.format("SPU.Card.leftToSpend", { n: remaining })
  });
  const data = await foundry.applications.api.DialogV2.input({
    window: { title: loc("SPU.Card.buyTrick"), icon: "spu-d10" },
    classes: ["spu", "spu-dialog"],
    position: { width: 560 },
    content,
    ok: { label: loc("SPU.Card.buy"), icon: "fa-solid fa-check" },
    render: (event, dialog) => wireTrickPicker(dialog.element, remaining),
    rejectClose: false
  });
  if ( !data ) return null;
  const found = options.find(o => o.uuid === data.trick);
  const name = String(data.name ?? "").trim() || found?.name;
  if ( !name ) return null;
  const own = found && (name === found.name);
  if ( own && found.blocked ) { ui.notifications.warn(found.warning); return null; }
  if ( own && found.warning ) ui.notifications.info(found.warning);
  // A fixed cost is the cost; a cost chosen when bought stays inside what the Trick allows.
  let cost;
  if ( own && !found.variable ) cost = found.start;
  else if ( own ) {
    const max = found.max === "" ? remaining : Number(found.max);
    cost = Math.min(max, Math.max(Math.max(1, found.min), Math.floor(Number(data.cost) || found.start)));
  }
  else cost = Math.max(0, Math.floor(Number(data.cost) || 1));
  if ( cost > remaining ) {
    ui.notifications.warn(game.i18n.format("SPU.Card.notEnough", { need: cost, have: remaining }));
    return null;
  }
  // A Trick named by hand is not tied to an item.
  return { name, cost, uuid: own ? found.uuid : "", hint: own ? [found.requires, found.hint].filter(Boolean).join(" — ") : "" };
}

/** Ask for a Complication to add to a roll that is already on the table. */
async function askComplication() {
  const loc = k => game.i18n.localize(k);
  const options = [1, 2, 3].map(n => `<option value="${n}">${loc(`SPU.Complication.${n}`)}</option>`).join("");
  const data = await foundry.applications.api.DialogV2.input({
    window: { title: loc("SPU.Card.addComplication"), icon: "spu-d10" },
    classes: ["spu", "spu-dialog"],
    content: `<div class="spu-roll-form"><div class="form-group"><label>${loc("SPU.Card.complicationName")}</label><input type="text" name="name" value="" autofocus></div>
      <div class="form-group"><label>${loc("SPU.Roll.complication")}</label><select name="rating">${options}</select></div></div>`,
    ok: { label: loc("SPU.Card.add"), icon: "fa-solid fa-plus" },
    rejectClose: false
  });
  if ( !data ) return null;
  return { name: String(data.name ?? "").trim(), rating: Math.max(1, Math.min(3, Number(data.rating) || 1)) };
}

/** Wire the buttons of roll cards: buy off the Complication, buy Tricks, take one back. */
export function setupRollCards() {
  Hooks.on("renderChatMessageHTML", (message, html) => {
    const buttons = html.querySelectorAll("[data-spu-card]");
    if ( !buttons.length ) return;
    const flags = message.flags?.[SYSTEM_ID];
    if ( !flags?.card || !(message.isAuthor || game.user.isGM) ) { for ( const b of buttons ) b.remove(); return; }
    for ( const button of buttons ) button.addEventListener("click", async event => {
      event.preventDefault();
      const { card } = message.flags[SYSTEM_ID];
      const result = foundry.utils.deepClone(message.flags[SYSTEM_ID].roll);
      const state = foundry.utils.deepClone(message.flags[SYSTEM_ID].state ?? { bought: [], tricks: [] });
      const spend = spending(result, state);
      const comps = complicationsOf(result, state);
      result.complications = comps.list;
      state.bought = comps.bought;
      const index = Number(button.dataset.index);
      switch ( button.dataset.spuCard ) {
        case "complication": {
          const largest = comps.rule === "largest";
          if ( state.bought[index] ) {
            // Taking one back under "the largest settles all" takes them all back.
            if ( largest ) state.bought = state.bought.map(() => false);
            else state.bought[index] = false;
            break;
          }
          const cost = largest ? Math.max(0, complicationCost(comps.list, "largest") - spend.complication) : comps.list[index].rating;
          if ( spend.remaining < cost ) return ui.notifications.warn(game.i18n.format("SPU.Card.notEnough", { need: cost, have: spend.remaining }));
          if ( largest ) state.bought = state.bought.map(() => true);
          else state.bought[index] = true;
          break;
        }
        case "addComplication": {
          const added = await askComplication();
          if ( !added ) return;
          result.complications.push(added);
          state.bought.push(false);
          result.complication = complicationCost(result.complications, comps.rule);
          break;
        }
        case "trick": {
          const trick = await chooseTrick(message, spend.remaining);
          if ( !trick ) return;
          state.tricks.push(trick);
          break;
        }
        case "remove":
          state.tricks.splice(index, 1);
          break;
        default: return;
      }
      await message.update({ content: await renderCard({ ...card, result }, state), [`flags.${SYSTEM_ID}.state`]: state, [`flags.${SYSTEM_ID}.roll`]: result, [`flags.${SYSTEM_ID}.card.result`]: result });
    });
  });
}
