/**
 * Put the positioned text of a PDF page back into reading order. Lines set in larger type are marked with "# "
 * so the parser can treat them as headings, and italic runs are wrapped in *asterisks*. Read as a whole book
 * (headingLevels), the marks say how large each title is set: "# " for the largest type, "## " for the next…
 *
 * A page is read in bands from top to bottom. A line that runs across the gutter between the columns is read
 * on its own; the lines between two such lines are read as two columns, left first. This copes with pages that
 * have a full-width introduction above two columns, or a full-width box between them.
 */

/** "Italic" and "Bold" from a font's PostScript name, such as "SSYZYI+MercuryTextG2-Italic". */
export function fontStyle(name) {
  const n = String(name ?? "").replace(/^[A-Z]{6}\+/, "");
  return { italic: /italic|oblique|obl\b/i.test(n), bold: /bold|black|heavy|semibold|demi/i.test(n) };
}

/**
 * @param {object[]} items       PDF.js text items.
 * @param {number} width         Page width.
 * @param {object} [options]
 * @param {"auto"|"single"|"two"} [options.columns]
 * @param {number} [options.height]     Page height. Rows in the top and bottom margins are read on their own.
 * @param {Object<string, {italic: boolean, bold: boolean}>} [options.fonts]  Style of each font name on the page.
 * @param {boolean} [options.sizes]     Mark each title with the size of its type ("#{16.1} Title") for headingLevels.
 */
export function pageText(items, width, { columns = "auto", fonts = {}, height = 0, sizes = false } = {}) {
  const words = items.filter(item => typeof item.str === "string" && item.str.trim()).map(item => ({
    text: item.str, x: item.transform[4], y: item.transform[5], width: item.width ?? 0,
    height: Math.abs(item.transform[3]) || item.height || 10,
    italic: Boolean(fonts[item.fontName]?.italic)
  }));
  if ( !words.length ) return "";
  const heights = words.map(w => w.height).sort((a, b) => a - b);
  const normal = heights[Math.floor(heights.length / 2)];
  joinDropCaps(words, normal);

  // Rows: words that share a baseline. Headings drawn twice for a bold or shadow effect would read double.
  const rows = [];
  for ( const word of [...words].sort((a, b) => (b.y - a.y) || (a.x - b.x)) ) {
    let row = rows.find(r => Math.abs(r.y - word.y) < Math.max(2, normal * 0.25));
    if ( !row ) { row = { y: word.y, words: [] }; rows.push(row); }
    const same = word.text.trim().toLowerCase();
    if ( row.words.some(w => (Math.abs(w.x - word.x) < Math.max(3, normal * 0.3)) && (w.text.trim().toLowerCase() === same)) ) continue;
    row.words.push(word);
  }
  rows.sort((a, b) => b.y - a.y);

  // The gutter: the widest strip near the middle of the page that (almost) no body text crosses.
  const body = words.filter(w => w.height <= normal * 1.15);
  const covers = (w, x, pad = 0) => (w.x - pad < x) && (w.x + w.width + pad > x);
  const clear = normal * 0.45;
  let gutter = width / 2;
  let [gapLeft, gapRight] = [gutter, gutter];
  if ( columns !== "single" ) {
    const from = Math.round(width * 0.38);
    const to = Math.round(width * 0.62);
    const counts = [];
    for ( let x = from; x <= to; x++ ) counts.push(body.filter(w => covers(w, x)).length);
    const least = Math.min(...counts);
    let best = null;
    for ( let i = 0; i < counts.length; i++ ) {
      if ( counts[i] !== least ) continue;
      let j = i;
      while ( (j + 1 < counts.length) && (counts[j + 1] === least) ) j++;
      const run = { left: from + i, right: from + j };
      const mid = (run.left + run.right) / 2;
      if ( !best || (j - i > best.right - best.left) || ((j - i === best.right - best.left) && (Math.abs(mid - width / 2) < Math.abs((best.left + best.right) / 2 - width / 2))) ) best = run;
      i = j;
    }
    [gapLeft, gapRight] = [best.left, best.right];
    gutter = (gapLeft + gapRight) / 2;
  }
  // A word bridges the gutter when it reaches into the empty strip from one side and out of it on the other.
  const reach = Math.min(clear, (gapRight - gapLeft) * 0.3);
  const bridges = w => (w.x < gapRight - reach) && (w.x + w.width > gapLeft + reach);
  // A row runs across both columns when its text really crosses the gutter: a word reaches well into both sides,
  // or words of the same size stand on both sides of it (a table row, a centred title). A heading set a little
  // out into the gutter, beside smaller text or nothing, does not.
  const crosses = (row, w) => {
    if ( !bridges(w) ) return false;
    const beside = o => (o !== w) && (Math.abs(o.height - w.height) <= w.height * 0.2);
    const left = (gapLeft - w.x >= normal * 0.8) || row.words.some(o => beside(o) && (o.x < w.x));
    const right = (w.x + w.width - gapRight >= normal * 0.8) || row.words.some(o => beside(o) && (o.x > w.x));
    return left && right;
  };
  // A line of one piece whose word space happens to fall on the gutter: the words either side of it stand only a
  // word space apart, where the columns stand a gutter apart.
  const continuous = row => {
    const left = row.words.filter(w => w.x + w.width <= gapRight).sort((a, b) => (b.x + b.width) - (a.x + a.width))[0];
    const right = row.words.filter(w => w.x >= gapLeft).sort((a, b) => a.x - b.x)[0];
    if ( !left || !right || (left === right) || (Math.abs(left.height - right.height) > left.height * 0.2) ) return false;
    const gap = right.x - (left.x + left.width);
    if ( gap <= left.height * 0.5 ) return true;
    // A title in large type has wider spaces; it is one title when it is centred on the page.
    const x0 = Math.min(...row.words.map(w => w.x));
    const x1 = Math.max(...row.words.map(w => w.x + w.width));
    return (left.height > normal * 1.15) && (gap <= left.height) && (Math.abs((x0 + x1) / 2 - width / 2) <= width * 0.06);
  };
  const spans = row => (columns === "single") || ((columns !== "two") && (row.words.some(w => crosses(row, w)) || continuous(row)));

  // Read the rows band by band.
  const out = [];
  let region = [];
  const flush = () => {
    if ( !region.length ) return;
    const left = region.map(r => ({ y: r.y, title: r.title, words: r.words.filter(w => w.x + w.width / 2 < gutter) })).filter(r => r.words.length);
    const right = region.map(r => ({ y: r.y, title: r.title, words: r.words.filter(w => w.x + w.width / 2 >= gutter) })).filter(r => r.words.length);
    out.push(...renderRows(left, normal, sizes));
    if ( left.length && right.length ) out.push("");
    out.push(...renderRows(right, normal, sizes));
    region = [];
  };
  // Running heads and page numbers sit in the margins; read them apart so they never join a column.
  const margin = normal * 3.5;
  const edge = row => height && ((row.y < margin) || (row.y > height - margin));
  // A page that is mostly a stat block or a table set large has a large "normal": a title there is no larger than
  // the page's type, but it is one short line in title case standing larger than the line above it and the line
  // below it in its own column.
  const tall = row => Math.max(...row.words.map(w => w.height));
  const extent = row => [Math.min(...row.words.map(w => w.x)), Math.max(...row.words.map(w => w.x + w.width))];
  const flow = rows.filter(r => r.words.length && !edge(r));
  const minor = /^(a|an|and|as|at|by|for|from|in|into|of|on|or|the|to|with)$/;
  flow.forEach((row, i) => {
    const h = tall(row);
    if ( (h > normal * 1.15) || (h < normal * 0.98) || row.words.some(w => w.height < h * 0.94) ) return;
    const text = [...row.words].sort((a, b) => a.x - b.x).map(w => w.text).join(" ").replace(/\s+/g, " ").trim();
    const parts = text.split(" ");
    if ( (text.length > 48) || (parts.length > 6) || !/^[A-Z][A-Za-z’' &-]*$/.test(text) || parts.some((w, n) => n && !minor.test(w) && !/^[A-Z&]/.test(w)) ) return;
    // The lines above and below it in the same column: the nearest rows that stand over or under its own words.
    const [x0, x1] = extent(row);
    const beside = r => { const [a, b] = extent(r); return (a < x1 + normal) && (b > x0 - normal) && r.words.some(w => (w.x < x1) && (w.x + w.width > x0 - normal * 0.5)); };
    const above = flow.slice(0, i).findLast(beside);
    const below = flow.slice(i + 1).find(beside);
    if ( !above || !below || (above.y - row.y > h * 4) || (row.y - below.y > h * 4) ) return;
    const near = (r, x) => Math.max(...r.words.filter(w => (w.x < x1 + normal) && (w.x + w.width > x0 - normal)).map(w => w.height), 0) || x;
    if ( (near(above, h) * 1.2 > h) || (near(below, h) * 1.2 > h) ) return;
    row.title = true;
  });
  // A box set in larger type across both columns (a quotation, a piece of fiction) shares baselines with the
  // columns' text. Lift its words out so the columns read on their own; the box is read after them.
  const floats = [];
  for ( const row of rows ) {
    const big = row.words.filter(w => w.height > normal * 1.15);
    const small = row.words.filter(w => w.height <= normal * 1.15);
    if ( big.length && small.length && big.some(w => bridges(w)) && !small.some(w => bridges(w)) ) {
      floats.push({ y: row.y, words: big });
      row.words = small;
    }
  }
  // The same box where its lines have baselines of their own: a row of larger type across the gutter, with the
  // columns' text standing to its left and right at the same height, is inset in the columns, not a title above them.
  if ( columns !== "single" ) {
        for ( const row of rows ) {
      if ( !row.words.length || edge(row) || row.words.some(w => w.height <= normal * 1.15) || !row.words.some(w => bridges(w)) ) continue;
      const h = Math.max(...row.words.map(w => w.height));
      const x0 = Math.min(...row.words.map(w => w.x));
      const x1 = Math.max(...row.words.map(w => w.x + w.width));
      // Type only a little larger than the text; a title above the columns is much larger and stands clear of them.
      if ( h > normal * 1.6 ) continue;
      const level = words.filter(w => !row.words.includes(w) && (Math.abs(w.height - h) > h * 0.06) && (w.y >= row.y - h) && (w.y <= row.y + h));
      if ( level.some(w => w.x + w.width <= x0) && level.some(w => w.x >= x1) && level.some(w => w.height <= normal * 1.15) ) { floats.push({ y: row.y, words: row.words }); row.words = []; }
    }
  }
  // The box's short lines do not reach the gutter: lines of the same type within its outline belong to it too.
  if ( floats.length ) {
    const sizes = floats.flatMap(f => f.words.map(w => w.height)).sort((a, b) => a - b);
    const h = sizes[Math.floor(sizes.length / 2)];
    const x0 = Math.min(...floats.flatMap(f => f.words.map(w => w.x))) - normal;
    const x1 = Math.max(...floats.flatMap(f => f.words.map(w => w.x + w.width))) + normal;
    for ( let grown = true; grown; ) {
      grown = false;
      const ys = floats.map(f => f.y);
      const [top, bottom] = [Math.max(...ys) + h * 2, Math.min(...ys) - h * 2];
      for ( const row of rows ) {
        if ( (row.y > top) || (row.y < bottom) || edge(row) ) continue;
        const inside = row.words.filter(w => (w.height > normal * 1.15) && (Math.abs(w.height - h) <= h * 0.06) && (w.x >= x0) && (w.x + w.width <= x1));
        if ( !inside.length ) continue;
        floats.push({ y: row.y, words: inside });
        row.words = row.words.filter(w => !inside.includes(w));
        grown = true;
      }
    }
  }
  // A section title in very large type at the head of the page is read first, even when it is set to the right.
  const topTitle = row => (columns !== "single") && row.words.length && row.words.every(w => (w.height >= normal * 2.5) && (w.x > gutter))
    && !rows.some(r => (r !== row) && r.words.length && !edge(r) && (r.y > row.y));
  // A section title in very large type that stands in one column, where both columns stop just above it and the
  // other column stays empty beside it, starts a new band: what is above it in both columns is read first.
  const side = w => (w.x + w.width / 2 < gutter ? 0 : 1);
  const bandStart = row => {
    if ( columns === "single" ) return false;
    const h = Math.max(...row.words.map(w => w.height));
    if ( (h < normal * 2.5) || row.words.some(w => w.height < normal * 2) ) return false;
    const mine = side(row.words[0]);
    if ( row.words.some(w => side(w) !== mine) ) return false;
    const others = rows.filter(r => (r !== row) && !edge(r) && !spans(r));
    const here = others.filter(r => r.words.some(w => side(w) === mine)).map(r => r.y);
    const there = others.filter(r => r.words.some(w => side(w) !== mine)).map(r => r.y);
    const above = ys => Math.min(...ys.filter(y => y > row.y), Infinity);
    const below = ys => Math.max(...ys.filter(y => y < row.y), -Infinity);
    const [a1, a2, b2] = [above(here), above(there), below(there)];
    if ( !isFinite(a1) || !isFinite(a2) || !isFinite(b2) ) return false;
    return (Math.abs(a1 - a2) <= normal * 4) && (a2 - row.y >= h) && (row.y - b2 >= normal * 1.5) && (a2 - b2 >= h + normal * 2);
  };
  const tables = findTables(rows, normal, edge);
  for ( const row of rows ) {
    if ( !row.words.length ) continue;
    const table = tables.get(row);
    if ( table === null ) continue;
    if ( table ) { flush(); out.push("", ...table, ""); continue; }
    if ( edge(row) || spans(row) || topTitle(row) ) { flush(); out.push(...renderRows([row], normal, sizes)); }
    else if ( region.length && bandStart(row) ) { flush(); out.push(...renderRows([row], normal, sizes)); }
    else region.push(row);
  }
  flush();
  if ( floats.length ) out.push("", ...renderRows(floats.sort((a, b) => b.y - a.y), normal, sizes));
  return out.join("\n").replace(/\n{3,}/g, "\n\n");
}

/**
 * Tables of equipment: a row of column titles in capitals ("WEAPONS  RANK  DESCRIPTION  TAGS") and, below it, the
 * rows of the table, each cell under its title. A table is read cell by cell and written one row to a line:
 * "||= WEAPONS | RANK | DESCRIPTION | TAGS" for the titles, then "|| Dagger | Mundane | A dagger… | Concealable".
 * @returns {Map<object, string[]|null>} For the title row, the table's lines; for each row it took, null.
 */
function findTables(rows, normal, edge) {
  const found = new Map();
  const caps = row => row.words.every(w => /^[A-Z][A-Z0-9 /&’'-]*$/.test(w.text.trim()));
  const cellsOf = row => {
    const sorted = [...row.words].sort((a, b) => a.x - b.x);
    const cells = [];
    for ( const w of sorted ) {
      const last = cells.at(-1);
      if ( last && (w.x - last.end <= normal * 0.7) ) { last.text += ` ${w.text.trim()}`; last.end = w.x + w.width; }
      else cells.push({ x: w.x, end: w.x + w.width, text: w.text.trim() });
    }
    return cells;
  };
  const isHeader = row => {
    if ( !row.words.length || edge(row) || !caps(row) ) return null;
    const cells = cellsOf(row);
    return ((cells.length >= 3) && cells.some(c => /^(DESCRIPTION|TAGS)$/.test(c.text))) ? cells : null;
  };
  const text = words => renderRows([{ y: 0, words }], normal * 3).join(" ").trim();
  for ( let i = 0; i < rows.length; i++ ) {
    const header = isHeader(rows[i]);
    if ( !header || found.has(rows[i]) ) continue;
    const size = Math.max(...rows[i].words.map(w => w.height));
    const starts = header.map(c => c.x);
    const column = w => { let c = -1; starts.forEach((x, n) => { if ( w.x >= x - normal * 0.6 ) c = n; }); return c; };
    const titles = header.map(c => c.text);
    // "SHORT" above "WEAPONS": a title set on two lines.
    const above = rows[i - 1];
    if ( above && caps(above) && (above.y - rows[i].y <= size * 1.4) && above.words.every(w => column(w) === 0) && (cellsOf(above).length === 1) ) {
      titles[0] = `${text(above.words)} ${titles[0]}`;
      found.set(above, null);
    }
    // The rows below, while they keep to the columns and the type of the table.
    const body = [];
    let lastY = rows[i].y;
    for ( let k = i + 1; k < rows.length; k++ ) {
      const row = rows[k];
      if ( !row.words.length ) continue;
      if ( edge(row) || isHeader(row) || (lastY - row.y > size * 2.2) ) break;
      if ( row.words.some(w => (Math.abs(w.height - size) > size * 0.12) || (column(w) < 0)) ) break;
      // The next table's title: one cell in capitals that stands under no column, or over the first title only.
      const next = rows.slice(k + 1).find(r => r.words.length);
      if ( caps(row) && (cellsOf(row).length === 1) && ((column(row.words[0]) > 0 && Math.abs(row.words[0].x - starts[column(row.words[0])]) > normal) || (next && isHeader(next))) ) break;
      body.push(row);
      lastY = row.y;
    }
    if ( !body.length ) continue;
    // A row of the table can take several lines; they stand a line apart, where the rows stand further apart.
    const gaps = body.map((r, n) => (n ? body[n - 1].y - r.y : Infinity));
    const records = [];
    body.forEach((row, n) => {
      if ( gaps[n] > size * 1.25 ) records.push(starts.map(() => []));
      const cells = starts.map(() => []);
      for ( const w of row.words ) cells[column(w)].push(w);
      cells.forEach((words, c) => { if ( words.length ) records.at(-1)[c].push(text(words)); });
    });
    const join = parts => parts.reduce((a, b) => {
      if ( !a ) return b;
      const cut = a.match(/^(.*[A-Za-z])-(\*?)$/);
      if ( cut && /^\*?[a-z]/.test(b) ) return (cut[2] && b.startsWith("*")) ? cut[1] + b.slice(1) : cut[1] + cut[2] + b;
      return `${a} ${b}`;
    }, "").replace(/\*\s*\*/g, " ").replace(/\|/g, "/");
    const lines = [`||= ${titles.join(" | ")}`, ...records.map(r => `|| ${r.map(join).join(" | ")}`)];
    found.set(rows[i], lines);
    for ( const row of body ) found.set(row, null);
  }
  return found;
}

/**
 * A drop cap is one tall letter beside the first lines of a paragraph. Join it to the start of the top line it
 * stands beside, so "M" + "artial practices" reads "Martial practices" and is not taken for a heading.
 */
function joinDropCaps(words, normal) {
  for ( const cap of [...words] ) {
    if ( (cap.text.trim().length !== 1) || !/[A-Za-z]/.test(cap.text) || (cap.height < normal * 2) ) continue;
    const right = cap.x + cap.width;
    const beside = words.filter(w => (w !== cap) && (w.height <= normal * 1.15) && (w.y >= cap.y - normal * 0.5)
      && (w.y <= cap.y + cap.height) && (w.x >= right - normal) && (w.x <= right + normal * 2));
    if ( !beside.length ) continue;
    const top = beside.reduce((a, b) => ((b.y > a.y) || ((b.y === a.y) && (b.x < a.x)) ? b : a));
    top.text = cap.text.trim() + top.text.replace(/^\s+/, "");
    top.width += top.x - cap.x;
    top.x = cap.x;
    words.splice(words.indexOf(cap), 1);
  }
}

/** Turn rows of words into lines: spaces where the words stand apart, # before larger type, *italics*. */
function renderRows(rows, normal, sizes = false) {
  const lines = [];
  let lastY;
  for ( const row of rows ) {
    const sorted = [...row.words].sort((a, b) => a.x - b.x);
    const height = Math.max(...sorted.map(w => w.height));
    const heading = (height > normal * 1.15) || Boolean(row.title);
    let text = "";
    let lastEnd;
    let italic = false;
    for ( const word of sorted ) {
      const gap = (lastEnd !== undefined) && (word.x - lastEnd > normal * 0.12) && !/\s$/.test(text) ? " " : "";
      lastEnd = word.x + word.width;
      // Italic runs are marked for the description; headings are left plain.
      const it = !heading && word.italic && /[A-Za-z]/.test(word.text);
      if ( it !== italic ) {
        if ( italic ) text = text.replace(/\s*$/, m => `*${m}`);
        text += gap;
        if ( it ) text += "*";
        italic = it;
        text += it ? word.text.replace(/^\s+/, "") : word.text;
        continue;
      }
      text += gap + word.text;
    }
    if ( italic ) text = text.replace(/\s*$/, "*");
    text = text.replace(/\*\s*\*/g, " ").replace(/\s+/g, " ").trim();
    if ( !text || (text === "*") ) continue;
    const isHeading = heading && (text.length < 110) && /[A-Za-z]{2}/.test(text);
    if ( (lastY !== undefined) && (lastY - row.y > normal * 1.8) ) lines.push("");
    lastY = row.y;
    lines.push(isHeading ? `\n#${sizes ? `{${height.toFixed(1)}}` : ""} ${text}\n` : text);
  }
  return lines;
}

/**
 * Turn the sizes pageText marked the titles with into levels for the whole book: "# " for the largest type any
 * title is set in, "## " for the next size down, and so on. Sizes within a twentieth of each other are one level.
 * @param {{page: number, text: string}[]} pages
 */
export function headingLevels(pages) {
  const mark = /^#\{(\d+(?:\.\d+)?)\} /gm;
  const found = new Set();
  for ( const p of pages ) for ( const m of p.text.matchAll(mark) ) found.add(Number(m[1]));
  const level = new Map();
  let top = Infinity;
  let n = 0;
  for ( const size of [...found].sort((a, b) => b - a) ) {
    if ( size < top * 0.95 ) { top = size; n = Math.min(9, n + 1); }
    level.set(size, n);
  }
  return pages.map(p => ({ ...p, text: p.text.replace(mark, (m, size) => `${"#".repeat(level.get(Number(size)) ?? 1)} `) }));
}

/** Read "1-10, 15" into a sorted list of page numbers; empty means every page. */
export function pageRange(spec, total) {
  if ( !spec?.trim() ) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = new Set();
  for ( const part of spec.split(",") ) {
    const match = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if ( !match ) throw new Error("Pages must look like 1-10, 15, 20-25.");
    const start = Number(match[1]);
    const end = Number(match[2] ?? match[1]);
    if ( (start < 1) || (end < start) || (end > total) ) throw new Error(`Pages must stay within 1–${total}.`);
    for ( let i = start; i <= end; i++ ) pages.add(i);
  }
  return [...pages].sort((a, b) => a - b);
}

/**
 * The difference between a page's number in the PDF and the number printed on it, found from the page numbers
 * printed at the foot or head of the pages. Returns 0 when it cannot be told.
 */
export function detectOffset(pages) {
  const votes = new Map();
  for ( const page of pages ) {
    const lines = page.text.split("\n").map(l => l.replace(/^#+\s*/, "").replace(/\*/g, "").trim()).filter(Boolean);
    for ( const line of [...lines.slice(0, 3), ...lines.slice(-3)] ) {
      const m = line.match(/^(\d{1,3})(?:\s+[A-Z][^\d]{2,60})?$/i) ?? line.match(/^[A-Z][^\d]{2,60}?\s+(\d{1,3})$/i);
      if ( !m ) continue;
      const diff = Number(m[1]) - page.page;
      if ( Math.abs(diff) > 20 ) continue;
      votes.set(diff, (votes.get(diff) ?? 0) + 1);
    }
  }
  const [best] = [...votes].sort((a, b) => b[1] - a[1]);
  return (best && (best[1] >= Math.max(2, pages.length * 0.3))) ? best[0] : 0;
}

/** Drop page numbers and the lines repeated at the top or bottom of most pages. */
export function removeRunningHeaders(pages, offset = null) {
  const counts = new Map();
  const key = line => line.replace(/^#+\s*/, "").replace(/\d+/g, "#").trim();
  for ( const page of pages ) {
    const lines = page.text.split("\n").filter(Boolean);
    for ( const line of new Set([...lines.slice(0, 2), ...lines.slice(-2)].map(key)) ) counts.set(line, (counts.get(line) ?? 0) + 1);
  }
  return pages.map(page => {
    const lines = page.text.split("\n");
    const filled = lines.map((l, i) => i).filter(i => lines[i].trim());
    const edge = new Set([...filled.slice(0, 2), ...filled.slice(-2)]);
    return { ...page, text: lines.filter((line, i) => {
      const bare = line.replace(/^#+\s*/, "").trim();
      if ( /^\d{1,3}$/.test(bare) ) return false;
      if ( !edge.has(i) ) return true;
      // A folio like "168 CHAPTER FOUR: ARTS AND MAGIC" or "Diviner 95", when its number is this page's.
      const folio = bare.match(/^(\d{1,3})\s+[A-Z][A-Z ’'&:-]{2,60}$/i) ?? bare.match(/^[A-Z][A-Z ’'&:-]{2,40}\s+(\d{1,3})$/i);
      if ( folio && (offset !== null) && (Number(folio[1]) === page.page + offset) ) return false;
      return !((pages.length >= 3) && ((counts.get(key(line)) ?? 0) >= Math.max(3, pages.length * 0.6)));
    }).join("\n") };
  });
}
