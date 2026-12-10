import { SYSTEM_ID } from "./config.mjs";
import { refreshSheets } from "./momentum.mjs";

/**
 * The World Below: the Kaos level of the place the party is in, 0 at the Surface to 3 at the Abyssal Plain and the
 * Well (p.204). The Storyguide sets it from a button among the scene controls on the left, in the Token tools, where
 * it can be changed in the middle of play; the button shows the current level. It weighs on every Sorcery.
 */

/** The four levels with the strata the book places at each, and the Complication or Enhancement each brings. */
const LEVELS = [0, 1, 2, 3];

export const kaosLevel = () => Math.max(0, Math.min(3, Number(game.settings.get(SYSTEM_ID, "kaosLevel")) || 0));

/** Settings. Call in init. The level is kept as a world setting, but set from the scene controls, not the settings. */
export function registerKaos() {
  game.settings.register(SYSTEM_ID, "kaosLevel", {
    name: "SPU.Settings.kaosLevel.name", hint: "SPU.Settings.kaosLevel.hint",
    scope: "world", config: false, type: Number, default: 0,
    onChange: () => {
      refreshSheets();
      ui.controls?.render({ reset: true });
    }
  });

  Hooks.on("getSceneControlButtons", controls => {
    const tokens = controls.tokens;
    if ( !tokens || !game.user.isGM || !kaosInUse() ) return;
    tokens.tools.spuKaos = {
      name: "spuKaos",
      order: Object.keys(tokens.tools).length + 1,
      title: game.i18n.format("SPU.Kaos.tool", { level: kaosLevel() }),
      icon: "fa-solid fa-tornado",
      button: true,
      onChange: () => pickKaos()
    };
  });

  // The level, as a number on the button.
  Hooks.on("renderSceneControls", (app, element) => {
    const root = element instanceof HTMLElement ? element : app.element;
    const button = root?.querySelector('button.tool[data-tool="spuKaos"]');
    if ( !button || button.querySelector(".spu-kaos-level") ) return;
    const badge = document.createElement("span");
    badge.className = "spu-kaos-level";
    badge.textContent = String(kaosLevel());
    button.append(badge);
  });
}

/** Whether the world plays The World Below: it is the game for new characters, or a character or settlement uses it. */
function kaosInUse() {
  if ( game.settings.get(SYSTEM_ID, "gameLine") === "twb" ) return true;
  return game.actors?.some(a => (a.type === "settlement") || (a.system?.game === "twb")) ?? false;
}

/** Ask the Storyguide for the Kaos level: one of the four, or rolled. */
export async function pickKaos() {
  const loc = k => game.i18n.localize(k);
  const current = kaosLevel();
  const buttons = LEVELS.map(n => ({
    action: String(n),
    label: `${n} · ${loc(`SPU.Kaos.level.${n}`)}`,
    default: n === current,
    icon: n === current ? "fa-solid fa-check" : ""
  }));
  buttons.push({ action: "roll", label: loc("SPU.Kaos.roll"), icon: "fa-solid fa-dice-d10" });
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: loc("SPU.Kaos.title"), icon: "fa-solid fa-tornado" },
    classes: ["spu-kaos-dialog"],
    content: `<p>${loc("SPU.Kaos.hint")}</p>`,
    buttons,
    rejectClose: false
  });
  if ( (choice === null) || (choice === undefined) ) return;
  const level = (choice === "roll") ? await rollKaos() : Number(choice);
  if ( Number.isInteger(level) ) await game.settings.set(SYSTEM_ID, "kaosLevel", level);
}

/** Roll 6 dice; the hits are the level, at most 3 (p.204). The roll is shown to the Storyguide only. */
async function rollKaos() {
  const roll = await new Roll("6d10").evaluate();
  const hits = roll.dice[0].results.reduce((n, r) => n + (r.result >= 10 ? 2 : (r.result >= 8 ? 1 : 0)), 0);
  const level = Math.min(3, hits);
  await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ alias: game.i18n.localize("SPU.Kaos.title") }),
    flavor: game.i18n.format("SPU.Kaos.rolled", { hits, level })
  }, { rollMode: CONST.DICE_ROLL_MODES.PRIVATE });
  return level;
}
