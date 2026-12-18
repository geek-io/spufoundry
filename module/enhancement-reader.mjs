/**
 * Reads the Enhancements an item's own text gives ("gain +2 Enhancement to actions to keep it hidden") into the
 * list the roll window offers. Used when a book is imported and when the Character Builder makes a character, so
 * an Edge, spell or Path that gives an Enhancement arrives with it set up.
 *
 * It reads what the text says and no more: a bonus someone else gets ("attackers gain +1 Enhancement") and a
 * penalty are left out, and anything it gets wrong can be changed on the item.
 */

const strip = html => String(html ?? "").replace(/<\/(p|li|h\d|div|tr)>/gi, "$&\n").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/[ \t]+/g, " ").trim();

/** "+2 Enhancement", "a 2-point Enhancement", "Enhancement of +2". */
const GAIN = /(?<![\d−–-])\+\s?(\d)(?!\d)\s+(?:(stacking)\s+)?Enhancement|\b(\d)(?!\d)[- ]point\s+(?:(stacking)\s+)?Enhancement|Enhancement\s+(?:bonus\s+)?(?:of\s+)?\+(\d)(?!\d)/gi;
/** The one who gains is someone acting against the character. */
const OTHERS = /\b(attackers?|enem(?:y|ies)|opponents?|foes?|adversar(?:y|ies)|assailants?)\b[^.;:]{0,60}$/i;
const MAX = 4;
/** One source gives at most +3 (Core Manual p.18). */
const CAP = 3;

/**
 * @param {string} html    The item's description.
 * @param {string} [name]  The item's name, used as each Enhancement's label.
 * @returns {{label: string, value: number, stacking: boolean, hint: string}[]}
 */
export function readEnhancements(html, name = "") {
  const out = [];
  for ( const line of strip(html).split(/\n+/) ) {
    for ( const sentence of line.split(/(?<=[.!?])\s+(?=[A-Z“"'(])/) ) {
      const matches = [...sentence.matchAll(GAIN)];
      matches.forEach((m, i) => {
        const value = Math.min(CAP, Number(m[1] ?? m[3] ?? m[5]));
        if ( !value ) return;
        const before = sentence.slice(0, m.index);
        const end = matches[i + 1]?.index ?? sentence.length;
        const after = sentence.slice(m.index + m[0].length, end);
        if ( OTHERS.test(before) ) return;
        const stacking = Boolean(m[2] || m[4]) || /stacking\s*$/i.test(before) || /\bstack/i.test(after.slice(0, 48));
        // What it is for: the words after it, or the whole sentence when they say too little.
        let about = after.replace(/^[\s,]*(?:\(?(?:that|which|this)\s+stacks?\)?|\(stack(?:s|ing)?\))[\s,]*/i, " ").replace(/[\s,;]*(?:and|or|but)?\s*(?:a\s+)?$/i, "").replace(/\s*\(p+\.\s*[\dX–-]+\)/gi, "").replace(/^[\s,.;:]+|[\s,;:]+$/g, "").replace(/\.$/, "");
        if ( (about.split(/\s+/).length < 4) || /^(and|but|or)\b/i.test(about) ) about = sentence.replace(/\s*\(p+\.\s*[\dX–-]+\)/gi, "").trim().replace(/\.$/, "");
        about = about.replace(/^[LY€•]\s+(?=[A-Z])/, "");
        const hint = about.length > 200 ? `${about.slice(0, 199).trimEnd()}…` : about;
        if ( out.some(e => (e.value === value) && (e.hint === hint)) ) return;
        if ( out.length < MAX ) out.push({ label: String(name ?? "").trim(), value, stacking, hint });
      });
    }
  }
  return out;
}

/** The item types whose own text is read: equipment keeps the rating its tags give instead. */
export const ENHANCED_TYPES = ["path", "edge", "spell", "technique", "power", "quality", "statusEffect", "areaEffect"];

/** Fill an item's Enhancements from its text when it has none set and its type can hold them. Returns the list. */
export function fillEnhancements(data) {
  if ( !ENHANCED_TYPES.includes(data?.type) || !data.system ) return [];
  if ( data.system.enhancements?.length ) return data.system.enhancements;
  const found = readEnhancements(data.system.description, data.name);
  if ( found.length ) data.system.enhancements = found;
  return found;
}
