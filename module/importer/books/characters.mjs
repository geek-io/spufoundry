/**
 * Character sheets printed as text: the ready-made characters of an Ashcan, the worked example of a rulebook.
 *
 *   Concept: Curious researcher …
 *   Heritage: Orydonian (Innovative)           ← one line for each Path, whatever the game calls them
 *   Skills: Artistry (P) •, Athletics ••, …
 *   Attributes: Intellect ••••, Cunning •••, …
 *   Contacts: …   Short-Term Aspiration: …   Edges: …   Spells: …   Bonds: …   Equipment: …
 *
 * The sheet is known by its Attributes line, which names Intellect to Composure. It becomes a player character with
 * its Paths, Edges, magic and equipment as items; lines the sheet has no place for are kept in its notes. The short
 * form some books use (numbers for dots, a few lines left out) is read the same way.
 */

import { SKILLS, skillKey, plain, headingName, html } from "./common.mjs";
import { splitList } from "../parse.mjs";

const ATTRIBUTES = ["Intellect", "Cunning", "Resolve", "Might", "Dexterity", "Stamina", "Presence", "Manipulation", "Composure"];
const LABEL = /^([A-Z][A-Za-z’'-]*(?: [A-Za-z’'-]+){0,3}(?:\s*\([^)]*\))?):\s*(.*)$/;
const dots = s => { const d = (String(s).match(/[•●]/g) ?? []).length; return d || Number(String(s).match(/(?:^|\s)(\d)\s*$/)?.[1] ?? 0); };
const bare = s => plain(s).replace(/\s*[•●]+\s*$/, "").replace(/\s+\d\s*$/, "").trim();
const esc = v => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** Is this the Attributes line of a character sheet? */
// A template that adds to a character ("Attributes: +2 Intellect, +2 Cunning") is not a sheet: a sheet rates each one.
export const sheetLine = t => /^Attributes:\s/.test(t) && /\bIntellect\b\s*([•●]|\d)/.test(t);
export const hasSheets = text => /^Attributes:\s[^\n]*\bIntellect\b\s*([•●]|\d)/m.test(text);

/** What each list on a sheet becomes. */
const LISTS = [
  [/^(edges|perks)$/i, n => ({ type: "edge", system: { kind: "edge", rating: Math.max(1, dots(n)) } })],
  [/^theses$/i, n => ({ type: "edge", system: { kind: "thesis", rating: Math.max(1, dots(n)) } })],
  [/^syntheses$/i, n => ({ type: "edge", system: { kind: "synthesis", rating: Math.max(1, dots(n)) } })],
  [/^(spells|sorceries|rituals|chains|crowns|sceptres)$/i, (n, game) => ({ type: "spell", system: { ...(game === "core" ? {} : { game }), ...(dots(n) && (game === "twb") ? { rating: dots(n) } : {}) } })],
  [/^(arts?|techniques)$/i, (n, game, note) => ({ type: "technique", system: note ? { art: note } : {} })],
  [/^(miracles|powers|esper powers|talents|knacks|gifts|moves)$/i, (n, game, note, label) => ({ type: "power", system: { suite: label.replace(/s$/, ""), rating: dots(n) } })]
];

/**
 * Read every character sheet in the lines.
 * @param {object[]} lines     From readLines.
 * @param {object} options
 * @param {string} options.game
 * @returns {object[]}  Entries of kind "character"; each has a hidden `_at` {title, start, end} into the lines.
 */
export function readCharacterSheets(lines, { game = "core" } = {}) {
  const text = i => (lines[i].blank ? "" : plain(lines[i].text));
  // A draft sets the lines of a sheet as titles ("# Hook: Lampyr"); a title that reads "Label: value" is a line.
  const isTitle = k => lines[k].heading && !LABEL.test(text(k));
  const out = [];
  let floor = 0;
  for ( let i = 0; i < lines.length; i++ ) {
    if ( lines[i].blank || lines[i].heading || !sheetLine(text(i)) ) continue;
    // The sheet starts at its Concept, or at the first of the labelled lines that run up to the Attributes.
    let start = i;
    for ( let k = i - 1; (k >= floor) && (k >= i - 30) && !isTitle(k); k-- ) {
      const t = text(k);
      if ( /^Concept:/.test(t) ) { start = k; break; }
      if ( LABEL.test(t) ) start = k;
    }
    // It ends at the next title, or where the next sheet's name stands above its Concept.
    let end = i + 1;
    for ( ; end < lines.length; end++ ) {
      if ( isTitle(end) ) break;
      if ( /^Concept:/.test(text(end)) ) { end--; while ( (end > i) && lines[end].blank ) end--; if ( !LABEL.test(text(end)) ) end--; end++; break; }
    }
    // Its name: the title above it, or the line right above the Concept ("“THE EMPRESS” NATASHA GRAY").
    let title = -1;
    let above = start - 1;
    while ( (above >= floor) && lines[above].blank ) above--;
    if ( (above >= floor) && !isTitle(above) && (text(above).length <= 60) && !/[.,;:]$/.test(text(above)) && !LABEL.test(text(above)) && /^[“"A-Z]/.test(text(above)) && (text(above) === text(above).toUpperCase()) ) title = above;
    else for ( let k = start - 1; (k >= floor) && (k >= start - 80); k-- ) if ( isTitle(k) ) { title = k; break; }
    const sheet = fields(lines.slice(start, end));
    const entry = build(sheet, title >= 0 ? headingName(lines[title].text) : "", lines.slice(title >= 0 ? title + 1 : start, start), game, lines[title >= 0 ? title : start].page);
    Object.defineProperty(entry, "_at", { value: { title: title >= 0 ? title : start, start, end }, enumerable: false });
    out.push(entry);
    floor = end;
    i = end - 1;
  }
  return out;
}

/** The sheet's lines as [label, value] pairs, each value whole however the page wraps it. */
function fields(block) {
  const out = [];
  const paths = new Set();
  let seenSkills = false;
  for ( const l of block ) {
    if ( l.blank ) continue;
    const t = plain(l.text);
    const m = t.match(LABEL);
    // "Upbringing: Yurik Grommet ••" inside the Contacts is a Path's name there, not a new line of the sheet.
    const inside = m && seenSkills && paths.has(m[1].toLowerCase()) && out.length && /^contacts$/i.test(out.at(-1)[0]);
    if ( m && !inside ) {
      if ( /^skills$/i.test(m[1]) ) seenSkills = true;
      else if ( !seenSkills && !/^concept$/i.test(m[1]) ) paths.add(m[1].toLowerCase());
      out.push([m[1], m[2]]);
    }
    else if ( out.length ) { const last = out.at(-1); last[1] = /[A-Za-z]-$/.test(last[1]) && /^[a-z]/.test(t) ? last[1].slice(0, -1) + t : `${last[1]} ${t}`; }
  }
  out.paths = paths;
  return out;
}

function build(sheet, heading, bio, game, page) {
  const get = re => sheet.filter(([k]) => re.test(k)).map(([, v]) => v.trim());
  const system = { game, concept: get(/^concept$/i)[0] ?? "", attributes: {}, skills: {}, aspirations: {}, contacts: [], bonds: [], generators: [] };
  const items = [];
  const notes = [];

  // Paths: the lines between the Concept and the Skills, in the game's own words (Heritage, Dawn, Angelic Choir…).
  const skillText = get(/^skills$/i)[0] ?? "";
  const skillParts = splitList(skillText);
  // "Major Path: Discipline" says which of the Paths is the major one; it is not one more Path.
  const major = get(/^major path$/i)[0] ?? "";
  const pathRows = sheet.filter(([k]) => sheet.paths.has(k.toLowerCase()) && !/bonus$/i.test(k) && !/^major path$/i.test(k));
  for ( const [label, value] of pathRows ) {
    const mine = skillParts.filter(p => {
      const mark = p.match(/\(([^)]*)\)/)?.[1] ?? "";
      return mark.split(/\s*,\s*/).some(w => w && (w.length > 1) && label.toLowerCase().startsWith(w.toLowerCase()));
    }).map(p => SKILLS.find(s => new RegExp(`^${s}\\b`, "i").test(p))).filter(Boolean).map(skillKey);
    items.push({ type: "path", name: value.replace(/\s*\(.*$/, "").trim() || value, system: { game, category: label, major: Boolean(major) && (major.toLowerCase() === label.toLowerCase()), skills: mine, description: /\(/.test(value) ? `<p>${esc(value)}</p>` : "" } });
  }
  // "(P)" marks a Path Skill without saying whose: keep them on the last Path so the sheet still shows them.
  const loose = skillParts.filter(p => /\(P\)/.test(p)).map(p => SKILLS.find(s => new RegExp(`^${s}\\b`, "i").test(p))).filter(Boolean).map(skillKey);
  const lastPath = items.findLast(x => x.type === "path");
  if ( loose.length && lastPath ) lastPath.system.skills = [...new Set([...lastPath.system.skills, ...loose])];

  for ( const p of skillParts ) {
    const skill = SKILLS.find(s => new RegExp(`^${s}\\b`, "i").test(p));
    if ( skill ) system.skills[skillKey(skill)] = { value: Math.min(5, dots(p.replace(/\([^)]*\)/g, ""))) };
  }
  const attributeText = get(/^attributes$/i)[0] ?? "";
  for ( const a of ATTRIBUTES ) {
    const m = attributeText.match(new RegExp(`\\b${a}\\b\\s*([•●]+|\\d)`));
    if ( m ) system.attributes[a.toLowerCase()] = { value: Math.max(1, Math.min(5, dots(m[1]) || Number(m[1]) || 1)) };
  }

  for ( const [label, value] of sheet ) {
    const k = label.toLowerCase();
    const note = label.match(/\(([^)]*)\)/)?.[1] ?? "";
    const base = label.replace(/\s*\([^)]*\)/, "");
    if ( /^(concept|skills|attributes|major path)$/.test(k) || pathRows.some(r => r[0] === label) ) continue;
    if ( /^short-term aspiration/.test(k) ) { system.aspirations[system.aspirations.short1 ? "short2" : "short1"] = value; continue; }
    if ( /^long-term aspiration/.test(k) ) { system.aspirations.long = value; continue; }
    if ( /^(party|crew|group) aspiration/.test(k) ) { system.aspirations.party = value; continue; }
    if ( /^momentum generators?$/.test(k) ) { for ( const g of value.split(/\s*;\s*/).filter(Boolean) ) system.generators.push({ text: g }); continue; }
    if ( k === "contacts" ) {
      // "Heritage: Yolenda Flick • (archive); Upbringing: …" or "Henry, physical trainer • (mentor); …"
      let path = "";
      for ( const m of value.matchAll(/([^•●;]*?)\s*([•●]+)\s*(?:\(([^)]*)\))?\s*[,;]?/g) ) {
        let name = m[1].trim().replace(/^[,;]\s*/, "");
        const lead = name.match(/^([A-Z][A-Za-z’' -]{1,30}):\s*(.*)$/);
        if ( lead && sheet.paths.has(lead[1].toLowerCase()) ) { path = lead[1]; name = lead[2]; }
        if ( name ) system.contacts.push({ name, path, rating: Math.max(1, Math.min(3, m[2].length)), tags: (m[3] ?? "").trim(), bond: 1 });
      }
      continue;
    }
    if ( k === "bonds" ) {
      for ( const b of splitList(value) ) {
        const name = bare(b.replace(/\([^)]*\)/g, ""));
        if ( name ) system.bonds.push({ name, rating: Math.max(1, Math.min(5, dots(b))), positive: !/negative/i.test(b), notes: (b.match(/\(([^)]*)\)/)?.[1] ?? "").replace(/\b(positive|negative),?\s*/i, "").trim() });
      }
      continue;
    }
    if ( /^(equipment|gear|weapons|armor)$/.test(k) ) {
      for ( const e of splitList(value) ) {
        const tags = (e.match(/\((?:Tags:\s*)?([^)]*)\)/i)?.[1] ?? "").trim();
        const name = e.replace(/\s*\([^)]*\)\s*$/, "").trim();
        if ( !name ) continue;
        const kind = /armou?r|shield|mail|plate/i.test(name) ? "armor" : ((tags && !/expendable|exceptional/i.test(tags)) || /sword|bow|blade|wand|staff|gun|knife|axe|spear|hook/i.test(name) ? "weapon" : "gear");
        items.push({ type: "equipment", name: name[0].toUpperCase() + name.slice(1), system: { kind, tags, description: "" } });
      }
      continue;
    }
    const list = LISTS.find(([re]) => re.test(base));
    if ( list ) {
      for ( const n of splitList(value) ) {
        const name = bare(n);
        if ( !name ) continue;
        const made = list[1](n, game, note, base);
        items.push({ type: made.type, name, system: { ...made.system, description: "" } });
      }
      continue;
    }
    // Anything else the sheet says ("Grace: 2", "Wrestling Style Bonus: …") is kept as written.
    notes.push(`<p><strong>${esc(label)}:</strong> ${esc(value)}</p>`);
  }
  system.notes = notes.join("");
  system.biography = html(bio.map(l => (l.heading ? { ...l, heading: false, text: `**${headingName(l.text)}**` } : l)));
  // "Elias Grommet, Diviner": the name, then what the character is.
  let name = heading || "Unnamed character";
  const tail = name.match(/^(.+?),\s+(.+)$/);
  if ( tail && items.some(x => (x.type === "path") && tail[2].toLowerCase().includes(x.name.toLowerCase().split(" ")[0])) ) name = tail[1];
  if ( !heading ) name = `Unnamed character (p.${page ?? "?"})`;
  return { kind: "character", name, page: page ?? "", system, items, folder: [] };
}
