/**
 * The pickers of the roll window: Enhancements and Complications.
 * Each is a row of tags for what has been chosen, and under it a field to search what the character's items offer
 * or to write one in. Nobody has to know their sheet by heart: clicking into the field lists every Enhancement the
 * character has, with what it is for.
 */

const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if ( cls ) node.className = cls;
  if ( text !== undefined ) node.textContent = text;
  return node;
};

/**
 * Which of the chosen Enhancements count: the highest of those that do not stack, and every one that stacks
 * (Core Manual p.18). The total is never more than `max`.
 * @param {{value: number, stacking: boolean}[]} picks
 * @returns {{total: number, raw: number, counted: Set<number>}}   `counted` holds the indexes that are added.
 */
export function tallyEnhancements(picks, max = 5) {
  const counted = new Set();
  let best = -1;
  picks.forEach((p, i) => {
    if ( p.stacking ) counted.add(i);
    else if ( (best < 0) || (p.value > picks[best].value) ) best = i;
  });
  if ( best >= 0 ) counted.add(best);
  const raw = [...counted].reduce((n, i) => n + picks[i].value, 0);
  return { total: Math.min(max, raw), raw, counted };
}

/**
 * Bring the pickers of a roll window to life.
 * @param {HTMLElement} root
 * @param {object} options
 * @param {object[]} options.offered          What the actor's items offer: {key, label, value, stacking, hint, item, off}.
 * @param {object[]} options.enhancements     Chosen to begin with.
 * @param {object[]} options.complications    Chosen to begin with: {name, rating}.
 * @param {number} options.max                The most Enhancement a roll can have.
 * @param {Function} options.loc              game.i18n.localize
 * @param {Function} options.format           game.i18n.format
 */
export function setupRollPickers(root, { offered = [], enhancements = [], complications = [], max = 5, loc, format }) {
  enhancementPicker(root.querySelector(".spu-picker.enhancements"), { offered, picks: enhancements.map(e => ({ ...e })), max, loc, format });
  complicationPicker(root.querySelector(".spu-picker.complications"), { picks: complications.map(c => ({ ...c })), loc });
}

/* -------------------------------------------- */

function enhancementPicker(box, { offered, picks, max, loc, format }) {
  if ( !box ) return;
  const tags = box.querySelector(".tags");
  const search = box.querySelector("input.search");
  const amount = box.querySelector("input.amount");
  const stacks = box.querySelector("input.stacks");
  const menu = box.querySelector(".menu");
  const store = box.querySelector("input[type='hidden']");
  const total = box.querySelector(".total");

  const drawTags = () => {
    tags.replaceChildren();
    const tally = tallyEnhancements(picks, max);
    picks.forEach((p, i) => {
      const tag = el("span", `tag${tally.counted.has(i) ? "" : " idle"}`);
      tag.append(el("strong", "", `+${p.value}`));
      if ( p.stacking ) { const icon = el("i", "fa-solid fa-layer-group"); icon.dataset.tooltip = loc("SPU.Roll.stacks"); tag.append(icon); }
      tag.append(el("span", "name", p.label));
      const tip = [p.item && (p.item !== p.label) ? p.item : "", p.hint, tally.counted.has(i) ? "" : loc("SPU.Roll.notCounted")].filter(Boolean).join(" — ");
      if ( tip ) tag.dataset.tooltip = tip;
      const x = el("a", "remove");
      x.append(el("i", "fa-solid fa-xmark"));
      x.setAttribute("aria-label", loc("SPU.Roll.remove"));
      x.addEventListener("click", () => { picks.splice(i, 1); drawTags(); drawMenu(); });
      tag.append(x);
      tags.append(tag);
    });
    store.value = JSON.stringify(picks);
    total.textContent = picks.length
      ? ((tally.raw > tally.total) ? format("SPU.Roll.pickedTotalCapped", { n: tally.total, raw: tally.raw }) : format("SPU.Roll.pickedTotal", { n: tally.total }))
      : "";
  };

  const drawMenu = () => {
    const q = search.value.trim().toLowerCase();
    // One that does not stack can be chosen once; one that stacks, as often as it applies.
    const open = offered.filter(o => (o.stacking || !picks.some(p => p.key === o.key))
      && (!q || `${o.label} ${o.item} ${o.hint}`.toLowerCase().includes(q)));
    menu.replaceChildren();
    for ( const o of open ) {
      const row = el("li", o.off ? "off" : "");
      row.tabIndex = 0;
      const top = el("div", "top");
      top.append(el("strong", "", o.label));
      const value = el("span", "value");
      if ( o.stacking ) { const icon = el("i", "fa-solid fa-layer-group"); icon.dataset.tooltip = loc("SPU.Roll.stacks"); value.append(icon); }
      value.append(document.createTextNode(` +${o.value}`));
      top.append(value);
      row.append(top);
      const about = [o.item && (o.item !== o.label) ? o.item : "", o.off ? loc("SPU.Roll.notEquipped") : ""].filter(Boolean).join(" · ");
      if ( about ) row.append(el("p", "from", about));
      if ( o.hint ) { row.append(el("p", "desc", o.hint)); row.dataset.tooltip = o.hint; row.dataset.tooltipDirection = "LEFT"; }
      const pick = () => {
        picks.push({ key: o.key, label: o.label, value: o.value, stacking: o.stacking, hint: o.hint, item: o.item });
        search.value = "";
        drawTags();
        drawMenu();
        search.focus();
      };
      // mousedown, so the pick lands before the field loses focus and the list closes.
      row.addEventListener("mousedown", event => { event.preventDefault(); pick(); });
      row.addEventListener("keydown", event => { if ( (event.key === "Enter") || (event.key === " ") ) { event.preventDefault(); pick(); } });
      menu.append(row);
    }
    if ( !open.length ) menu.append(el("li", "none", offered.length ? loc("SPU.Roll.noneLeft") : loc("SPU.Roll.noneOffered")));
  };

  const show = () => { drawMenu(); menu.hidden = false; };
  const hide = () => { menu.hidden = true; };
  hide();
  search.addEventListener("focus", show);
  search.addEventListener("input", show);
  search.addEventListener("click", show);
  box.addEventListener("focusout", event => { if ( !box.contains(event.relatedTarget) ) hide(); });
  box.addEventListener("keydown", event => { if ( event.key === "Escape" ) { hide(); event.stopPropagation(); } });

  // Write one in: the name in the field, with its value and whether it stacks.
  const add = () => {
    const name = search.value.trim();
    const value = Math.max(1, Math.min(max, Math.floor(Number(amount.value) || 1)));
    picks.push({ key: "", label: name || loc("SPU.Roll.enhancement"), value, stacking: stacks.checked, hint: "", item: "" });
    search.value = "";
    drawTags();
    hide();
  };
  box.querySelector("button.add").addEventListener("click", event => { event.preventDefault(); add(); });
  // Enter adds what is written; it must not also press the dialog's Roll button.
  search.addEventListener("keydown", event => { if ( event.key === "Enter" ) { event.preventDefault(); event.stopPropagation(); if ( search.value.trim() ) add(); } });
  amount.addEventListener("keydown", event => { if ( event.key === "Enter" ) { event.preventDefault(); event.stopPropagation(); add(); } });

  drawTags();
}

/* -------------------------------------------- */

function complicationPicker(box, { picks, loc }) {
  if ( !box ) return;
  const tags = box.querySelector(".tags");
  const name = box.querySelector("input.search");
  const level = box.querySelector("select.level");
  const store = box.querySelector("input[type='hidden']");

  const draw = () => {
    tags.replaceChildren();
    picks.forEach((p, i) => {
      const tag = el("span", "tag");
      tag.append(el("strong", "", String(p.rating)));
      tag.append(el("span", "name", p.name ? `(${p.name})` : loc(`SPU.Complication.${p.rating}`)));
      tag.dataset.tooltip = loc(`SPU.Complication.${p.rating}`);
      const x = el("a", "remove");
      x.append(el("i", "fa-solid fa-xmark"));
      x.setAttribute("aria-label", loc("SPU.Roll.remove"));
      x.addEventListener("click", () => { picks.splice(i, 1); draw(); });
      tag.append(x);
      tags.append(tag);
    });
    store.value = JSON.stringify(picks);
  };
  const add = () => {
    picks.push({ name: name.value.trim(), rating: Math.max(1, Math.min(3, Number(level.value) || 1)) });
    name.value = "";
    draw();
    name.focus();
  };
  box.querySelector("button.add").addEventListener("click", event => { event.preventDefault(); add(); });
  name.addEventListener("keydown", event => { if ( event.key === "Enter" ) { event.preventDefault(); event.stopPropagation(); add(); } });
  draw();
}
