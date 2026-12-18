/**
 * The Character Builder: pick a Storypath Ultra game, then follow its character creation steps one at a time.
 *
 * Nothing is written to the world while a draft is being worked on. "Save to chat" puts the draft on a chat card
 * whispered to the Storyguide and the player; the player who saved it and any Storyguide can open it again from
 * there. "Submit to the Storyguide" marks it as waiting for approval. Only a Storyguide can turn the draft into a
 * character in the Actors tab, which locks the card.
 */

import { SPU, SYSTEM_ID } from "../config.mjs";
import { rulesetOf } from "../antagonist-tiers.mjs";
import { fillEnhancements } from "../enhancement-reader.mjs";
import { skillTooltip, attributeTooltip } from "../skill-notes.mjs";
import { normName, sameName } from "../prerequisites.mjs";
import { GAMES, GAME_KEYS, REVIEW, ARENAS, ATTRIBUTE_KEYS, SKILL_KEYS, stepKeys, slotOf, emptyDraft, normalizeDraft, rankOf, groupBudget, groupSpent,
  entryMatches, pathMatches, followsPick, slotGrants, totals, initiative, checkDraft, canOpenDraft, cardState, draftCard, exportDraft,
  CONTACT_TAGS, contactTagOptions, choiceOptions, narrowed, reconcile, advantageText, sheetOf, traitNames, entryState, tidyText, generatorOptions } from "./rules.mjs";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const FLAG = "characterBuilder";
const GAME_STEP = "game";
const TYPES = ["path", "edge", "spell", "technique", "equipment"];
const LIBRARY_LIMIT = 80;
const PATH_EXTRAS = ["prerequisites", "techniques", "art", "magic", "secretSpell", "equipment"];
const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
const has = key => game.i18n.has(key);
const esc = value => Handlebars.escapeExpression(String(value ?? ""));
const strip = h => String(h ?? "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const int = value => Math.trunc(Number(value) || 0);
const sum = values => values.reduce((n, v) => n + int(v), 0);
const dots = n => "•".repeat(Math.max(0, n));
const cardFlags = message => message?.flags?.[SYSTEM_ID]?.[FLAG] ?? null;
/** How a count reads against its budget: short of it, over it, or on it. */
const countClass = (spent, budget) => (budget === null || spent === budget ? "" : spent > budget ? "over" : "off");

/* -------------------------------------------- */
/*  What the builder offers                     */
/* -------------------------------------------- */

let catalogPromise = null;
/**
 * Every Path, Edge, spell, technique and piece of equipment in the world and in the compendiums this user can
 * see, with the game each belongs to and the group its book sorts it into.
 */
async function loadCatalog() {
  const out = [];
  const add = (uuid, name, type, sys, where, packTitle, folder) => {
    const own = ["path", "spell"].includes(type) ? sys?.game : "";
    const text = strip(sys?.description);
    out.push({
      uuid, name, type, where, game: own || rulesetOf(packTitle, sys?.source) || "",
      category: sys?.category || (folder ?? []).join(" › "), kind: sys?.kind ?? "", pillar: sys?.pillar ?? "", block: sys?.block ?? "", art: sys?.art ?? "",
      rating: int(sys?.rating), prerequisites: sys?.prerequisites ?? "", skills: [...(sys?.skills ?? [])], arenas: sys?.arenas ?? "", contacts: sys?.contacts ?? "",
      hint: text.slice(0, 360) + (text.length > 360 ? "…" : ""),
      // The whole text, for reading before choosing; and what a Path says about techniques, magic and gear.
      description: String(sys?.description ?? ""), magic: sys?.magic ?? "", techniques: sys?.techniques ?? "", equipment: sys?.equipment ?? "",
      echelon: int(sys?.echelon),
      // What a Path says it teaches or opens, shown under it when it is chosen.
      extras: type === "path" ? PATH_EXTRAS.filter(k => sys?.[k]).map(k => ({ label: t(k === "prerequisites" ? "SPU.Item.prerequisites" : `SPU.Item.path.${k}`), value: sys[k] })) : []
    });
  };
  for ( const i of game.items.filter(i => TYPES.includes(i.type) && i.testUserPermission(game.user, "OBSERVER")) ) {
    add(i.uuid, i.name, i.type, i.system, t("SPU.Builder.world"), "", i.getFlag(SYSTEM_ID, "folder"));
  }
  const fields = ["folder", "system.source", "system.game", "system.category", "system.kind", "system.pillar", "system.block", "system.art", "system.rating",
    "system.prerequisites", "system.skills", "system.arenas", "system.contacts", "system.description", "system.techniques", "system.magic", "system.secretSpell", "system.equipment", "system.echelon",
    `flags.${SYSTEM_ID}.folder`];
  for ( const pack of game.packs ) {
    if ( (pack.documentName !== "Item") || !pack.testUserPermission(game.user, "OBSERVER") ) continue;
    const index = await pack.getIndex({ fields });
    const pathOf = id => { const names = []; let f = id ? pack.folders.get(id) : null; while ( f ) { names.unshift(f.name); f = f.folder; } return names.slice(1); };
    for ( const e of index ) if ( TYPES.includes(e.type) ) add(e.uuid, e.name, e.type, e.system, pack.title, pack.title, e.flags?.[SYSTEM_ID]?.folder ?? pathOf(e.folder));
  }
  out.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  // What a prerequisites line can name: a trait, a Path, or another Edge, spell or technique.
  const names = types => new Set(out.filter(e => types.includes(e.type)).map(e => normName(e.name)));
  const traits = traitNames(t), paths = names(["path"]), items = names(["edge", "spell", "technique"]);
  const known = { trait: n => traits.has(normName(n)), path: n => paths.has(normName(n)), item: n => items.has(normName(n)) };
  return { list: out, byUuid: new Map(out.map(e => [e.uuid, e])), known };
}
const catalog = () => (catalogPromise ??= loadCatalog());

/* -------------------------------------------- */
/*  The window                                  */
/* -------------------------------------------- */

export class SPUCharacterBuilder extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    tag: "form",
    classes: ["spu", "spu-chb"],
    window: { title: "SPU.CB.title", icon: "fa-solid fa-user-pen", resizable: true },
    position: { width: 1000, height: 820 },
    form: { handler: SPUCharacterBuilder.#onForm, submitOnChange: true, closeOnSubmit: false },
    actions: {
      goto: SPUCharacterBuilder.#onGoto, next: SPUCharacterBuilder.#onNext, back: SPUCharacterBuilder.#onBack,
      pickImage: SPUCharacterBuilder.#onPickImage, tokenizer: SPUCharacterBuilder.#onTokenizer, tokenizer2: SPUCharacterBuilder.#onTokenizer2,
      addContact: SPUCharacterBuilder.#onAddContact, removeContact: SPUCharacterBuilder.#onRemoveContact,
      addBond: SPUCharacterBuilder.#onAddBond, removeBond: SPUCharacterBuilder.#onRemoveBond,
      addPick: SPUCharacterBuilder.#onAddPick, removePick: SPUCharacterBuilder.#onRemovePick,
      pickPath: SPUCharacterBuilder.#onPickPath, setChoice: SPUCharacterBuilder.#onSetChoice, setTag: SPUCharacterBuilder.#onSetTag,
      inspect: SPUCharacterBuilder.#onInspect, refresh: SPUCharacterBuilder.#onRefresh,
      save: SPUCharacterBuilder.#onSave, submit: SPUCharacterBuilder.#onSubmit, sendBack: SPUCharacterBuilder.#onSendBack,
      createActor: SPUCharacterBuilder.#onCreateActor, openActor: SPUCharacterBuilder.#onOpenActor
    }
  };

  static PARTS = { main: { template: `systems/${SYSTEM_ID}/templates/apps/character-builder.hbs`, scrollable: [".spu-chb-steps", ".spu-chb-main"] } };

  static #open = new Map();

  /**
   * Open the builder: a blank draft, or the one saved on a chat card.
   * @param {object} [options]
   * @param {ChatMessage} [options.message]
   */
  static open({ message = null } = {}) {
    if ( message ) {
      const flags = cardFlags(message);
      if ( !flags ) return ui.notifications.warn(t("SPU.CB.warn.noDraft"));
      if ( !canOpenDraft(game.user, flags.ownerId, message.author?.id) ) return ui.notifications.warn(t("SPU.CB.warn.notYours"));
      const existing = this.#open.get(message.id);
      if ( existing?.rendered ) return existing.render({ force: true });
    }
    const app = new this({ message });
    if ( message ) this.#open.set(message.id, app);
    return app.render({ force: true });
  }

  constructor({ message = null, ...options } = {}) {
    super({ ...options, id: `spu-character-builder-${message?.id ?? foundry.utils.randomID()}` });
    const flags = cardFlags(message);
    let saved = null;
    try { saved = flags ? JSON.parse(flags.draftJSON ?? "null") : null; } catch { saved = null; }
    this.messageId = message?.id ?? null;
    this.draft = saved ? normalizeDraft(saved) : emptyDraft(game.settings.get(SYSTEM_ID, "gameLine"));
    this.ownerId = flags?.ownerId ?? game.user.id;
    this.gmNote = flags?.gmNote ?? "";
    this.status = flags?.status === "created" ? "created" : "draft";
    this.submitted = Boolean(flags?.submitted);
    this.actorUuid = flags?.actorUuid ?? "";
    this.actorName = flags?.actorName ?? "";
    // A saved draft opens on its review; a new one on the choice of game.
    this.step = saved ? REVIEW : GAME_STEP;
    this.dirty = false;
    this.filters = { allGames: false, unmet: false, search: {}, category: {} };
  }

  get locked() { return this.status === "created"; }
  get ownerName() { return game.users.get(this.ownerId)?.name ?? t("SPU.CB.unknownPlayer"); }
  get spec() { return GAMES[this.draft.game]; }
  touch() { this.dirty = true; }

  /* -------------------------------------------- */
  /*  Drawing                                     */
  /* -------------------------------------------- */

  /** @override */
  async _prepareContext() {
    const cat = this.catalog = await catalog();
    const lookup = uuid => cat.byUuid.get(uuid) ?? null;
    const draft = this.draft, spec = this.spec, g = draft.game;
    // What follows from earlier choices: a Profession's technique and gear, a Keystone of the chosen Pillar.
    if ( !this.locked && reconcile(draft, { list: cat.list, lookup }) ) this.touch();
    const check = checkDraft(draft, { lookup, known: cat.known, t });
    const keys = [GAME_STEP, ...stepKeys(g)];
    if ( !keys.includes(this.step) ) this.step = GAME_STEP;
    const at = keys.indexOf(this.step);
    const steps = keys.map((key, i) => {
      const count = key === GAME_STEP ? 0 : key === REVIEW ? check.count : check.issues[key].length;
      const title = key === GAME_STEP ? t("SPU.CB.step.game") : key === REVIEW ? t("SPU.CB.step.review") : t(`SPU.CB.${g}.step.${key}.title`);
      return { key, n: i, title, active: key === this.step, badge: count ? String(count) : "✓", todo: count > 0 };
    });
    const step = spec.steps.find(s => s.key === this.step);
    const context = {
      steps, locked: this.locked, isGM: game.user.isGM, dirty: this.dirty, saved: Boolean(this.messageId), submitted: this.submitted && !this.locked,
      gameLabel: t(SPU.games[g].label), logo: SPU.games[g].logo ?? SPU.logo, draftGame: SPU.games[g].draft,
      isGameStep: this.step === GAME_STEP, isReview: this.step === REVIEW,
      title: steps[at].title, stepNumber: at, hasBack: at > 0, hasNext: at < keys.length - 1,
      rule: step ? t(`SPU.CB.${g}.step.${step.key}.rule`) : "",
      issues: step ? check.issues[step.key] : [],
      state: t(`SPU.CB.state.${cardState({ status: this.status, submitted: this.submitted }, check.complete)}`),
      ownerName: this.ownerName, allGames: this.filters.allGames, showUnmet: this.filters.unmet,
      hasPicks: Boolean(step?.parts.some(p => p.type === "picks")),
      tagOptions: contactTagOptions(t)
    };
    if ( context.isGameStep ) {
      context.games = GAME_KEYS.map(key => ({ value: key, label: t(SPU.games[key].label), selected: key === g }));
      context.gameSteps = spec.steps.map((s, i) => ({ n: i + 1, title: t(`SPU.CB.${g}.step.${s.key}.title`) }));
      context.catalogCount = cat.list.filter(e => e.game === g).length;
    }
    if ( step ) context.parts = step.parts.map(part => this.#part(part, lookup));
    if ( context.isReview ) context.review = this.#review(check, lookup);
    return context;
  }

  /** The Paths, Edges and so on of this game (or of every game, when asked). */
  #offered() {
    return this.catalog.list.filter(e => this.filters.allGames || !e.game || (e.game === this.draft.game));
  }

  /** A contact's row: one tag for each of its dots. */
  #contact(c, index) {
    const tags = c.tags.split(",").map(x => x.trim()).filter(Boolean);
    return { ...c, index, tagSlots: Array.from({ length: c.rating }, (_, n) => {
      const value = tags[n] ?? "", key = CONTACT_TAGS.find(k => sameName(t(`SPU.CB.tag.${k}.label`), value));
      return { index, n, value, hint: key ? t(`SPU.CB.tag.${key}.hint`) : "", own: value && !key ? value : "" };
    }) };
  }

  /** What hovering over a Path or a list row shows: the whole entry, to read and scroll before choosing. */
  #previewHTML(e) {
    const line = (label, value) => (value ? `<p><em>${esc(label)}:</em> ${esc(value)}</p>` : "");
    const group = e.category || (e.type === "spell" ? [e.pillar, e.block].filter(Boolean).join(" › ") : e.art);
    return `<header><strong>${esc(e.name)}</strong>${e.rating && (e.type !== "path") ? ` <span class="rating">${dots(e.rating)}</span>` : ""}<small>${esc([group, e.where].filter(Boolean).join(" · "))}</small></header>`
      + `<div class="facts">${line(t("SPU.Item.prerequisites"), e.type === "path" ? "" : e.prerequisites)}`
      + line(t("SPU.Section.skills"), e.skills.map(k => t(`SPU.Skill.${k}`)).join(", ")) + line(t("SPU.Section.attributes"), e.arenas)
      + e.extras.map(x => line(x.label, x.value)).join("") + "</div>"
      + `<div class="text">${tidyText(e.description) || `<p class="hint">${esc(t("SPU.CB.noText"))}</p>`}</div>`;
  }

  #preview = null;
  #previewTimer = null;
  #hidePreview(now = false) {
    clearTimeout(this.#previewTimer);
    const close = () => { this.#preview?.remove(); this.#preview = null; };
    if ( now ) close(); else this.#previewTimer = setTimeout(close, 180);
  }
  /** Show an entry beside the row or card under the pointer. It stays while the pointer is on it, so it can be scrolled. */
  #showPreview(target) {
    const entry = this.catalog?.byUuid.get(target.dataset.preview);
    if ( !entry ) return;
    clearTimeout(this.#previewTimer);
    if ( this.#preview?.dataset.uuid === entry.uuid ) return;
    this.#preview?.remove();
    const box = this.#preview = document.createElement("aside");
    box.className = `spu spu-chb-preview ${this.draft.game}`;
    // The card stands outside the window: give it the window's colours, which are those of the draft's game.
    const worn = getComputedStyle(this.element);
    for ( const key of ["bg", "panel", "panel-2", "line", "text", "muted", "primary", "accent", "title-font"] ) {
      const value = worn.getPropertyValue(`--spu-${key}`);
      if ( value ) box.style.setProperty(`--spu-${key}`, value);
    }
    box.dataset.uuid = entry.uuid;
    box.innerHTML = this.#previewHTML(entry);
    box.addEventListener("pointerenter", () => clearTimeout(this.#previewTimer));
    box.addEventListener("pointerleave", () => this.#hidePreview());
    document.body.append(box);
    const at = target.getBoundingClientRect(), size = box.getBoundingClientRect(), gap = 6;
    const left = at.left - size.width - gap >= 4 ? at.left - size.width - gap : Math.min(at.right + gap, window.innerWidth - size.width - 4);
    box.style.left = `${Math.max(4, left)}px`;
    box.style.top = `${Math.max(4, Math.min(at.top, window.innerHeight - size.height - 4))}px`;
  }

  /** One part of a step, ready for the template. */
  #part(part, lookup) {
    const draft = this.draft, spec = this.spec, g = draft.game, sums = totals(draft);
    const out = { [`is_${part.type}`]: true };
    if ( part.type === "identity" ) {
      // The token-making modules, when the world has them, make the portrait and the token in one go.
      return { ...out, name: draft.name, concept: draft.concept, img: draft.img || SPU.actorIcons.character, token: draft.token,
        tokenizer: Boolean(game.modules.get("vtta-tokenizer")?.active && globalThis.Tokenizer?.launch),
        tokenizer2: Boolean(game.modules.get("tokenizer-2")?.active && globalThis.Tokenizer2?.openEditorStandalone) };
    }

    if ( part.type === "path" ) {
      const s = slotOf(g, part.slot), path = draft.paths[part.slot], grants = slotGrants(draft, part.slot, lookup);
      const base = `paths.${part.slot}`;
      const offered = this.#offered();
      const picks = s.picks.map(p => {
        const earlier = p.follows ? path.picks[p.follows]?.name : s.follows ? draft.paths[s.follows].picks.path?.name : "";
        let options = offered.filter(e => pathMatches(e, p));
        // Families of the chosen Lineage, Houses of the chosen heritage; all of them when none are named for it.
        const narrowedTo = earlier ? options.filter(e => followsPick(e, earlier)) : options;
        if ( narrowedTo.length ) options = narrowedTo;
        const chosen = path.picks[p.key], entry = lookup(chosen.uuid);
        const groups = new Map();
        for ( const e of options ) {
          if ( !groups.has(e.category) ) groups.set(e.category, []);
          groups.get(e.category).push({ uuid: e.uuid, name: e.name, other: e.game !== g ? e.where : "", selected: e.uuid === chosen.uuid });
        }
        const gives = !entry ? [] : [
          ...(entry.skills.length ? [{ label: t("SPU.Section.skills"), value: entry.skills.map(k => t(`SPU.Skill.${k}`)).join(", ") }] : []),
          ...(entry.arenas ? [{ label: t("SPU.Section.attributes"), value: entry.arenas }] : []),
          ...(entry.contacts ? [{ label: t("SPU.Section.contacts"), value: entry.contacts }] : []),
          ...entry.extras
        ];
        return { key: p.key, slot: part.slot, label: s.picks.length > 1 ? t(`SPU.CB.${g}.pick.${p.key}`) : t(`SPU.CB.${g}.slot.${part.slot}`), name: `${base}.picks.${p.key}`,
          uuid: chosen.uuid, written: chosen.uuid ? "" : chosen.name, missing: Boolean(chosen.uuid) && !entry, chosenName: chosen.name,
          groups: [...groups].map(([label, cards]) => ({ label, cards })), manyGroups: groups.size > 1, none: !options.length,
          // The Path in the book's own words, so the choice is made knowing what it means.
          about: tidyText(entry?.description), gives };
      });
      const skillKeys = grants.skills.length ? grants.skills : SKILL_KEYS;
      const skills = [...new Set([...skillKeys, ...Object.keys(path.skills)])].map(k => ({ key: k, label: t(`SPU.Skill.${k}`), name: `${base}.skills.${k}`, value: path.skills[k] ?? 0,
        total: sums.skills[k], over: sums.skills[k] > 5, outside: grants.skills.length > 0 && !grants.skills.includes(k), tip: skillTooltip(k, g) }));
      const arenas = ARENAS.map(arena => {
        const keys = ATTRIBUTE_KEYS.filter(k => SPU.attributes[k] === arena);
        return { label: t(`SPU.Arena.${arena}`), budget: grants.arenas ? grants.arenas[arena] : null, spent: sum(keys.map(k => path.attributes[k])),
          closed: grants.arenas ? grants.arenas[arena] === 0 : false,
          cls: countClass(sum(keys.map(k => path.attributes[k])), grants.arenas ? grants.arenas[arena] : null),
          attrs: keys.map(k => ({ key: k, label: t(`SPU.Attribute.${k}`), name: `${base}.attributes.${k}`, value: path.attributes[k] ?? 0, total: sums.attributes[k], over: sums.attributes[k] > 5, tip: attributeTooltip(k, g) })) };
      });
      const ranked = spec.ranks !== false;
      const choosable = ranked && (spec.majors.length > 1) && spec.majors.includes(part.slot);
      const perPath = spec.contacts === "path";
      const contacts = draft.contacts.map((c, index) => this.#contact(c, index)).filter(c => c.path === part.slot);
      return { ...out, slot: part.slot, label: t(`SPU.CB.${g}.slot.${part.slot}`), picks, major: grants.rank === "major", choosable, ranked,
        rankLabel: t(`SPU.CB.rank.${grants.rank}`),
        skills, skillSpent: sum(Object.values(path.skills)), skillBudget: grants.budget.skills, anySkill: !grants.skills.length,
        skillClass: countClass(sum(Object.values(path.skills)), grants.budget.skills),
        arenas, attributeSpent: sum(Object.values(path.attributes)), attributeBudget: grants.arenas ? sum(Object.values(grants.arenas)) : grants.budget.attributes, freeArenas: !grants.arenas,
        attributeClass: countClass(sum(Object.values(path.attributes)), grants.arenas ? sum(Object.values(grants.arenas)) : grants.budget.attributes),
        perPath, contacts, contactSpent: sum(contacts.map(c => c.rating)), contactBudget: grants.budget.contacts, contactHints: grants.contactHints,
        contactClass: countClass(sum(contacts.map(c => c.rating)), grants.budget.contacts) };
    }

    if ( part.type === "perks" ) {
      const pick = Object.values(draft.paths[part.slot].picks)[0], entry = lookup(pick?.uuid);
      return { ...out, name: pick?.name ?? "", html: entry ? tidyText(advantageText(entry.description)) : "", chosen: Boolean(pick?.name), known: Boolean(entry) };
    }

    if ( part.type === "choices" ) {
      return { ...out, fields: part.fields.map(f => {
        const options = choiceOptions(draft, f, { list: this.catalog.list, lookup }), value = draft.fields[f.key];
        return { key: f.key, label: t(`SPU.CB.${g}.field.${f.key}`), hint: has(`SPU.CB.${g}.fieldHint.${f.key}`) ? t(`SPU.CB.${g}.fieldHint.${f.key}`) : "", value, required: f.required,
          options: options.map(o => ({ value: o, selected: sameName(o, value) })), none: !options.length, waits: Boolean(f.within) && !options.length, name: `fields.${f.key}` };
      }) };
    }

    if ( part.type === "skills" ) {
      const pathDots = Object.fromEntries(SKILL_KEYS.map(k => [k, sum(Object.values(draft.paths).map(p => p.skills[k]))]));
      const pathSkills = new Set(spec.slots.flatMap(s => slotGrants(draft, s.key, lookup).skills));
      return { ...out, spent: sum(Object.values(draft.freeSkills)), budget: draft.freeSkillBudget, cls: countClass(sum(Object.values(draft.freeSkills)), draft.freeSkillBudget),
        choices: spec.freeSkillChoices?.map(n => ({ value: n, selected: n === draft.freeSkillBudget })),
        skills: SKILL_KEYS.map(k => ({ key: k, label: t(`SPU.Skill.${k}`), name: `freeSkills.${k}`, value: draft.freeSkills[k] ?? 0, fromPaths: pathDots[k], total: sums.skills[k], over: sums.skills[k] > 5, path: pathSkills.has(k), tip: skillTooltip(k, g) })) };
    }

    if ( part.type === "contacts" ) {
      const slots = spec.slots.map(s => ({ value: s.key, label: t(`SPU.CB.${g}.slot.${s.key}`) }));
      return { ...out, spent: sum(draft.contacts.map(c => c.rating)), budget: spec.contacts, cls: countClass(sum(draft.contacts.map(c => c.rating)), spec.contacts),
        contacts: draft.contacts.map((c, index) => ({ ...this.#contact(c, index), slots: slots.map(o => ({ ...o, selected: o.value === c.path })) })) };
    }

    if ( part.type === "picks" ) {
      const def = spec.groups[part.group], budget = groupBudget(draft, part.group), chosen = draft.picks[part.group];
      const known = this.catalog.known, sheet = sheetOf(draft, t);
      const words = String(this.filters.search[part.group] ?? "").toLowerCase().split(/\s+/).filter(Boolean);
      const taken = new Set(chosen.map(p => p.uuid).filter(Boolean));
      // The book's own groups, named with their game when every game is offered.
      const groupOf = e => [this.filters.allGames && e.game ? t(SPU.games[e.game]?.label ?? "") : "",
        // Equipment goes by what it is: weapons, armor, gear, vehicles.
        e.type === "equipment" ? [t(`SPU.EquipmentKinds.${e.kind || "gear"}`), e.category].filter(Boolean).join(" › ")
          : e.category || (e.type === "spell" ? [e.pillar, e.block].filter(Boolean).join(" › ") : e.art)].filter(Boolean).join(" · ");
      const all = this.#offered().filter(e => entryMatches(e, def) && (!def.filter?.game || this.filters.allGames || (e.game === def.filter.game)) && narrowed(draft, part.group, e, lookup));
      const categories = [...new Set(all.map(groupOf).filter(Boolean))].sort();
      const category = categories.includes(this.filters.category[part.group]) ? this.filters.category[part.group] : "";
      const found = all.filter(e => (!category || (groupOf(e) === category)) && words.every(w => `${e.name} ${groupOf(e)} ${e.prerequisites}`.toLowerCase().includes(w)))
        .map(e => ({ e, check: entryState(e, sheet, known), group: groupOf(e) }))
        // In the order of the book's groups, then by name.
        .sort((x, y) => x.group.localeCompare(y.group) || x.e.name.localeCompare(y.e.name));
      // Only what the character qualifies for, unless asked for the rest.
      const open = found.filter(x => this.filters.unmet || (x.check.state !== "unmet"));
      const mark = { met: "fa-check", unmet: "fa-xmark", unsure: "fa-question" };
      const reqs = check => check.parts.map(p => ({ text: p.text, state: p.state, icon: mark[p.state],
        // Another Edge or power it needs can be opened from here.
        uuid: p.kind === "item" ? (this.catalog.list.find(x => (x.type !== "path") && (!x.game || (x.game === g)) && p.names.some(n => sameName(x.name, n)))?.uuid ?? "") : "" }));
      const rated = (budget?.unit === "dots") || def.types.includes("edge");
      return { ...out, group: part.group, label: t(`SPU.CB.${g}.group.${part.group}`), hint: has(`SPU.CB.${g}.groupHint.${part.group}`) ? t(`SPU.CB.${g}.groupHint.${part.group}`) : "",
        budget: budget?.amount ?? null, unit: budget ? t(`SPU.CB.unit.${budget.unit}`) : "", spent: groupSpent(draft, part.group), rated,
        cls: countClass(groupSpent(draft, part.group), budget?.amount ?? null),
        chosen: chosen.map((p, index) => {
          const entry = lookup(p.uuid), check = entry ? entryState(entry, sheet, known) : null;
          return { ...p, index, name_: `picks.${part.group}.${index}`, missing: Boolean(p.uuid) && !entry, written: !p.uuid && !p.auto, unmet: check?.state === "unmet" };
        }),
        search: this.filters.search[part.group] ?? "", total: all.length, more: Math.max(0, open.length - LIBRARY_LIMIT),
        categories: categories.map(c => ({ value: c, selected: c === category })), hasCategories: categories.length > 1,
        hidden: found.length - open.length,
        library: open.slice(0, LIBRARY_LIMIT).map(({ e, check }) => ({ uuid: e.uuid, name: e.name, dots: rated && e.rating ? dots(e.rating) : "",
          taken: taken.has(e.uuid), unmet: check.state === "unmet", reqs: reqs(check), ways: check.ways > 1 ? check.ways : 0,
          sub: [groupOf(e), e.game !== g ? e.where : ""].filter(Boolean).join(" · ") })) };
    }

    if ( part.type === "fields" ) {
      return { ...out, fields: part.fields.map(f => ({ key: f.key, name: `fields.${f.key}`, label: t(`SPU.CB.${g}.field.${f.key}`), value: draft.fields[f.key],
        hint: has(`SPU.CB.${g}.fieldHint.${f.key}`) ? t(`SPU.CB.${g}.fieldHint.${f.key}`) : "", isArea: f.kind === "area", isNumber: f.kind === "number", min: f.min, max: f.max, required: f.required })) };
    }

    if ( part.type === "generators" ) {
      // The ones the character's own Paths suggest: its ancestry in The World Below, its philosophy in Jadestorm.
      const offered = [], from = [];
      for ( const path of Object.values(draft.paths) ) for ( const pick of Object.values(path.picks) ) {
        const list = generatorOptions(lookup(pick.uuid)?.description);
        if ( list.length ) { from.push(pick.name); for ( const text of list ) if ( !offered.includes(text) ) offered.push(text); }
      }
      return { ...out, from: from.join(", "), hasOptions: offered.length > 0,
        rows: Array.from({ length: Math.max(part.count, draft.generators.length) }, (_, i) => {
          const value = draft.generators[i] ?? "", listed = offered.includes(value);
          return { i, name: `generators.${i}`, value, own: listed ? "" : value, options: offered.map(text => ({ value: text, selected: text === value })) };
        }) };
    }
    if ( part.type === "aspirations" ) return { ...out, ...draft.aspirations };
    if ( part.type === "bonds" ) return { ...out, bonds: draft.bonds.map((b, index) => ({ ...b, index })), hint: t(`SPU.CB.${g}.bonds`) };
    if ( part.type === "stats" ) return { ...out, ...this.#sheet(sums) };
    return out;
  }

  /** The finished numbers, as the sheet will show them. */
  #sheet(sums = totals(this.draft)) {
    return {
      initiative: initiative(this.draft),
      arenas: ARENAS.map(arena => ({ label: t(`SPU.Arena.${arena}`), attrs: ATTRIBUTE_KEYS.filter(k => SPU.attributes[k] === arena).map(k => ({ label: t(`SPU.Attribute.${k}`), value: Math.min(5, sums.attributes[k]), over: sums.attributes[k] > 5 })) })),
      skills: SKILL_KEYS.filter(k => sums.skills[k] > 0).map(k => ({ label: t(`SPU.Skill.${k}`), value: Math.min(5, sums.skills[k]), over: sums.skills[k] > 5 }))
    };
  }

  /** The last step: every step's open points, the character in short, the Storyguide's note. */
  #review(check, lookup) {
    const draft = this.draft, spec = this.spec, g = draft.game;
    return {
      steps: spec.steps.map((s, i) => ({ key: s.key, title: t(`SPU.CB.${g}.step.${s.key}.title`), issues: check.issues[s.key], done: !check.issues[s.key].length })),
      complete: check.complete, name: draft.name || t("SPU.CB.unnamed"), concept: draft.concept, img: draft.img || SPU.actorIcons.character,
      paths: spec.slots.map(s => ({ label: t(`SPU.CB.${g}.slot.${s.key}`), major: (spec.ranks !== false) && (rankOf(draft, s.key) === "major"), names: Object.values(draft.paths[s.key].picks).map(p => p.name).filter(Boolean).join(", ") })),
      groups: Object.keys(spec.groups).map(key => ({ label: t(`SPU.CB.${g}.group.${key}`), names: draft.picks[key].map(p => p.name + (p.rating > 1 || spec.groups[key].types.includes("edge") ? ` ${dots(p.rating)}` : "")).join(", ") })).filter(x => x.names),
      contacts: draft.contacts.filter(c => c.name).map(c => `${c.name} ${dots(c.rating)}`).join(", "),
      bonds: draft.bonds.filter(b => b.name).map(b => `${b.name} ${b.rating}${b.positive ? "" : " (−)"}`).join(", "),
      ...this.#sheet(), gmNote: this.gmNote, actorName: this.actorName, created: this.locked,
      canSubmit: !this.locked && !this.submitted, canSendBack: game.user.isGM && this.submitted && !this.locked
    };
  }

  /** @override */
  _onRender(context, options) {
    super._onRender(context, options);
    const root = this.element;
    // The colours of the game the character is for, as on that game's sheets.
    for ( const key of Object.keys(SPU.games) ) root.classList.toggle(key, key === this.draft.game);
    // The game's own logo stands faintly behind the steps.
    const mark = SPU.games[this.draft.game]?.logo ?? SPU.logo;
    let href = mark;
    try { href = new URL(mark, document.baseURI).href; } catch { /* keep the path as it is */ }
    root.style.setProperty("--spu-chb-mark", `url("${href}")`);
    if ( this.locked ) for ( const el of root.querySelectorAll(".spu-chb-main input, .spu-chb-main select, .spu-chb-main textarea") ) el.disabled = true;
    this.#hidePreview(true);
    if ( !root.dataset.dropBound ) {
      root.dataset.dropBound = "1";
      root.addEventListener("dragover", event => event.preventDefault());
      root.addEventListener("drop", event => this.#onDrop(event));
      // Hovering a Path card or a list row opens its full text beside it.
      root.addEventListener("pointerover", event => { const target = event.target.closest?.("[data-preview]"); if ( target ) this.#showPreview(target); });
      root.addEventListener("pointerout", event => {
        const target = event.target.closest?.("[data-preview]");
        if ( target && !target.contains(event.relatedTarget) ) this.#hidePreview();
      });
    }
  }

  /** @override */
  async close(options = {}) {
    if ( this.dirty && !this.locked && !options.discard ) {
      const leave = await DialogV2.confirm({ window: { title: t("SPU.CB.title") }, content: `<p>${esc(t("SPU.CB.confirm.close"))}</p>`, rejectClose: false });
      if ( !leave ) return this;
    }
    if ( this.messageId ) SPUCharacterBuilder.#open.delete(this.messageId);
    this.#hidePreview(true);
    return super.close(options);
  }

  /* -------------------------------------------- */
  /*  Changes                                     */
  /* -------------------------------------------- */

  static async #onForm(event, form, formData) {
    if ( this.locked ) return;
    const data = foundry.utils.expandObject(formData.object);
    const draft = this.draft, lookup = uuid => this.catalog?.byUuid.get(uuid) ?? null;

    // Step 0: another game starts another draft; the name, concept and picture carry over.
    if ( data.game && (data.game !== draft.game) && GAMES[data.game] ) {
      const started = JSON.stringify({ ...draft, name: "", concept: "", img: "", log: [] }) !== JSON.stringify({ ...emptyDraft(draft.game), log: [] });
      if ( started && !(await DialogV2.confirm({ window: { title: t("SPU.CB.title") }, content: `<p>${esc(t("SPU.CB.confirm.game", { game: t(SPU.games[draft.game].label) }))}</p>`, rejectClose: false })) ) return this.render();
      this.draft = { ...emptyDraft(data.game), name: draft.name, concept: draft.concept, img: draft.img };
      this.touch();
      return this.render();
    }
    if ( data.filters ) {
      if ( "allGames" in data.filters ) this.filters.allGames = Boolean(data.filters.allGames);
      if ( "unmet" in data.filters ) this.filters.unmet = Boolean(data.filters.unmet);
      Object.assign(this.filters.search, data.filters.search ?? {});
      Object.assign(this.filters.category, data.filters.category ?? {});
    }
    if ( "gmNote" in data ) { if ( game.user.isGM && (this.gmNote !== data.gmNote) ) { this.gmNote = String(data.gmNote ?? ""); this.touch(); } }

    const before = JSON.stringify(draft);
    for ( const key of ["name", "concept"] ) if ( key in data ) draft[key] = data[key];
    if ( data.major ) draft.major = data.major;
    if ( "freeSkillBudget" in data ) draft.freeSkillBudget = int(data.freeSkillBudget);
    for ( const [slotKey, path] of Object.entries(data.paths ?? {}) ) {
      const mine = draft.paths[slotKey];
      if ( !mine ) continue;
      // A Path is chosen from its cards; one the compendiums do not hold is written in by name instead.
      for ( const [pickKey, pick] of Object.entries(path.picks ?? {}) ) {
        const name = String(pick.name ?? "").trim();
        if ( name ) mine.picks[pickKey] = { uuid: "", name };
        else if ( !mine.picks[pickKey]?.uuid ) mine.picks[pickKey] = { uuid: "", name: "" };
      }
      if ( path.skills ) mine.skills = { ...mine.skills, ...path.skills };
      if ( path.attributes ) mine.attributes = { ...mine.attributes, ...path.attributes };
      // Dots in a Skill the newly chosen Path does not teach are given back.
      const teaches = slotGrants(normalizeDraft(draft), slotKey, lookup).skills;
      if ( path.picks && teaches.length ) for ( const k of Object.keys(mine.skills) ) if ( !teaches.includes(k) ) delete mine.skills[k];
    }
    if ( data.freeSkills ) draft.freeSkills = { ...draft.freeSkills, ...data.freeSkills };
    for ( const list of ["contacts", "bonds"] ) for ( const [i, row] of Object.entries(data[list] ?? {}) ) if ( draft[list][i] ) Object.assign(draft[list][i], row);
    for ( const [group, rows] of Object.entries(data.picks ?? {}) ) for ( const [i, row] of Object.entries(rows) ) if ( draft.picks[group]?.[i] ) Object.assign(draft.picks[group][i], row);
    // Something the compendiums do not hold, written in by name.
    for ( const [group, name] of Object.entries(data.write ?? {}) ) {
      if ( String(name ?? "").trim() && draft.picks[group] ) draft.picks[group].push({ uuid: "", name: String(name).trim(), type: this.spec.groups[group].types[0], rating: 1, note: "" });
    }
    if ( data.fields ) Object.assign(draft.fields, data.fields);
    // A tag of the player's own, written into the list of a contact's tags.
    for ( const [i, slots] of Object.entries(data.contactTag ?? {}) ) for ( const [n, text] of Object.entries(slots) ) {
      if ( String(text ?? "").trim() ) this.#setTag(int(i), int(n), String(text).trim());
    }
    // A Momentum Generator is picked from the list or written in; whichever was just changed wins.
    for ( const i of new Set([...Object.keys(data.generators ?? {}), ...Object.keys(data.generatorOwn ?? {})]) ) {
      const now = draft.generators[i] ?? "", picked = String(data.generators?.[i] ?? "").trim(), own = String(data.generatorOwn?.[i] ?? "").trim();
      draft.generators[i] = own && (own !== now) ? own : picked || own;
    }
    if ( data.aspirations ) Object.assign(draft.aspirations, data.aspirations);
    this.draft = normalizeDraft(draft);
    if ( JSON.stringify(this.draft) !== before ) this.touch();
    return this.render();
  }

  /** An Item dropped on the window: a Path goes to the Path on this step it fits, anything else to its list. */
  async #onDrop(event) {
    event.preventDefault();
    if ( this.locked ) return;
    let data;
    try { data = JSON.parse(event.dataTransfer.getData("text/plain")); } catch { return; }
    if ( (data?.type !== "Item") || !data.uuid ) return;
    const item = await fromUuid(data.uuid);
    if ( !item ) return;
    const step = this.spec.steps.find(s => s.key === this.step);
    if ( !step ) return ui.notifications.info(t("SPU.CB.warn.dropStep"));
    if ( !this.catalog.byUuid.has(item.uuid) ) { catalogPromise = null; this.catalog = await catalog(); }
    const entry = this.catalog.byUuid.get(item.uuid) ?? { type: item.type, category: item.system.category ?? "", kind: item.system.kind ?? "", pillar: item.system.pillar ?? "" };
    if ( item.type === "path" ) {
      for ( const part of step.parts.filter(p => p.type === "path") ) {
        const s = slotOf(this.draft.game, part.slot), path = this.draft.paths[part.slot];
        const pick = s.picks.find(p => p.match && pathMatches(entry, p)) ?? s.picks.find(p => !p.match && !path.picks[p.key].name);
        if ( !pick ) continue;
        path.picks[pick.key] = { uuid: item.uuid, name: item.name };
        this.touch();
        return this.render();
      }
      return ui.notifications.info(t("SPU.CB.warn.dropPath", { name: item.name }));
    }
    const part = step.parts.find(p => (p.type === "picks") && entryMatches(entry, this.spec.groups[p.group]));
    if ( !part ) return ui.notifications.info(t("SPU.CB.warn.dropHere", { name: item.name }));
    return this.#addPick(part.group, { uuid: item.uuid, name: item.name, type: item.type, rating: int(item.system.rating) || 1 });
  }

  #addPick(group, pick) {
    const list = this.draft.picks[group];
    if ( pick.uuid && list.some(p => p.uuid === pick.uuid) ) return;
    list.push({ note: "", ...pick });
    this.touch();
    return this.render();
  }

  static #onGoto(event, target) { this.step = target.dataset.step; return this.render(); }
  static #onNext() { const keys = [GAME_STEP, ...stepKeys(this.draft.game)]; this.step = keys[Math.min(keys.length - 1, keys.indexOf(this.step) + 1)]; return this.render(); }
  static #onBack() { const keys = [GAME_STEP, ...stepKeys(this.draft.game)]; this.step = keys[Math.max(0, keys.indexOf(this.step) - 1)]; return this.render(); }

  static #onPickImage() {
    if ( this.locked ) return;
    const FP = foundry.applications.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
    new FP({ type: "image", current: this.draft.img, callback: path => { this.draft.img = path; this.draft.token = ""; this.touch(); this.render(); } }).render(true);
  }

  /** Make the portrait and token with Tokenizer. */
  static #onTokenizer() {
    const api = globalThis.Tokenizer;
    if ( this.locked ) return;
    if ( !api?.launch ) return ui.notifications.warn(t("SPU.Builder.noTokenizer"));
    api.launch({ name: this.draft.name || t("SPU.CB.unnamed"), type: "pc", disposition: 1, isWildCard: false,
      avatarFilename: this.draft.img || SPU.actorIcons.character, tokenFilename: this.draft.token || this.draft.img || SPU.actorIcons.character }, response => {
      if ( !response ) return;
      // A stamp on the address, so a picture saved again under the same name is shown anew.
      const fresh = path => (path ? `${String(path).split("?")[0]}?${Date.now()}` : "");
      this.draft.img = fresh(response.avatarFilename) || this.draft.img;
      this.draft.token = response.isWildCard ? "" : fresh(response.tokenFilename);
      this.touch();
      this.render();
    });
  }

  /** Make the portrait and token with Tokenizer 2, which works without an actor to change. */
  static async #onTokenizer2() {
    const api = globalThis.Tokenizer2;
    if ( this.locked ) return;
    if ( !api?.openEditorStandalone ) return ui.notifications.warn(t("SPU.Builder.noTokenizer"));
    const result = await api.openEditorStandalone({ name: this.draft.name || t("SPU.CB.unnamed"), type: "character", sourceImage: this.draft.img || SPU.actorIcons.character, disposition: 1 });
    if ( !result ) return;
    this.draft.img = Object.values(result.avatarUpdate ?? {})[0] ?? result.avatarPath ?? this.draft.img;
    this.draft.token = result.prototypeToken?.texture?.src ?? result.tokenPath ?? "";
    this.touch();
    return this.render();
  }

  static #onAddContact(event, target) {
    this.draft.contacts.push({ name: "", path: target.dataset.slot || this.spec.slots[0].key, rating: 1, tags: "" });
    this.touch();
    return this.render();
  }
  static #onRemoveContact(event, target) { this.draft.contacts.splice(int(target.dataset.index), 1); this.touch(); return this.render(); }
  static #onAddBond() { this.draft.bonds.push({ name: "", rating: this.draft.bonds.length ? 1 : 2, positive: true, notes: "" }); this.touch(); return this.render(); }
  static #onRemoveBond(event, target) { this.draft.bonds.splice(int(target.dataset.index), 1); this.touch(); return this.render(); }

  static #onAddPick(event, target) {
    const entry = this.catalog.byUuid.get(target.dataset.uuid);
    if ( !entry || this.locked ) return;
    return this.#addPick(target.dataset.group, { uuid: entry.uuid, name: entry.name, type: entry.type, rating: entry.rating || 1 });
  }
  static #onRemovePick(event, target) { this.draft.picks[target.dataset.group]?.splice(int(target.dataset.index), 1); this.touch(); return this.render(); }

  /** Choose a Path from its card; the same card again takes it back. */
  static #onPickPath(event, target) {
    if ( this.locked ) return;
    const { slot, pick, uuid } = target.dataset, mine = this.draft.paths[slot], entry = this.catalog.byUuid.get(uuid);
    if ( !mine || !entry ) return;
    mine.picks[pick] = mine.picks[pick]?.uuid === uuid ? { uuid: "", name: "" } : { uuid, name: entry.name };
    // Dots in a Skill the newly chosen Path does not teach are given back.
    const teaches = slotGrants(this.draft, slot, id => this.catalog.byUuid.get(id) ?? null).skills;
    if ( teaches.length ) for ( const k of Object.keys(mine.skills) ) if ( !teaches.includes(k) ) delete mine.skills[k];
    this.touch();
    return this.render();
  }

  /** A choice made with a button, such as the Pillar of magic; the same button again takes it back. */
  static #onSetChoice(event, target) {
    if ( this.locked ) return;
    const { key, value } = target.dataset;
    if ( !(key in this.draft.fields) ) return;
    this.draft.fields[key] = sameName(this.draft.fields[key], value) ? "" : value;
    this.touch();
    return this.render();
  }

  #setTag(index, n, tag) {
    const contact = this.draft.contacts[index];
    if ( !contact ) return;
    const tags = contact.tags.split(",").map(x => x.trim());
    while ( tags.length <= n ) tags.push("");
    tags[n] = tag;
    contact.tags = tags.slice(0, contact.rating).filter(Boolean).join(", ");
    this.touch();
  }
  static #onSetTag(event, target) {
    if ( this.locked ) return;
    this.#setTag(int(target.dataset.index), int(target.dataset.n), target.dataset.tag ?? "");
    return this.render();
  }

  static async #onInspect(event, target) {
    const item = await fromUuid(target.dataset.uuid);
    if ( item ) item.sheet.render({ force: true }); else ui.notifications.warn(t("SPU.CB.warn.gone"));
  }
  /** Read the world and the compendiums again, after something was imported. */
  static async #onRefresh() { catalogPromise = null; return this.render(); }

  /* -------------------------------------------- */
  /*  The chat card                               */
  /* -------------------------------------------- */

  #cardData(extra = {}) {
    const draft = normalizeDraft(this.draft), lookup = uuid => this.catalog?.byUuid.get(uuid) ?? null;
    const flags = { draftJSON: JSON.stringify(draft), game: draft.game, ownerId: this.ownerId, ownerName: this.ownerName, gmNote: this.gmNote, status: "draft",
      submitted: this.submitted, savedBy: game.user.name, savedAt: Date.now(), actorUuid: "", actorName: "", ...extra };
    return { flags, content: draftCard(draft, flags, { lookup, known: this.catalog?.known, t }) };
  }

  /** Write the draft to its card: the same card when this user may change it, a new one otherwise. */
  async #writeCard(extra = {}) {
    const { flags, content } = this.#cardData(extra);
    const existing = this.messageId ? game.messages.get(this.messageId) : null;
    if ( existing && (game.user.isGM || existing.isAuthor) ) {
      await existing.update({ content, [`flags.${SYSTEM_ID}.${FLAG}`]: flags });
      return existing;
    }
    const whisper = [...new Set([...game.users.filter(u => u.isGM).map(u => u.id), this.ownerId, game.user.id])];
    const message = await ChatMessage.implementation.create({ content, whisper, speaker: { alias: t("SPU.CB.title") }, flags: { [SYSTEM_ID]: { [FLAG]: flags } } });
    if ( this.messageId ) SPUCharacterBuilder.#open.delete(this.messageId);
    this.messageId = message.id;
    SPUCharacterBuilder.#open.set(message.id, this);
    return message;
  }

  /** A short whispered line beside the card, so a change of hands is not missed. */
  async #tell(userIds, text) {
    const whisper = [...new Set(userIds)].filter(id => id && (id !== game.user.id));
    if ( whisper.length ) await ChatMessage.implementation.create({ content: `<p>${esc(text)}</p>`, whisper, speaker: { alias: t("SPU.CB.title") } });
  }

  static async #onSave() {
    if ( this.locked ) return;
    await this.#writeCard();
    this.dirty = false;
    ui.notifications.info(t("SPU.CB.info.saved", { name: this.draft.name || t("SPU.CB.unnamed"), player: this.ownerName }));
    return this.render();
  }

  static async #onSubmit() {
    if ( this.locked ) return;
    this.submitted = true;
    await this.#writeCard();
    this.dirty = false;
    await this.#tell(game.users.filter(u => u.isGM).map(u => u.id), t("SPU.CB.info.submittedLine", { player: game.user.name, name: this.draft.name || t("SPU.CB.unnamed") }));
    ui.notifications.info(t("SPU.CB.info.submitted", { name: this.draft.name || t("SPU.CB.unnamed") }));
    return this.render();
  }

  /** Storyguide only: hand the draft back for changes, with the note. */
  static async #onSendBack() {
    if ( !game.user.isGM || this.locked ) return;
    this.submitted = false;
    await this.#writeCard();
    this.dirty = false;
    await this.#tell([this.ownerId], t("SPU.CB.info.sentBackLine", { name: this.draft.name || t("SPU.CB.unnamed") }));
    ui.notifications.info(t("SPU.CB.info.sentBack", { player: this.ownerName }));
    return this.render();
  }

  static async #onOpenActor() {
    const actor = this.actorUuid ? await fromUuid(this.actorUuid) : null;
    if ( actor ) actor.sheet.render({ force: true }); else ui.notifications.warn(t("SPU.CB.warn.actorGone"));
  }

  /** Storyguide only: turn the reviewed draft into a character owned by its player, then lock the card. */
  static async #onCreateActor() {
    if ( !game.user.isGM ) return ui.notifications.warn(t("SPU.CB.warn.gmOnly"));
    if ( this.locked ) return;
    const lookup = uuid => this.catalog?.byUuid.get(uuid) ?? null;
    const draft = this.draft = normalizeDraft(this.draft), g = draft.game;
    const check = checkDraft(draft, { lookup, known: this.catalog?.known, t });
    const problems = this.spec.steps.flatMap(s => check.issues[s.key].map(text => `${t(`SPU.CB.${g}.step.${s.key}.title`)}: ${text}`));
    const players = game.users.filter(u => !u.isGM);
    const name = draft.name || t("SPU.CB.unnamed");
    const input = await DialogV2.prompt({
      window: { title: t("SPU.CB.create.title") },
      content: `<p>${t("SPU.CB.create.ask", { name: `<strong>${esc(name)}</strong>` })}</p>
        <label>${esc(t("SPU.CB.create.owner"))} <select name="owner"><option value="">${esc(t("SPU.CB.create.noOwner"))}</option>${players.map(u => `<option value="${u.id}" ${u.id === this.ownerId ? "selected" : ""}>${esc(u.name)}</option>`).join("")}</select></label>
        ${problems.length ? `<p><strong>${esc(t("SPU.CB.create.notDone"))}</strong></p><ul>${problems.map(text => `<li>${esc(text)}</li>`).join("")}</ul><p class="hint">${esc(t("SPU.CB.create.anywayHint"))}</p>` : `<p class="hint">${esc(t("SPU.CB.create.done"))}</p>`}`,
      ok: { label: t(problems.length ? "SPU.CB.create.anyway" : "SPU.CB.create.ok"), callback: (event, button) => ({ owner: button.form.elements.owner.value }) },
      rejectClose: false
    });
    if ( !input ) return;
    const { actor, missing } = await createCharacter(draft, { ownerId: input.owner });
    if ( input.owner ) this.ownerId = input.owner;
    this.status = "created"; this.actorUuid = actor.uuid; this.actorName = actor.name;
    await this.#writeCard({ status: "created", actorUuid: actor.uuid, actorName: actor.name });
    this.dirty = false;
    if ( missing.length ) ui.notifications.warn(t("SPU.CB.warn.missing", { names: missing.join(", ") }), { permanent: true });
    await this.#tell([this.ownerId], t("SPU.CB.info.createdLine", { name: actor.name }));
    ui.notifications.info(t("SPU.CB.info.created", { name: actor.name }));
    actor.sheet.render({ force: true });
    return this.close({ discard: true });
  }
}

/* -------------------------------------------- */
/*  Making the character                        */
/* -------------------------------------------- */

/**
 * Create the character a draft describes, with its Paths and picks copied onto it.
 * @returns {Promise<{actor: Actor, missing: string[]}>}  The Actor, and the picks that are no longer where they were.
 */
export async function createCharacter(input, { ownerId = "" } = {}) {
  const { actor, items } = exportDraft(input, { t });
  const data = [], missing = [], gives = GAMES[actor.system.game]?.advantagesFrom ?? [];
  let advantages = "";
  for ( const ref of items ) {
    let item;
    if ( ref.uuid ) {
      const source = await fromUuid(ref.uuid);
      if ( !source ) { missing.push(ref.name); continue; }
      item = source.toObject();
      for ( const key of ["_id", "folder", "sort", "ownership", "_stats"] ) delete item[key];
      // A Heritage's Perk and an Upbringing's advantages are written on the sheet, under the Path's name.
      if ( gives.includes(ref.slot) ) { const text = advantageText(item.system.description); if ( text ) advantages += `<h3>${esc(item.name)}</h3>${text}`; }
    }
    else item = { name: ref.name, type: ref.type, system: {} };
    Object.assign(item.system, ref.system);
    // What its text gives as an Enhancement is set up for the roll window, unless that was done by hand.
    fillEnhancements(item);
    data.push(item);
  }
  const ownership = { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE };
  if ( ownerId ) ownership[ownerId] = CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER;
  if ( advantages ) actor.system.advantages = `${advantages}${actor.system.advantages ?? ""}`;
  const created = { ...actor, items: data, ownership, prototypeToken: { name: actor.name } };
  const token = actor.token || actor.img;
  delete created.token;
  if ( token ) created.prototypeToken.texture = { src: token };
  if ( !actor.img ) delete created.img;
  return { actor: await Actor.implementation.create(created), missing };
}

/* -------------------------------------------- */
/*  Hooks                                       */
/* -------------------------------------------- */

/** The card's buttons: only the draft's player and Storyguides keep them. */
export function setupCharacterBuilder() {
  Hooks.on("renderChatMessageHTML", (message, html) => {
    const flags = cardFlags(message);
    if ( !flags ) return;
    const allowed = canOpenDraft(game.user, flags.ownerId, message.author?.id);
    for ( const button of html.querySelectorAll("[data-spu-chb]") ) {
      if ( !allowed ) { button.remove(); continue; }
      button.addEventListener("click", async event => {
        event.preventDefault();
        try {
          if ( button.dataset.spuChb === "sheet" ) {
            const actor = flags.actorUuid ? await fromUuid(flags.actorUuid) : null;
            if ( actor ) actor.sheet.render({ force: true }); else ui.notifications.warn(t("SPU.CB.warn.actorGone"));
          }
          else await SPUCharacterBuilder.open({ message: game.messages.get(message.id) ?? message });
        } catch ( error ) { ui.notifications.error(error.message); }
      });
    }
  });
}

/** A button at the top of the Actors sidebar, for everyone. */
export function addCharacterBuilderButton(app, element) {
  const root = element instanceof HTMLElement ? element : element?.[0];
  if ( !root || root.querySelector(".spu-chb-button") ) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "spu-chb-button";
  button.innerHTML = `<i class="fa-solid fa-user-pen" inert></i> <span>${t("SPU.CB.button")}</span>`;
  button.addEventListener("click", () => SPUCharacterBuilder.open());
  const place = root.querySelector(".header-actions") ?? root.querySelector(".directory-header");
  if ( place ) place.append(button); else root.prepend(button);
}
