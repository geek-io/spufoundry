import { SPU, SYSTEM_ID } from "./config.mjs";

/**
 * The system's settings, grouped under headings that say which game each group is for. Foundry lists a system's
 * settings in one block, in the order they are registered; this adds a heading over each group when the settings
 * window is drawn.
 */

/** Which game each setting belongs to; "all" for those every game uses. */
const SETTING_GAMES = {
  gameLine: "all",
  momentumPlayers: "all",
  momentumAuto: "all",
  atgLimits: "atg"
};

export function setupSettingsHeadings() {
  Hooks.on("renderSettingsConfig", (app, element) => {
    const root = element instanceof HTMLElement ? element : app.element;
    if ( !root ) return;
    root.querySelectorAll(".spu-settings-heading").forEach(h => h.remove());
    let last = null;
    const seen = new Set();
    // In the order the window lists them.
    for ( const input of root.querySelectorAll(`[name^="${SYSTEM_ID}."]`) ) {
      const key = input.name.slice(SYSTEM_ID.length + 1);
      const group = input.closest(".form-group");
      if ( !group || seen.has(group) ) continue;
      seen.add(group);
      const gameKey = SETTING_GAMES[key] ?? "all";
      if ( gameKey === last ) continue;
      const label = (gameKey === "all") ? game.i18n.localize("SPU.Settings.allGames") : game.i18n.localize(SPU.games[gameKey].label);
      const heading = document.createElement("h4");
      heading.className = "spu-settings-heading";
      heading.textContent = label;
      group.before(heading);
      last = gameKey;
    }
  });
}
