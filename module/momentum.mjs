import { SPU, SYSTEM_ID } from "./config.mjs";

/**
 * Momentum: the pool every player shares (Core Manual p.21, At the Gates p.123).
 * The number lives in a world setting. Players change it through the Gamemaster's client over the socket.
 */

const SOCKET = `system.${SYSTEM_ID}`;
let box = null;

export const Momentum = {
  /** Points in the pool now. */
  get value() { return game.settings.get(SYSTEM_ID, "momentum"); },

  /** Players at the table, the Storyguide included. */
  get players() {
    const set = game.settings.get(SYSTEM_ID, "momentumPlayers");
    return set > 0 ? set : game.users.size;
  },

  /** The most the pool can hold, or null when the world's game sets no limit. */
  get max() {
    const cap = SPU.games[game.settings.get(SYSTEM_ID, "gameLine")]?.momentumCap;
    return cap ? cap * this.players : null;
  },

  /** The pool is at least half of twice the number of players: Readiness effects apply. */
  get ready() { return this.value >= this.players; },

  /** The pool is empty: Desperation effects apply. */
  get desperate() { return this.value === 0; },

  /** Add to the pool, or take from it with a negative number. Returns false when nobody can apply it. */
  async change(delta) {
    delta = Math.trunc(Number(delta) || 0);
    if ( !delta ) return true;
    if ( game.user.isGM ) { await apply(delta); return true; }
    if ( !game.users.activeGM ) {
      ui.notifications.warn("SPU.Momentum.noGM", { localize: true });
      return false;
    }
    game.socket.emit(SOCKET, { type: "momentum", delta });
    return true;
  },

  /** Take points from the pool if it has them. */
  async spend(amount) {
    if ( this.value < amount ) {
      ui.notifications.warn(game.i18n.format("SPU.Momentum.notEnough", { need: amount, have: this.value }));
      return false;
    }
    return this.change(-amount);
  },

  /** A new session starts with one point for every player. */
  async newSession() { return this.change(this.players - this.value); }
};

async function apply(delta) {
  const max = Momentum.max ?? Infinity;
  const value = Math.max(0, Math.min(max, Momentum.value + delta));
  await game.settings.set(SYSTEM_ID, "momentum", value);
}

/** Redraw the box and every open actor sheet. */
function refresh() {
  draw();
  refreshSheets();
}

/**
 * Redraw the open actor sheets that show a shared number (Momentum, the Kaos level). A sheet with a text editor
 * open is left alone: drawing it again would close the editor under the writer's hands.
 */
export function refreshSheets() {
  for ( const app of foundry.applications.instances.values() ) {
    if ( (app.document?.documentName !== "Actor") || !app.rendered ) continue;
    if ( app.element?.querySelector("prose-mirror[open], .editor.active, textarea:focus, input:focus") ) continue;
    app.render();
  }
}

/** Settings. Call in init. */
export function registerMomentum() {
  game.settings.register(SYSTEM_ID, "momentum", { scope: "world", config: false, type: Number, default: 0, onChange: refresh });
  game.settings.register(SYSTEM_ID, "momentumPlayers", {
    name: "SPU.Settings.momentumPlayers.name", hint: "SPU.Settings.momentumPlayers.hint",
    scope: "world", config: true, type: Number, default: 0, onChange: refresh
  });
  game.settings.register(SYSTEM_ID, "momentumAuto", {
    name: "SPU.Settings.momentumAuto.name", hint: "SPU.Settings.momentumAuto.hint",
    scope: "world", config: true, type: Boolean, default: true
  });
  game.settings.register(SYSTEM_ID, "momentumBox", { scope: "client", config: false, type: Object, default: {} });
}

/** The box at the bottom of the screen. Call in ready. */
export function setupMomentum() {
  game.socket.on(SOCKET, data => {
    if ( (data?.type === "momentum") && game.users.activeGM?.isSelf ) apply(Math.trunc(Number(data.delta) || 0));
  });

  box = document.createElement("div");
  box.id = "spu-momentum";
  const at = game.settings.get(SYSTEM_ID, "momentumBox");
  if ( Number.isFinite(at.left) && Number.isFinite(at.bottom) ) Object.assign(box.style, { left: `${at.left}px`, bottom: `${at.bottom}px` });
  document.body.append(box);

  box.addEventListener("click", event => {
    const button = event.target.closest("button[data-momentum]");
    if ( !button ) return;
    if ( button.dataset.momentum === "session" ) Momentum.newSession();
    else Momentum.change(Number(button.dataset.momentum));
  });

  // Drag the box by its label; it stays where you leave it.
  box.addEventListener("pointerdown", event => {
    if ( !event.target.closest(".grip") ) return;
    event.preventDefault();
    const start = { x: event.clientX, y: event.clientY, rect: box.getBoundingClientRect() };
    const move = e => {
      const left = Math.max(0, Math.min(window.innerWidth - start.rect.width, start.rect.left + e.clientX - start.x));
      const bottom = Math.max(0, Math.min(window.innerHeight - start.rect.height, window.innerHeight - start.rect.bottom - (e.clientY - start.y)));
      Object.assign(box.style, { left: `${left}px`, bottom: `${bottom}px` });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      game.settings.set(SYSTEM_ID, "momentumBox", { left: parseFloat(box.style.left), bottom: parseFloat(box.style.bottom) });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  });
  draw();

  // Buttons on a failed roll's chat card.
  Hooks.on("renderChatMessageHTML", (message, html) => {
    const used = message.getFlag(SYSTEM_ID, "momentumUsed");
    if ( used || !(message.isAuthor || game.user.isGM) ) html.querySelector(".spu-momentum-buttons:has(button[data-spu-momentum]), .spu-momentum-buttons:has(button[disabled])")?.remove();
    for ( const button of html.querySelectorAll("button[data-spu-momentum]") ) {
      if ( used || !(message.isAuthor || game.user.isGM) ) { button.remove(); continue; }
      button.addEventListener("click", async () => {
        const kind = button.dataset.spuMomentum;
        // The point a failure added goes back if the failure is bought off: it never was a failure.
        const added = message.getFlag(SYSTEM_ID, "momentumAdded") ?? 0;
        let done;
        if ( kind === "rescue" ) {
          if ( Momentum.value - added < 2 ) return ui.notifications.warn(game.i18n.format("SPU.Momentum.notEnough", { need: 2, have: Math.max(0, Momentum.value - added) }));
          done = await Momentum.change(-(2 + added));
        }
        else done = await Momentum.change(1);
        if ( !done ) return;
        await message.update({ [`flags.${SYSTEM_ID}.momentumUsed`]: kind });
        await ChatMessage.create({
          speaker: message.speaker,
          content: `<p class="spu-momentum-note">${game.i18n.localize(`SPU.Momentum.${kind}Done`)}</p>`
        });
      });
    }
  });
}

function draw() {
  if ( !box ) return;
  const loc = k => game.i18n.localize(k);
  const { value, max, players } = Momentum;
  const state = Momentum.desperate ? "desperate" : (Momentum.ready ? "ready" : "");
  box.className = state;
  box.innerHTML = `
    <span class="grip" data-tooltip="${loc("SPU.Momentum.drag")}">${loc("SPU.Momentum.label")}</span>
    <button type="button" data-momentum="-1" data-tooltip="${loc("SPU.Momentum.spendOne")}" ${value < 1 ? "disabled" : ""}>&minus;</button>
    <strong>${value}</strong>${max ? `<span class="max">/ ${max}</span>` : ""}
    <button type="button" data-momentum="1" data-tooltip="${loc("SPU.Momentum.addOne")}" ${(max && value >= max) ? "disabled" : ""}>+</button>
    ${game.user.isGM ? `<button type="button" class="session" data-momentum="session" data-tooltip="${game.i18n.format("SPU.Momentum.session", { players })}"><i class="fa-solid fa-rotate-left" inert></i></button>` : ""}
    ${state ? `<em>${loc(`SPU.Momentum.${state}`)}</em>` : ""}`;
}
