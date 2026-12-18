/**
 * Pieces shared by the readers of whole rulebooks (books/*.mjs): lines that know their page and whether they are
 * headings, heading names cleaned of dingbats and small capitals, and the antagonist stat block reader.
 */

import { paragraphs, toHTML, titleCase, splitList } from "../parse.mjs";

export const SKILLS = ["Artistry", "Athletics", "Close Combat", "Culture", "Empathy", "Enigmas", "Esoterica", "Larceny", "Leadership",
  "Medicine", "Persuasion", "Pilot", "Ranged Combat", "Science", "Survival", "Technology"];
export const skillKey = name => { const w = name.trim().toLowerCase().split(/\s+/); return w.map((x, i) => (i ? x[0].toUpperCase() + x.slice(1) : x)).join(""); };
export const foundry_clone = v => JSON.parse(JSON.stringify(v ?? null));
export const plain = s => String(s ?? "").replace(/\*/g, "").replace(/\s+/g, " ").trim();


/** A heading as the book means it: dingbats removed, small capitals made into ordinary title case. */
export function headingName(raw) {
  let s = plain(raw.replace(/^#+\s*/, "")).replace(/^[=€y.•❚♥]+\s+(?=\S)/, "");
  const odd = /^[a-z]/.test(s) || s.split(/\s+/).some(w => /[a-z][A-Z]/.test(w) || /^[a-z]+[A-Z]/.test(w));
  const letters = s.replace(/[^A-Za-z]/g, "");
  if ( odd || !/[A-Z]/.test(letters) || (letters && (s.replace(/[^A-Z]/g, "").length >= letters.length * 0.6)) ) s = titleCase(s);
  // A word the small capitals left in lower case beside capitalised ones: "Spring dragons", "and entertainers".
  if ( /^[A-Z][a-z]/.test(s) ) {
    s = s.replace(/\([^()]*\)|(?<![’'A-Za-zÀ-ÿ-])[a-z][a-z]{3,}(?![a-z]*[’'-])/g, (w, at) => ((w[0] === "(") || /^(with|from|into|over|upon|than|that|your|their|when|after|before|under|through|without|between|against)$/.test(w) ? w : w[0].toUpperCase() + w.slice(1)));
  }
  return s.replace(/’S\b/g, "’s").replace(/'S\b/g, "'s");
}

/** Split the text into lines that know their page and whether they are headings. */
export function readLines(text, { mend = true, furniture = null } = {}) {
  const lines = [];
  let page = null;
  for ( const raw of text.replace(/\r/g, "").split("\n") ) {
    const marker = raw.match(/^\[\[p\.(-?\d+)\]\]$/);
    if ( marker ) { page = Number(marker[1]); continue; }
    let t = raw.replace(/\s+/g, " ").trim();
    // "# " is the largest type a title is set in, "## " the next size down…; pasted text has one level.
    const level = t.match(/^(#+) /)?.[1].length ?? 0;
    let heading = level > 0;
    const bare = plain(t.replace(/^#+\s*/, ""));
    // A stat block set a little larger than the page's text reads as a run of headings ("# Primary Pool: 6").
    // Its lines are stat lines all the same, and so are the lines its values wrap onto.
    if ( heading ) {
      const prev = lines.findLast(l => !l.blank);
      const wraps = prev?.stat && (/×\s*\d/.test(bare) || /^[a-z(×]/.test(bare) || /[,(]$/.test(prev.text) || (prev.text.split("(").length > prev.text.split(")").length));
      if ( STAT.test(bare) || /^Special:/.test(bare) || wraps ) {
        heading = false;
        t = bare;
        if ( prev?.stat ) while ( lines.at(-1)?.blank ) lines.pop();
        lines.push({ text: t, heading, page, blank: false, stat: true });
        continue;
      }
    }
    // Page furniture: "168 CHAPTER FOUR: ARTS AND MAGIC", "dAeMoNS 253".
    if ( (page !== null) && (bare === String(page) || new RegExp(`^(${page}\\s+\\S.*|\\S.*\\s+${page})$`).test(bare)) && (bare.length < 60) && /^[\d\sA-Za-z’':&-]+$/.test(bare) && !STAT.test(bare) ) {
      // The running title beside the page number names the chapter the page belongs to.
      if ( furniture && (bare !== String(page)) ) furniture.set(page, bare.replace(new RegExp(`^${page}\\s+|\\s+${page}$`), ""));
      continue;
    }
    // A heading broken over two lines: "Craftsmen, Scholars, Merchants," + "and Entertainers".
    const before = lines.findLast(l => !l.blank);
    // Set in another size, a line that reads as a title of its own ("Synthesis", then "The World Below") is one.
    if ( heading && before?.heading && ((before.level === level) || !titleLike(bare)) && ((before === lines.at(-1)) || !lines.at(-1)?.text)
      && (/[,:–—\/-]$/.test(before.text) || /^(and|or|of|the)\b/i.test(bare) || /\b(and|or|of|the)$/i.test(before.text) || /^\([^()]*\)$/.test(bare)) ) {
      before.text = `${before.text}${before.text.endsWith("/") ? "" : " "}${t.replace(/^#+\s*/, "")}`;
      continue;
    }
    lines.push({ text: heading ? t.replace(/^#+\s*/, "") : t, heading, page, blank: !t, ...(heading ? { level } : {}) });
  }
  // A draft manuscript is one column of whole lines: nothing to mend.
  return mend ? mendLines(boxLines(lines), text) : lines;
}

/** Every word of the book and how often it is used, leaving out the halves of words broken at the end of a line. */
function vocabulary(text) {
  const words = new Map();
  const whole = text.replace(/[A-Za-z’']+-\*?[ \t]*\n(?:[ \t]*\n)*\*?[A-Za-z’']+/g, " ");
  for ( const m of whole.matchAll(/[A-Za-z]+(?:[’'][a-z]+)?(?:-[A-Za-z]+)*/g) ) words.set(m[0], (words.get(m[0]) ?? 0) + 1);
  const lower = new Map();
  for ( const [w, n] of words ) lower.set(w.toLowerCase(), (lower.get(w.toLowerCase()) ?? 0) + n);
  return { exact: words, lower };
}

/**
 * A paragraph that stops at the foot of a page in the middle of a sentence, before a box or the end of the page,
 * carries on over the page: at its very top, or further down where a paragraph starts in lower case (after a box
 * at the head of that page). The rest of the paragraph is brought back to it.
 */
function adoptOrphans(lines) {
  const filled = i => { for ( let j = i + 1; j < lines.length; j++ ) if ( !lines[j].blank ) return j; return -1; };
  const open = (l, i) => {
    if ( l.blank || l.heading || (l.page === null) ) return false;
    const t = plain(l.text);
    if ( (t.length <= 30) || !/[A-Za-z,]$/.test(t) ) return false;
    const j = filled(i);
    // Before a real title or the end of the page; large-type sentences are the inside of a box.
    return (j > 0) && ((lines[j].page !== l.page) || (lines[j].heading && titleLike(headingName(lines[j].text))));
  };
  // The last such line of each page, from the last page back so that moving lines leaves the earlier ones in place.
  const last = new Map();
  lines.forEach((l, i) => { if ( open(l, i) ) last.set(l.page, i); });
  // Where the page's own last line stops in the middle of a sentence, what follows over the page is its own.
  const final = new Map();
  lines.forEach((l, i) => { if ( !l.blank && (l.page !== null) ) final.set(l.page, i); });
  for ( const [page, i] of final ) {
    const l = lines[i];
    if ( !l.heading && /[A-Za-z,]$/.test(plain(l.text)) && (last.get(page) !== i) ) last.delete(page);
  }
  for ( const [page, i] of [...last].sort((a, b) => b[1] - a[1]) ) {
    const l = lines[i];
    let end = i + 1;
    while ( (end < lines.length) && (lines[end].page === page) ) end++;
    if ( lines[end]?.page !== page + 1 ) continue;
    let k = end;
    while ( (k < lines.length) && lines[k].blank ) k++;
    if ( !lines[k] || (lines[k].page !== page + 1) ) continue;
    const lower = x => /^\*?[a-z]/.test(lines[x].text) && !/^\*?[a-z]+\)/.test(lines[x].text);
    let found = -1;
    if ( !lines[k].heading && (lower(k) || /(,|\b(and|or|the|of|a|to))$/.test(plain(l.text))) ) found = k;
    else if ( lines[k].heading ) {
      for ( let x = k + 1; (x < lines.length) && (lines[x].page === page + 1); x++ ) {
        if ( lines[x].blank || lines[x].heading || !(lines[x - 1].blank || lines[x - 1].heading) ) continue;
        if ( lower(x) ) { found = x; break; }
      }
    }
    if ( found < 0 ) continue;
    // The rest of the paragraph counts as part of this page, so it stays with its chapter.
    let m = found;
    while ( (m < lines.length) && !lines[m].blank && !lines[m].heading ) { lines[m] = { ...lines[m], page }; m++; }
    const between = lines.slice(i + 1, found);
    if ( between.every(x => x.blank) ) { lines.splice(i + 1, found - i - 1); continue; }
    // A box stands between the two halves: bring what follows, up to the next title, back before the box.
    while ( (m < lines.length) && !lines[m].heading && (m - found < 80) ) m++;
    const moved = lines.splice(found, m - found);
    lines.splice(i + 1, 0, ...moved, { text: "", heading: false, page, blank: true });
  }
}

/**
 * Mend what the page layout breaks, using the book itself as the dictionary.
 * - A word broken at the end of a line is put back together: "physi-" + "cal" reads "physical", and a compound
 *   keeps its hyphen ("life-" + "essence" reads "life-essence") when the book uses both halves as words but never
 *   the joined word.
 * - A paragraph that a box or a column break cut in two is joined again (the next line starts in lower case and
 *   the line before does not end a sentence).
 * - A one-letter drop capital that is a word of its own gets its space back: "Acharacter" reads "A character".
 */
function mendLines(lines, text) {
  const words = vocabulary(text);
  // Join what was cut within a page first, so that only true orphans are left to bring back over a page; then
  // mend once more across the joins that made.
  const mended = mendPass(lines, words);
  adoptOrphans(mended);
  return mendPass(mended, words);
}

/**
 * A line the PDF holds without its spaces ("PrimaryPool:6/8(Abduction,blendingin,brainwashing)") gets them back:
 * around punctuation, and between words wherever the run of letters divides into words the book uses.
 */
function unsqueeze(text, lower) {
  if ( !text.split(" ").some(c => c.replace(/[^A-Za-z]/g, "").length >= 18) ) return text;
  const known = w => { const n = lower.get(w.toLowerCase()) ?? 0; return (w.length === 1) ? /^[aAI]$/.test(w) : ((n >= 2) || ((n >= 1) && (w.length <= 10))); };
  const divide = run => {
    if ( (run.length < 10) || known(run) ) return run;
    // The fewest words wins; among those, the longer words.
    const best = Array(run.length + 1).fill(null);
    best[0] = { n: 0, score: 0, at: -1 };
    for ( let end = 1; end <= run.length; end++ ) {
      for ( let start = Math.max(0, end - 20); start < end; start++ ) {
        if ( !best[start] || !known(run.slice(start, end)) ) continue;
        const cand = { n: best[start].n + 1, score: best[start].score + (end - start) ** 2, at: start };
        if ( !best[end] || (cand.n < best[end].n) || ((cand.n === best[end].n) && (cand.score > best[end].score)) ) best[end] = cand;
      }
    }
    if ( !best[run.length] ) return run;
    const parts = [];
    for ( let end = run.length; end > 0; end = best[end].at ) parts.unshift(run.slice(best[end].at, end));
    return parts.join(" ");
  };
  return text.split(" ").map(chunk => {
    // A long word is not a squeezed line: only runs no word reaches, or letters glued to punctuation.
    const letters = chunk.replace(/[^A-Za-z]/g, "").length;
    if ( (letters < 18) || ((letters < 25) && !/[a-z][,.;:?!][A-Za-z]|[a-z]\(/.test(chunk)) ) return chunk;
    const spaced = chunk.replace(/([,.;:?!)])(?=[A-Za-z(“"])/g, "$1 ").replace(/([A-Za-z])(\()/g, "$1 $2").replace(/(:)(?=\d)/g, "$1 ");
    return spaced.replace(/[A-Za-z’']+/g, divide);
  }).join(" ");
}

/** A line that stops on a word no sentence or list ends with. */
const OPEN_END = /[a-z,] (?:the|a|an|of|to|and|or|in|on|at|with|for|by|from|that|which|their|its|his|her|your|is|are|was|into|than|as|but|[a-z]{3,}ing)$/;

/**
 * A box of fiction or advice runs the whole width of a two-column page, and its lines can come out part large type,
 * part ordinary. An ordinary line far wider than a column that stands next to such large type belongs to the box.
 */
function boxLines(lines) {
  const sizes = lines.filter(l => !l.blank && !l.heading && !l.stat && (l.text.length >= 30)).map(l => l.text.length).sort((a, b) => a - b);
  if ( sizes.length < 40 ) return lines;
  const wide = Math.max(92, sizes[Math.floor(sizes.length / 2)] * 1.45);
  const filled = lines.map((l, i) => i).filter(i => !lines[i].blank);
  const boxy = i => { const l = lines[i]; return l.heading ? sidebarLike(l) : (!l.stat && (l.text.length >= wide)); };
  for ( let a = 0; a < filled.length; a++ ) {
    if ( !boxy(filled[a]) ) continue;
    let b = a;
    while ( (b + 1 < filled.length) && boxy(filled[b + 1]) && (lines[filled[b + 1]].page === lines[filled[a]].page) ) b++;
    const run = filled.slice(a, b + 1);
    if ( run.some(i => lines[i].heading) && run.some(i => !lines[i].heading) ) {
      // The short last line of the box's paragraph goes with it.
      const end = run.at(-1) + 1;
      if ( !lines[run.at(-1)].heading && lines[end] && !lines[end].blank && !lines[end].heading && !lines[end].stat ) run.push(end);
      for ( const i of run ) if ( !lines[i].heading ) lines[i] = { ...lines[i], heading: true, box: true };
    }
    a = b;
  }
  return lines;
}

function mendPass(lines, { exact, lower }) {
  lines = lines.map(l => ((l.blank || (l.text.length < 20)) ? l : { ...l, text: unsqueeze(l.text, lower) }));
  const has = w => lower.has(w.toLowerCase());
  const out = [];
  for ( let i = 0; i < lines.length; i++ ) {
    let l = lines[i];
    if ( l.blank || l.heading ) { out.push(l); continue; }

    // Drop capital.
    const before = out.at(-1);
    if ( !before || before.blank || before.heading ) {
      const m = l.text.match(/^(\*?)(A|I)([a-z]{3,})\b/);
      if ( m && !exact.has(m[2].toLowerCase() + m[3]) && ((lower.get(m[3]) ?? 0) >= 5) ) l = { ...l, text: l.text.replace(/^(\*?)(A|I)/, "$1$2 ") };
    }

    let j = i + 1;
    while ( (j < lines.length) && lines[j].blank ) j++;
    const next = lines[j];
    const lowerStart = next && !next.heading && /^\*?[a-z]/.test(next.text);

    // A word broken at the end of the line.
    const broken = l.text.match(/([A-Za-z’']+)-(\*?)$/);
    if ( broken && lowerStart ) {
      const italicA = Boolean(broken[2]);
      const head = l.text.slice(0, broken.index) + broken[1];
      const italicB = next.text.startsWith("*");
      const body = italicB ? next.text.slice(1) : next.text;
      const [, word, rest] = body.match(/^(\S+)\s*(.*)$/);
      const b = word.replace(/[^A-Za-z’'].*$/, "");
      if ( !/^(and|or|to)$/.test(b) ) {
        const a = broken[1];
        const known = has(a + b);
        // Two words of the book that it never writes as one: a compound, when it reads like one ("life-defining",
        // "milk-white", "one-dot"); otherwise a plain word the book happens to use once ("grandstanding").
        const compound = has(a) && has(b) && (b.length >= 3) && !/^(over|under|out|up|down|back|fore|grand|with)$/i.test(a)
          && (/(ing|ed|like|made|prone|heavy|ready|clear|lost|held|time|essence|gold|blue|green|red|black|white|gr[ae]y|silver|brown)$/.test(b)
            || /^(one|two|three|four|five|six|non|self|well|half|high|low|much|long|short|full|once)$/i.test(a));
        // "high-" + "ranking", where the book has no "ranking" to compare: still a compound, unless it knows "highrank".
        const stem = b.replace(/(ing|ed)$/, "");
        const loose = /^(self|well|half|high|low|long|short|full)$/i.test(a) && (stem !== b) && (stem.length >= 3) && !has(a + stem) && !has(`${a}${stem}e`) && !has(`${a}${stem}s`);
        const keep = !known && (has(`${a}-${b}`) || compound || loose);
        // Neither a word nor a compound, and the second half is a common word by itself: the next line belongs
        // to another column, so leave the two as they are.
        if ( !known && !keep && !has(a) && ((lower.get(b.toLowerCase()) ?? 0) >= 20) ) { out.push(l); continue; }
        const closes = word.includes("*");
        let joined = head + (keep ? "-" : "");
        let tail = rest;
        if ( italicA && italicB ) { joined += word; if ( !closes ) { joined += "*"; tail = rest ? `*${rest}` : ""; } }
        else if ( italicA ) joined += `*${word}`;
        else if ( italicB ) { joined += `*${word}`; if ( !closes ) { joined += "*"; tail = rest ? `*${rest}` : ""; } }
        else joined += word;
        out.push({ ...l, text: joined.replace(/\*\*/g, "") });
        if ( tail ) lines[j] = { ...next, text: tail };
        else lines.splice(j, 1);
        // The blank lines between the two halves were never a paragraph break.
        lines.splice(i + 1, j - i - 1);
        continue;
      }
    }

    out.push(l);
    // A paragraph cut in two.
    if ( (j > i + 1) && lowerStart && !/[.!?:;”"’)\]…]$/.test(plain(l.text)) && !/^\*?[a-z]+\)/.test(next.text) && (l.text.length > 40) ) lines.splice(i + 1, j - i - 1);
    // The same where the second half happens to open on a name ("…but even then, locating" + "Eryhulk is no…").
    else if ( (j > i + 1) && (j <= i + 3) && next && !next.heading && !l.heading && (l.page === next.page) && (l.text.length > 50) && OPEN_END.test(plain(l.text))
      && /^[A-Z][a-z]+ [a-z]/.test(next.text) && !/^[A-Z][A-Za-z ]{1,30}:/.test(next.text) ) lines.splice(i + 1, j - i - 1);
  }
  return out;
}


/**
 * Chapters are told apart by their pages, but an entry can run over the page where its chapter ends. Where the
 * last line of a group stops in the middle of a sentence, the lines that finish it are taken from the next group.
 * @param {{lines: object[]}[]} groups
 */
export function joinAcrossSections(groups) {
  for ( let n = 0; n < groups.length - 1; n++ ) {
    const last = groups[n].lines.findLast(l => !l.blank);
    if ( !last || last.heading || /[.!?:;”"’)\]*…]$/.test(last.text) ) continue;
    const after = groups[n + 1].lines;
    let a = 0;
    while ( (a < after.length) && after[a].blank ) a++;
    let b = a;
    while ( (b < after.length) && !after[b].blank && !after[b].heading && (b - a < 40) ) b++;
    if ( b === a ) continue;
    while ( groups[n].lines.at(-1)?.blank ) groups[n].lines.pop();
    groups[n].lines.push(...after.splice(0, b).slice(a));
  }
  return groups;
}

export function nextFilled(lines, i) { for ( let j = i + 1; j < lines.length; j++ ) if ( !lines[j].blank ) return j; return -1; }

/** ALL-CAPS name lines, as used for qualities, arts, status and area effects. Leading dingbats are allowed. */
export const capsName = t => {
  const s = plain(t).replace(/^[=€y.•❚]+\s+/, "");
  return (s.length >= 3) && (s.length <= 60) && /^[A-Z0-9][A-Z0-9 ’'&,()/–—-]+$/.test(s) && (s.replace(/[^A-Z]/g, "").length >= 3) ? s : null;
};

/** Text lines to description HTML. */
export const html = lines => toHTML(paragraphs(lines.map(l => (typeof l === "string" ? l : (l.blank ? "" : l.text)))));


/* -------------------------------------------- */
/*  Antagonists                                 */
/* -------------------------------------------- */

const STAT = /^(Template|Drive|Primary Pool|Secondary Pool|Desperation Pool|Enhancements?|Defense|Integrity|Injury|Injuries|Armor|Initiative|Qualities|Arts|Dread Powers|Antitheses|Powers|Magic|Soul|Extras?)(?:\s*\(([^)]*)\))?\s*:\s*(.*)$/;
const LABEL = /^[A-Z][A-Za-z ]{1,30}(?:\([^)]*\))?:/;

/** Is this heading the name of a creature, rather than a sidebar, a "…'s Magic" box or a chapter title? */
function creatureHeading(name, skip) {
  if ( !name || (name.length > 50) || /[.?!,:;]$/.test(name) ) return false;
  if ( skip?.test(name) ) return false;
  if ( /^using\b|’s magic$|' magic$|’ magic$|'s magic$|^special$|^principles|^creatures$|^of gaia$|^daemons$|^lesser daemons$|^adepts$|^elites$|^archons$|^sovereigns$/i.test(name) ) return false;
  return /^[A-Z]/.test(name);
}

/**
 * Read the antagonists of a chapter: each stat block (from "Template:", "Drive:" or "Primary Pool:") is named after the
 * heading above it, and takes the text around it as its notes.
 * @param {object[]} lines        From readLines.
 * @param {string[]} warnings
 * @param {object} options
 * @param {string} options.game   The game the antagonists belong to.
 * @param {RegExp} [options.skip] Headings that never name a creature in this book.
 */
export function readStatBlocks(lines, warnings, { game = "core", skip } = {}) {
  const creatureHeading_ = name => creatureHeading(name, skip);
  // Mark headings, stat lines and the runs of heading lines that make up a sidebar.
  const marks = lines.map((l, i) => {
    if ( l.heading ) {
      const name = headingName(l.text);
      const j = nextFilled(lines, i);
      const p = lines.slice(0, i).findLast(x => !x.blank);
      const run = (p?.heading) || ((j > 0) && lines[j].heading && !creatureHeading_(headingName(lines[j].text)));
      return { kind: "heading", name, creature: creatureHeading_(name) && !(run && (name.split(" ").length > 4)), natural: !/[a-z][A-Z]/.test(plain(l.text)) && /^[A-Z][a-z]/.test(plain(l.text)) };
    }
    return { kind: STAT.test(plain(l.text)) ? "stat" : "text" };
  });

  // Stat blocks: from a Template, Drive or Primary Pool line through the last stat line (and lines that wrap a
  // value). A label that is no stat, such as "Special:", ends the block.
  const blocks = [];
  // A value whose bracket is still open carries on, even onto a line that reads like a label ("Ranged: medium…").
  const unclosed = k => { const t = plain(lines[k].text); return t.split("(").length > t.split(")").length; };
  const statEnd = i => {
    let end = i;
    for ( let k = i + 1; k < lines.length; k++ ) {
      if ( marks[k].kind === "heading" ) break;
      if ( marks[k].kind === "stat" ) end = k;
      else if ( lines[k].blank ) continue;
      else if ( (k === end + 1) && (unclosed(k - 1) || (!LABEL.test(plain(lines[k].text)) && !/^•/.test(lines[k].text))) ) end = k;
      else break;
    }
    return end;
  };
  for ( let i = 0; i < lines.length; i++ ) {
    if ( (marks[i].kind !== "stat") || !/^(Template|Drive|Primary Pool)/.test(plain(lines[i].text)) ) continue;
    const end = statEnd(i);
    blocks.push({ start: i, end, rows: Array.from({ length: end - i + 1 }, (_, n) => i + n) });
    i = end;
  }
  // A sidebar can also split the block before its pools ("Template: Pest/Blight", a story seed, "Primary Pool: 6/8"):
  // a block that starts at its pools joins the one before when no creature is named between them.
  for ( let n = blocks.length - 1; n > 0; n-- ) {
    const b = blocks[n];
    const a = blocks[n - 1];
    if ( !/^Primary Pool/.test(plain(lines[b.start].text)) ) continue;
    if ( a.rows.some(r => /^Primary Pool/.test(plain(lines[r].text))) ) continue;
    let named = false;
    for ( let k = a.end + 1; k < b.start; k++ ) if ( (marks[k].kind === "heading") && marks[k].creature ) named = true;
    if ( named ) continue;
    a.rows.push(...b.rows);
    a.end = b.end;
    blocks.splice(n, 1);
  }
  // A sidebar can split a stat block: Qualities, Arts and Magic printed after it still belong to the block,
  // unless another creature's name comes first.
  blocks.forEach((b, n) => {
    const limit = blocks[n + 1]?.start ?? lines.length;
    for ( let k = b.end + 1; k < limit; k++ ) {
      if ( (marks[k].kind === "heading") && marks[k].creature ) break;
      if ( marks[k].kind !== "stat" ) continue;
      const end = statEnd(k);
      // The line above carries on the last value of the first part, where a column break cut it.
      if ( (k - 1 > b.end) && (marks[k - 1].kind === "text") && !lines[k - 1].blank && /^[a-z]/.test(plain(lines[k - 1].text)) && !b.rows.includes(k - 1) ) { b.rows.push(k - 1); (b.used ??= new Set()).add(k - 1); }
      for ( let r = k; r <= end; r++ ) b.rows.push(r);
      b.used = (b.used ?? new Set());
      for ( let r = k; r <= end; r++ ) b.used.add(r);
      k = end;
    }
  });

  // A family of creatures can print the traits its kinds share under its own title, with no pools ("Oozes":
  // Qualities and Arts, then "Laughing Dews" and "Elemental Puddings" with the rest).
  const taken = new Set(blocks.flatMap(b => b.rows));
  const shared = [];
  for ( let k = 0; k < lines.length; k++ ) {
    if ( (marks[k].kind !== "stat") || taken.has(k) || !/^(Qualities|Arts|Magic)/.test(plain(lines[k].text)) ) continue;
    const end = statEnd(k);
    shared.push({ start: k, end });
    k = end;
  }
  const family = k => (marks[k].kind === "heading") && marks[k].creature && !marks[k].natural && !blocks.some(x => x.title === k);

  // Name each block after the last creature heading since the block before it; an unused heading is kept for later.
  const leftover = [];
  let previousEnd = -1;
  for ( const b of blocks ) {
    const candidates = [];
    for ( let k = previousEnd + 1; k < b.start; k++ ) if ( (marks[k].kind === "heading") && marks[k].creature ) candidates.push(k);
    let at = candidates.pop();
    leftover.push(...candidates);
    // An unused title names the block only from close by: a table of numbers far from any title is no creature.
    if ( (at === undefined) && leftover.length && ((lines[b.start].page ?? 0) - (lines[leftover.at(-1)].page ?? 0) <= 1) ) at = leftover.pop();
    b.title = at;
    previousEnd = b.end;
  }

  const out = [];
  let bases = [];
  blocks.forEach((b, n) => {
    if ( b.title === undefined ) {
      if ( b.rows.some(r => /^(Template|Drive)/.test(plain(lines[r].text))) ) warnings.push(`A stat block on p.${lines[b.start].page} has no name above it.`);
      return;
    }
    const name = marks[b.title].name;
    // A block with no pools is a kind of the creature before it only where that creature is close by: "City Walls"
    // (Defense and Injuries alone) is no kind of a snake printed seventy pages earlier.
    if ( bases.length && (Math.abs((lines[b.start].page ?? 0) - (bases[0].entry.page ?? 0)) > 3) ) bases = [];
    // Description: from the title to the stats, and after the stats until the next creature's title.
    const nextTitle = blocks.slice(n + 1).map(x => x.title).filter(x => x !== undefined && x > b.end)[0] ?? lines.length;
    const before = lines.slice(b.title + 1, b.start).filter((l, k) => !(marks[b.title + 1 + k].kind === "heading" && marks[b.title + 1 + k].creature && blocks.some(x => x.title === b.title + 1 + k)));
    const after = [];
    for ( let k = b.end + 1; k < nextTitle; k++ ) {
      const m = marks[k];
      // A natural-case creature heading after the stats is a kind of this creature ("Spring dragons"): keep it.
      // A small-caps one that names no stat block is the title of the next group of creatures: stop there.
      if ( (m.kind === "heading") && !m.natural && !/^using\b|magic$/i.test(m.name) && !blocks.some(x => x.title === k) ) break;
      if ( b.used?.has(k) ) continue;
      after.push(m.kind === "heading" ? { ...lines[k], heading: false, text: `**${m.name}**` } : lines[k]);
    }
    const describe = ls => ls.map(l => (l.heading ? { ...l, text: `**${headingName(l.text)}**` } : l));
    // A kind printed as numbers alone ("Mages and Summoners" under "People of Everend") is described by what its
    // family's title is followed by.
    const intro = [];
    if ( !before.some(l => !l.blank && !l.heading) ) {
      let f = b.title - 1;
      while ( (f >= 0) && !family(f) ) f--;
      if ( (f >= 0) && ((lines[b.title].page ?? 0) - (lines[f].page ?? 0) <= 1) ) {
        for ( let k = f + 1; (k < b.title) && (marks[k].kind === "text"); k++ ) intro.push(lines[k]);
        while ( intro.length && intro.at(-1).blank ) intro.pop();
        if ( intro.length ) intro.push({ blank: true, text: "" });
      }
    }

    // Stats, with wrapped values joined.
    const readStat = rows => {
      // Each stat line with the lines its value wraps onto.
      const parts = [];
      for ( const k of rows ) {
        const t = plain(lines[k].text);
        if ( !t ) continue;
        const m = t.match(STAT);
        if ( m ) parts.push({ key: m[1].replace(/s$/, "").replace(/^Injurie$/, "Injury"), mark: m[2], value: m[3] });
        else if ( parts.length ) { const p = parts.at(-1); p.value = /[a-z]-$/.test(p.value) && /^[a-z]/.test(t) ? p.value.slice(0, -1) + t : `${p.value} ${t}`; }
      }
      const stat = {};
      for ( const { key, mark, value } of parts ) {
        // "Arts (Adept Only): Siphon Life 1" adds to the arts, each marked with its condition, unless it names
        // the condition already ("Qualities (Earth): Immune (Earth)").
        const said = mark ? splitList(value).map(v => (v.toLowerCase().includes(`(${mark.toLowerCase()})`) ? v : v.replace(/(\s+\d+)?\s*$/, ` (${mark})$1`))).join(", ") : value;
        stat[key] = (stat[key] && mark) ? `${stat[key]}, ${said}` : said;
      }
      return stat;
    };
    const stat = readStat(b.rows);
    // The traits of the family this creature belongs to: printed under the family's title, with no other
    // family's title between there and here.
    const kin = shared.findLast(x => {
      if ( x.end >= b.title ) return false;
      // Kinds are all named in the same size of type: the first after the traits shows which.
      const first = blocks.find(y => (y.title !== undefined) && (y.title > x.end));
      if ( !first || (Boolean(lines[first.title].minor) !== Boolean(lines[b.title].minor)) ) return false;
      // Where the kinds are named in smaller type than the family, any title of the family's size ends it.
      for ( let k = x.end + 1; k < b.title; k++ ) if ( family(k) || (lines[b.title].minor && (marks[k].kind === "heading") && marks[k].creature && !lines[k].minor) ) return false;
      // The first title above the traits is the family's own.
      for ( let k = x.start - 1; (k >= 0) && !taken.has(k); k-- ) if ( marks[k].kind === "heading" ) return family(k);
      return false;
    });
    if ( kin ) {
      const common = readStat(Array.from({ length: kin.end - kin.start + 1 }, (_, n) => kin.start + n));
      const base = v => plain(v).replace(/\s*\(.*$/, "").replace(/\s*[×x]?\s*\d+\s*$/, "").toLowerCase();
      for ( const key of ["Qualitie", "Art", "Antithese", "Dread Power", "Power", "Magic"] ) {
        if ( !common[key] ) continue;
        // What the kind prints for itself stands in place of the family's.
        const own = new Set(splitList(stat[key] ?? "").map(base));
        let dropped = false;
        const kept = splitList(common[key]).filter(v => { if ( !v.startsWith("(") ) dropped = own.has(base(v)); return !dropped; });
        stat[key] = [...kept, stat[key]].filter(Boolean).join(", ");
      }
      // "…replace the Mindless quality with Willful."
      const told = plain(lines.slice(b.start, nextTitle).map(l => l.text).join(" "));
      const swap = told.match(/replaces? the ([A-Z][\w’' -]*?) quality with (?:the )?([A-Z][\w’'-]*(?: [A-Z][\w’'-]*)*)/);
      if ( swap && stat.Qualitie ) stat.Qualitie = splitList(stat.Qualitie).map(q => (plain(q).toLowerCase().startsWith(swap[1].toLowerCase()) ? swap[2] : q)).join(", ");
    }
    // The World Below prints one block for each step of a creature's growth: "Template: Pest/Blight/Scourge/Horror"
    // with "Primary Pool: 6/8/10/12". Each step becomes its own antagonist.
    // A comma the book left out: "Discorporate 1 Hypnotize 2".
    if ( stat.Art ) stat.Art = stat.Art.replace(/(\s\d+)\s+(?=[A-Z])/g, "$1, ");
    const tiers = String(stat.Template ?? "").split("/").map(t => t.trim()).filter(Boolean);
    // A kind of a creature that is printed step by step ("Spirits (Dead)" after "Spirits") has those steps too.
    let variants;
    if ( tiers.length > 1 ) variants = tiers.map((t, n) => [t, tierStat(stat, n, tiers.length), null]);
    else if ( !stat["Primary Pool"] && (bases.length > 1) ) {
      const steps = bases.map(x => x.tier).join("/");
      variants = bases.map((x, n) => [x.tier, tierStat({ ...stat, Template: steps }, n, bases.length), x.entry]);
    }
    else variants = [[null, stat, bases[0]?.entry ?? null]];
    const made = [];
    for ( const [tier, stat, base] of variants ) {
      const pool = v => {
        const s = String(v ?? "");
        return { value: Number(s.match(/\d+/)?.[0] ?? 0), actions: (s.match(/\((.*)\)\s*$/)?.[1] ?? "").trim() };
      };
      const first = v => Number(String(v ?? "").match(/\d+/)?.[0] ?? 0);
      const extras = [];
      if ( stat.Extra ) extras.push(stat.Extra);
      for ( const k of ["Primary Pool", "Secondary Pool", "Desperation Pool", "Injury", "Defense", "Integrity", "Armor"] ) {
        if ( /\d\s*[\/–-]\s*\d/.test(stat[k] ?? "") ) extras.push(`${k}: ${stat[k].replace(/\s*\(.*\)\s*$/, "")}`);
      }
      const armorNote = String(stat.Armor ?? "").match(/\((.*)\)/)?.[1];
      if ( armorNote ) extras.push(`Armor: ${armorNote}`);
      const system = {
        game,
        role: stat.Template ?? "",
        drive: stat.Drive ?? "",
        soul: stat.Soul ?? "",
        initiativePool: stat.Initiative ? first(stat.Initiative) : null,
        pools: { primary: pool(stat["Primary Pool"]), secondary: pool(stat["Secondary Pool"]), desperation: pool(stat["Desperation Pool"]) },
        enhancement: stat.Enhancement ?? "",
        defense: { value: first(stat.Defense) || 1 },
        integrity: { value: first(stat.Integrity) || 1 },
        injuries: { value: 0, max: Math.max(1, first(stat.Injury)) },
        armor: { value: 0, max: first(stat.Armor) },
        extras: extras.join(". "),
        notes: html([...intro, ...describe(before), ...after])
      };
      // A kind of the creature before it ("Spring dragons" after "Dragons") prints only what it adds.
      if ( !stat["Primary Pool"] && base ) {
        for ( const k of ["role", "soul", "initiativePool", "pools", "enhancement", "defense", "integrity", "injuries", "armor"] ) {
          if ( !stat[{ role: "Template", soul: "Soul", initiativePool: "Initiative", pools: "Primary Pool", enhancement: "Enhancement", defense: "Defense", integrity: "Integrity", injuries: "Injury", armor: "Armor" }[k]] ) system[k] = foundry_clone(base.system[k]);
        }
        if ( !stat.Extra && base.system.extras ) system.extras = [base.system.extras, system.extras].filter(Boolean).join(". ");
      }
      if ( system.initiativePool === system.pools.desperation.value ) system.initiativePool = null;
      // "Natural Weapons (Bite: Piercing), (Stinger: Poisonous)" is one quality; "None" is none.
      const named = value => splitList(value ?? "").reduce((list, n) => {
        if ( n.startsWith("(") && list.length ) list[list.length - 1] += ` ${n}`;
        else if ( n && !/^(none|any|n\/a|[-–—])$/i.test(n.replace(/\s*[×x]\s*\d.*$/, "")) && !/^none\s*\(/i.test(n) ) list.push(n);
        return list;
      }, []);
      const items = [
        ...named(stat.Qualitie ?? stat.Qualities).map(n => ({ type: "quality", name: n, system: { description: "" } })),
        // Powers with uses a scene: "Defensive Aura 2" (At the Gates), "Leap ×2" (The World Below, Curseborne).
        ...[["Art", "Antagonist Art"], ["Dread Power", "Dread Power"], ["Antithese", "Antithesis"], ["Power", "Antagonist Power"]].flatMap(([key, suite]) => named(stat[key]).map(n => {
          // "Leap ×2" and "Leap x2", but "Jinx 4" is Jinx with four uses.
          const uses = Number(n.match(/(?:×|\sx)\s*(\d+)(?:\s*\/\s*[×x]?\s*\d+)?\s*$/)?.[1] ?? n.match(/\s(\d+)\s*$/)?.[1] ?? 0);
          const plainName = n.replace(/\s*(?:×|\sx)\s*\d+(?:\s*\/\s*[×x]?\s*\d+)?\s*$/, "").replace(/\s+\d+\s*$/, "");
          return { type: "power", name: plainName, system: { suite, uses, description: "" } };
        })),
        ...splitList(stat.Magic ?? "").map(n => ({ type: "spell", name: n, system: { ...(game === "core" ? {} : { game }), description: "" } }))
      ];
      const entry = { kind: "antagonist", name: tier ? `${name} (${tier})` : name, page: lines[b.title].page ?? lines[b.start].page, system, items };
      // Where it stands in the lines it was read from, for a caller that files the text around it (not kept in JSON).
      Object.defineProperty(entry, "_at", { value: { title: b.title, start: b.start, end: b.end, base: name, tier }, enumerable: false });
      if ( !stat["Primary Pool"] && base ) {
        const own = new Set(items.map(i => `${i.type}:${i.name.replace(/\s*\(.*$/, "").toLowerCase()}`));
        entry.items = [...base.items.filter(i => !own.has(`${i.type}:${i.name.replace(/\s*\(.*$/, "").toLowerCase()}`)).map(foundry_clone), ...items];
      }
      made.push({ tier, entry });
      out.push(entry);
    }
    if ( stat["Primary Pool"] ) bases = made;
  });
  return out;
}

/** One step's values from a block that prints every step: "6/8/10/12 (Hunt, Stealth)" gives "8 (Hunt, Stealth)". */
function tierStat(stat, n, count) {
  const out = {};
  const steps = String(stat.Template).split("/").map(t => t.trim().toLowerCase());
  const tier = steps[n];
  for ( const [key, value] of Object.entries(stat) ) {
    if ( key === "Template" ) { out[key] = String(value).split("/")[n].trim(); continue; }
    if ( /^(Art|Dread Power|Antithese|Power|Magic|Qualitie)$/.test(key) ) {
      // "Entangle ×1/×2/×2/×2": this step's uses; a power at ×0 is not had at this step.
      out[key] = splitList(value).map(item => {
        // "Siphon Life (Adept Only) 1": only at that step.
        const only = item.match(/\s*\((\w+)(?: Only)?\)/i);
        if ( only && steps.includes(only[1].toLowerCase()) ) {
          if ( only[1].toLowerCase() !== tier.toLowerCase() ) return null;
          item = item.replace(only[0], "");
        }
        const m = item.match(/^(.*?)\s*((?:[×x]\s*\d+\s*\/\s*)+[×x]\s*\d+)\s*$/);
        if ( !m ) return item;
        const uses = m[2].split("/").map(u => Number(u.replace(/\D/g, "")));
        if ( uses.length < count ) return item;
        return uses[n] ? `${m[1]} ×${uses[n]}` : null;
      }).filter(Boolean).join(", ");
      continue;
    }
    // "+1/+2 Lies", "+1/+2/+3 to destroy objects, +0/+1/+2 to instill fear": each part has its steps, then its words.
    if ( /^Enhancements?$/.test(key) ) {
      const parts = splitList(String(value)).map(part => part.match(/^((?:\+?\d+\s*\/\s*)+\+?\d+)(\s+[^/]*)?$/));
      if ( parts.length && parts.every(m => m && (m[1].split("/").length === count)) && parts.some(m => m[2]) ) {
        // A step at +0 has nothing to name: "+0/+1 Lies" is "+0" at the first step, "+1 Lies" at the second.
        const each = parts.map(m => [m[1].split("/")[n].trim(), m[2] ?? ""]);
        const real = each.filter(([v]) => !/^\+?0$/.test(v));
        out[key] = real.length ? real.map(([v, words]) => `${v}${words}`).join(", ") : each[0][0];
        continue;
      }
    }
    // "0/1 (4)/3 (12)": each step has its own note.
    const each = String(value).split("/");
    if ( (each.length === count) && ((key === "Soul") || (each.filter(x => /\(/.test(x)).length > 1)) ) { out[key] = each[n].trim(); continue; }
    const note = String(value).match(/\s*(\([^()]*(?:\([^()]*\)[^()]*)*\))\s*$/);
    const bare = note ? String(value).slice(0, note.index) : String(value);
    const parts = bare.split("/");
    out[key] = (parts.length === count) ? `${parts[n].trim()}${note ? ` ${note[1]}` : ""}` : value;
  }
  return out;
}

/* Readers of one entry per heading, shared by the Curseborne and World Below readers. */

/** A "Label: value" line and the lines its value wraps onto: the value and the index after its last line. */
function labelAt(t, i, re) {
  let value = t[i].replace(re, "").trim();
  let k = i + 1;
  for ( ; (k < t.length) && t[k] && !/^[A-Z][A-Za-z /-]{1,30}:/.test(t[k]) && (/[-,(;:&]$|\b(of|and|or|the|to|with|in)$/.test(value) || /^[a-z(•]/.test(t[k]) || ((value.split("(").length > value.split(")").length)) || (t[k].split(" ").length <= 3)) && (k < i + 4); k++ ) value += /[a-z]-$/.test(value) ? t[k] : ` ${t[k]}`;
  return { value: value.replace(/([a-z])- ([a-z])/g, "$1$2").trim(), end: k };
}

export const label = (lines, re) => {
  const t = lines.map(l => (l.blank ? "" : plain(l.text)));
  const i = t.findIndex(x => re.test(x));
  return (i < 0) ? "" : labelAt(t, i, re).value;
};

/**
 * Take the "Label: value" lines a description opens with (Prerequisites, Type, Cost…) out of its lines, each value
 * whole even where the book wraps it, and set each as its own paragraph: the book's next line no longer runs on
 * into the value, nor the value into the text.
 */
/** Description HTML with its opening fields lifted out (see liftFields). */
export const described = (lines, names) => { const f = liftFields(lines, names); return f.html + html(f.rest); };

export function liftFields(lines, names = "Prerequisites?|Injuries|Type|Cost|Attunements?|Entanglement|Range/Scope|Requirements?") {
  const re = new RegExp(`^(${names}):\\s*`);
  const t = lines.map(l => (l.blank ? "" : plain(l.text)));
  const taken = new Set();
  const fields = [];
  for ( let i = 0; i < t.length; i++ ) {
    const m = t[i].match(re);
    if ( !m ) continue;
    const { value, end } = labelAt(t, i, re);
    // Several labels can share a line: "Entanglement: 5 Range/Scope: One building".
    for ( const part of `${m[1]}: ${value}`.split(new RegExp(`\\s+(?=(?:${names}):)`)) ) {
      const [, key, rest] = part.match(/^([^:]+):\s*(.*)$/) ?? [];
      if ( key ) fields.push([key, rest]);
    }
    for ( let k = i; k < end; k++ ) taken.add(k);
    i = end - 1;
  }
  const esc = v => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\*([^*]+)\*/g, "<em>$1</em>");
  return {
    html: fields.map(([k, v]) => `<p><strong>${k}:</strong> ${esc(v)}</p>`).join(""),
    rest: lines.filter((l, k) => !taken.has(k))
  };
}


const SMALL = /^(a|an|and|as|at|by|for|from|in|into|of|on|or|the|to|with|vs\.?)$/i;
/** A heading reads like a title: no sentence punctuation, and its longer words begin with capitals. */
export function titleLike(raw) {
  const t = plain(raw).replace(/\s*\([^()]*\)\s*$/, "");
  // "Boom!" and "Into Position!" are titles; a sentence that ends so is not.
  const shout = /[?!]$/.test(t) && (t.split(/\s+/).length <= 4);
  if ( !t || (/[.?!,;:…”"]$/.test(t) && !shout) || /[.?!…]\s/.test(t) || !/^[A-Z0-9“"'’]/.test(t) ) return false;
  return t.split(/\s+/).every((w, n) => !n || SMALL.test(w) || /^[A-Z0-9“"'’(&–—-]/.test(w) || (w.length < 2));
}

export function sidebar(lines, i) {
  const t = plain(lines[i].text);
  if ( !titleLike(t) ) return true;
  if ( (t.length > 60) || (/[.!?”"]$/.test(t) && (t.length > 25)) ) return true;
  // A title with ordinary text straight below it opens an entry, whatever box stands above it.
  const j = nextFilled(lines, i);
  if ( (j > 0) && !lines[j].heading ) return false;
  // A title above lines of large type is the title of a box; so is one of several titles in a row.
  if ( (j > 0) && !titleLike(lines[j].text) ) return true;
  let run = 1;
  for ( let k = i - 1; (k >= 0) && (lines[k].heading || lines[k].blank); k-- ) if ( lines[k].heading ) run++;
  for ( let k = i + 1; (k < lines.length) && (lines[k].heading || lines[k].blank); k++ ) if ( lines[k].heading ) run++;
  return run >= 3;
}

/**
 * Large type that carries on a sentence ("# and secure a habitat…") belongs to a box, and so does the ordinary
 * line right above it that the sentence started on. Take that one line back off the entry.
 */
export function dropBoxLine(kept, lines, i) {
  let k = i - 1;
  while ( (k >= 0) && lines[k].blank ) k--;
  const last = kept.findLast(l => !l.blank);
  if ( (k < 0) || lines[k].heading || !last || (lines[k].text !== last.text) || (last.text.length < 60) || /[.!?:”"’)]$/.test(plain(last.text)) ) return;
  while ( kept.length && kept.at(-1).blank ) kept.pop();
  kept.pop();
}

/**
 * Walk the lines: a heading accepted by `start` opens an entry, which runs until the next heading that is not a
 * sidebar. `finish` turns the entry's lines into its fields.
 */
export function walk(lines, { start, group = () => {}, finish }) {
  const out = [];
  let current = null;
  const done = () => { if ( current ) { const e = finish(current); if ( e ) out.push(e); } current = null; };
  for ( let i = 0; i < lines.length; i++ ) {
    const l = lines[i];
    if ( !l.heading ) { current?.lines.push(l); continue; }
    if ( sidebar(lines, i) ) {
      // Large type that carries on a sentence: the ordinary line it carries on is part of the same box.
      if ( current && /^[a-z]/.test(plain(l.text)) ) dropBoxLine(current.lines, lines, i);
      continue;
    }
    const opened = start(l, i);
    if ( opened === "stop" ) { done(); break; }
    if ( opened ) { done(); current = { ...opened, page: l.page, lines: [] }; continue; }
    done();
    group(l);
  }
  done();
  return out;
}



/**
 * Where a box of fiction set in large type runs beside the text, a real heading can share its line with the end
 * of the fiction ("always says I'm a clever boy. Burning" + "Agony (Combat)"). Take the title back out.
 */
export function rescueHeadings(lines) {
  const out = lines.map(l => ({ ...l }));
  for ( let i = 0; i < out.length; i++ ) {
    const l = out[i];
    if ( !l.heading || titleLike(l.text) ) continue;
    const tail = plain(l.text).split(/[.?!…”"]\s+/).pop();
    if ( (tail === plain(l.text)) || !tail ) continue;
    if ( /\)$/.test(tail) && titleLike(tail) ) { l.text = tail; continue; }
    const j = nextFilled(out, i);
    const next = (j > 0) && out[j].heading ? plain(out[j].text) : "";
    if ( next && /\)$/.test(next) && titleLike(`${tail} ${next}`) && /^[A-Z]/.test(tail) ) {
      l.text = `${tail} ${next}`;
      out[j] = { ...out[j], blank: true, heading: false, text: "" };
    }
  }
  return out;
}

/** A line of fiction or advice set in larger type: too long, or ending like a sentence, to be a heading. */
export const sidebarLike = l => { const t = plain(l.text); return (t.length > 60) || (/[.!?”"]$/.test(t) && (t.length > 25)); };

/** Status effects ("Bleeding (Combat)") and area effects ("Crowded (Minor)"). */
export function readEffects(lines, type) {
  lines = rescueHeadings(lines);
  return walk(lines, {
    start: l => {
      const name = headingName(l.text);
      if ( type === "areaEffect" && !/\((minor|moderate|major)/i.test(name) ) return null;
      if ( /^(status effects|areas and area effects|area effects)$/i.test(name) ) return null;
      return { name };
    },
    finish: e => {
      // A status effect always says how it ends; an area effect is known by the level in its title.
      if ( (type === "statusEffect") && !e.lines.some(l => /^(Resolution|Consequence):/.test(plain(l.text))) ) return null;
      if ( !e.lines.some(l => !l.blank) ) return null;
      let name = e.name;
      const system = { description: html(e.lines) };
      const paren = name.match(/\s*\(([^()]*)\)\s*$/);
      if ( type === "statusEffect" ) {
        system.category = /social/i.test(paren?.[1] ?? "") ? "social" : (/combat/i.test(paren?.[1] ?? "") ? "combat" : "general");
        if ( paren && /combat|social/i.test(paren[1]) ) name = name.slice(0, paren.index);
      }
      else if ( paren ) { system.level = titleCase(paren[1]).replace(" To ", " to "); name = name.slice(0, paren.index); }
      return { kind: "item", type, name: name.trim(), page: e.page, system };
    }
  });
}

/** Qualities and powers: one per heading. */
export function readNamed(lines, type, { stopAt, suite, groups } = {}) {
  return walk(lines, {
    start: l => {
      const name = headingName(l.text);
      if ( stopAt?.test(name) ) return "stop";
      if ( groups?.test(name) || /^qualities$/i.test(name) ) return null;
      return { name };
    },
    finish: e => {
      if ( !e.lines.some(l => !l.blank) ) return null;
      const system = { description: described(e.lines) };
      if ( type === "power" ) { system.suite = suite; system.cost = [label(e.lines, /^Type:\s*/), label(e.lines, /^Injuries:\s*/) && `Injuries: ${label(e.lines, /^Injuries:\s*/)}`].filter(Boolean).join("; "); }
      return { kind: "item", type, name: e.name, page: e.page, system };
    }
  });
}

/* -------------------------------------------- */
/*  Equipment tables                            */
/* -------------------------------------------- */

/**
 * The example equipment of a book: the PDF reader writes each table as "||= TITLE | DESCRIPTION | TAGS" and one
 * "|| name | … | tags" line a row. Every row becomes a piece of equipment.
 * - A weapon grants +1 Enhancement unless its tags say more ("+2 Enhancement"); so does a tool in At the Gates.
 * - Armor has one box for each Padded tag, and one more to begin with in At the Gates.
 * @param {object[]} lines
 * @param {object} options
 * @param {string} options.game
 */
export function readEquipmentTables(lines, { game } = {}) {
  const out = [];
  let table = null;
  let title = "";
  const titleOf = l => {
    const t = plain(l.text).replace(/^[.=€•❚]+\s*/, "");
    return ((l.heading || /^[A-Z][A-Z ’'&-]+$/.test(t)) && (t.length <= 40)) ? headingName(t) : null;
  };
  for ( let i = 0; i < lines.length; i++ ) {
    const t = lines[i].text ?? "";
    if ( t.startsWith("||= ") ) {
      const header = t.slice(4).split(" | ").map(c => c.trim());
      // The table's title stands above it; a table that runs on over the page keeps the one it had.
      let above = null;
      for ( let k = i - 1, seen = 0; (k >= 0) && (seen < 6) && !above; k-- ) {
        if ( lines[k].blank ) continue;
        if ( lines[k].text.startsWith("||") ) break;
        above = titleOf(lines[k]);
        seen++;
      }
      if ( above ) title = above;
      const at = name => header.findIndex(h => new RegExp(`^${name}$`, "i").test(h));
      table = ((at("TAGS") > 0) && (at("DESCRIPTION") > 0)) ? { header, rank: at("RANK"), description: at("DESCRIPTION"), tags: at("TAGS") } : null;
      if ( table ) {
        const first = headingName(header[0]);
        table.group = /^(type|item|weapons?|armor|tools?)$/i.test(first) ? title : first;
        const what = `${title} ${first}`;
        table.kind = /armou?r/i.test(what) ? "armor" : (/vehicle/i.test(what) ? "vehicle" : (/tool|item|ammunition|one-use/i.test(what) ? "gear" : "weapon"));
      }
      continue;
    }
    if ( !t.startsWith("|| ") || !table ) continue;
    const cells = t.slice(3).split(" | ").map(c => c.trim());
    const name = plain(cells[0] ?? "").replace(/\s*\.$/, "");
    if ( !name ) continue;
    const tagText = plain(cells[table.tags] ?? "").replace(/([A-Za-z])- ([A-Za-z])/g, "$1-$2").replace(/([a-z])\s*[x×]\s*(\d)/g, "$1 ×$2").replace(/([a-z])\(/g, "$1 (");
    const boost = tagText.match(/\+\s*(\d)\s*Enhancement/i);
    const tags = tagText.replace(/\+\s*\d\s*Enhancement\s*,?\s*/i, "").replace(/\s*,\s*/g, ", ").replace(/\.$/, "").trim();
    const padded = [...tags.matchAll(/\bPadded\b(?:\s*[×x]\s*(\d))?/gi)].reduce((n, m) => n + Number(m[1] ?? 1), 0);
    const rank = (table.rank > 0) ? plain(cells[table.rank] ?? "") : "";
    const lead = [table.group, rank].filter(Boolean).join(" · ");
    const esc = v => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\*([^*]+)\*/g, "<em>$1</em>");
    const system = {
      kind: table.kind,
      enhancement: Math.min(3, boost ? Number(boost[1]) : (((table.kind === "weapon") || ((game === "atg") && (table.kind === "gear"))) ? 1 : 0)),
      armor: (table.kind === "armor") ? padded + (game === "atg" ? 1 : 0) : 0,
      tags,
      description: `${lead ? `<p><em>${esc(lead)}</em></p>` : ""}<p>${esc(cells[table.description] ?? "")}</p>`
    };
    out.push({ kind: "item", type: "equipment", name, page: lines[i].page, system });
  }
  return out;
}

/* -------------------------------------------- */
/*  Tricks                                      */
/* -------------------------------------------- */

/** "Dodge (1-3 hits): …", "*Poison (1-3 hits)*: …", "Road Hazard (1 hit quarry, 2 hits hunter): …" */
export const TRICK = /^\*?([A-Z][\w’'!?,&/ -]{1,44}?)\s*\(((?:\d(?:\s*[-–]\s*\d)?\+?|variable|X)\s*hits?[^()]{0,40}|free)\)\*?:\*?\s*(.*)$/i;

/** The kind of Trick a list's title names: "CLOSE COMBAT TRICKS", "Integrity Tricks". */
export function trickCategory(title) {
  const t = title.toLowerCase();
  if ( /defen[sc]e/.test(t) ) return "defense";
  if ( /close combat|melee/.test(t) ) return "closeCombat";
  if ( /ranged/.test(t) ) return "ranged";
  if ( /integrity/.test(t) ) return "integrity";
  if ( /influence|social/.test(t) ) return "influence";
  if ( /magic|spell/.test(t) ) return "spell";
  if ( /large-scale|large scale/.test(t) ) return "largeScale";
  if ( /maneuver/.test(t) ) return "maneuver";
  if ( /\bmoves?\b/.test(t) ) return "move";
  if ( /general/.test(t) ) return "general";
  return "other";
}

/**
 * Every Trick a book prints in a line of its own, wherever it stands: in a list of Tricks, in a box, in a daemon's
 * magic, or inside the Edge, tag or status effect that grants it. What it needs is kept with it:
 * - "Summoned: Flagros" for a Trick of a summoned creature's magic ("Flagros's Magic");
 * - "Has: Detective" for a Trick printed inside another entry of the book.
 * @param {object[]} lines     From readLines.
 * @param {object[]} known     The book's other entries, to tell an entry's title from any other title.
 * @param {object} [options]
 * @param {Set<string>} [options.skip]   Names (lower case) already read some other way.
 */
export function bookTricks(lines, known = [], { skip = new Set() } = {}) {
  const bare = n => plain(n).toLowerCase().replace(/\s*\([^()]*\)\s*$/, "");
  // A rules title read as an entry ("Weapon Tags", "Defense") grants nothing: its Tricks are open to everyone.
  const general = /^((weapon|armor|tool|mundane|magical) )?tags$|^(defense|investigation|integrity|influence|tricks|combat|step \d.*)$/i;
  const owners = new Map(known.filter(e => (e.type !== "trick") && (e.type !== "rule") && !general.test(plain(e.name))).map(e => [bare(e.name), e.name.replace(/\s*\((Grunt|Adept|Elite|Archon|Sovereign|Pest|Blight|Scourge|Horror)\)$/i, "")]));
  const found = [];
  let parent = "";
  let current = null;
  for ( const l of lines ) {
    if ( l.blank ) { if ( current && !current.boxed ) current = null; continue; }
    const t = plain(l.text).replace(/^[€•Y=❚L]\s+/, "");
    const lead = t.replace(/^(?:[A-Z][\w -]{2,30}\s)?Tricks?:\s*/, "");
    // A box's title can run into its first Trick: "…apply to any action: Assist (2 hits): You may…".
    const m = lead.match(TRICK) ?? (l.heading ? t.replace(/^.*?:\s+(?=[A-Z][\w’' -]{1,44}\s*\(\d[^()]*hits?\))/, "").match(TRICK) : null);
    if ( m ) {
      current = { name: m[1].trim(), cost: m[2].trim(), page: l.page, parent, boxed: Boolean(l.heading), text: [m[3]] };
      found.push(current);
      continue;
    }
    // A list's own title, however its small capitals came out: "geneRal tRiCKS", "CLOSE COMBAT TRICKS".
    const list = (l.heading || (t === t.toUpperCase())) && (t.length <= 48) && t.replace(/^#+\s*/, "").match(/^([A-Za-z][A-Za-z ()/-]{0,40}\s)?(tricks|moves|maneuvers)$/i);
    if ( list ) { parent = headingName(t); current = null; continue; }
    const title = (l.heading && titleLike(t) && !sidebarLike(l)) ? headingName(l.text) : (capsName(t) && (t.length <= 48) ? headingName(capsName(t)) : "");
    if ( title ) { parent = title.replace(/\s+\d+$/, ""); current = null; continue; }
    if ( current && (Boolean(l.heading) === current.boxed) ) current.text.push(plain(l.text));
    else current = null;
  }
  const out = [];
  const seen = new Map();
  for ( const e of found ) {
    if ( skip.has(e.name.toLowerCase()) ) continue;
    let body = e.text.reduce((a, b) => (/[a-z]-$/.test(a) ? a.slice(0, -1) + b : `${a} ${b}`), "").trim();
    // Lines of a box are joined before they come here, hyphens and all.
    if ( e.boxed ) body = body.replace(/([a-z])- (?=[a-z])/g, "$1");
    if ( body.replace(/[^A-Za-z]/g, "").length < 12 ) continue;
    const system = { category: "other", cost: e.cost, requires: "", description: "" };
    let group = e.parent;
    const magic = e.parent.match(/^(.+?)[’']s? magic$/i);
    if ( magic ) { system.requires = `Summoned: ${titleCase(magic[1])}`; system.category = "spell"; }
    else if ( /tricks?\b|\bmoves\b|maneuvers/i.test(e.parent) ) system.category = trickCategory(e.parent);
    else if ( owners.has(bare(e.parent)) ) { system.requires = `Has: ${owners.get(bare(e.parent))}`; group = ""; }
    // Any other title above it says nothing sure about the Trick.
    else group = "";
    system.description = (group ? `<p><em>${group}</em></p>` : "") + html([body]);
    // The same Trick printed twice is kept once; two different Tricks of one name say where each is from.
    const key = e.name.toLowerCase();
    const first = seen.get(key);
    let name = e.name;
    if ( first ) {
      if ( (first.system.requires === system.requires) && (first.group === group) ) continue;
      const tail = (system.requires.replace(/^\w+:\s*/, "") || group);
      if ( !tail || seen.has(`${key} (${tail.toLowerCase()})`) ) continue;
      name = `${e.name} (${tail})`;
    }
    const made = { kind: "item", type: "trick", name, page: e.page, system, group };
    seen.set(name.toLowerCase(), made);
    out.push(made);
  }
  // The list a Trick was printed in, so it can be filed with its kind ("General Tricks", "Melee Tricks").
  for ( const e of out ) { if ( e.group ) e.section = e.group; delete e.group; }
  return out;
}
