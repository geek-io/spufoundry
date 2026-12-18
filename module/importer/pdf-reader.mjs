import { pageText, pageRange, removeRunningHeaders, detectOffset, fontStyle, headingLevels } from "./pdf-layout.mjs";

/**
 * Read the text of a PDF in the browser with PDF.js (vendor/pdfjs). The file never leaves this computer.
 * Each page starts with a [[p.N]] line so entries can be given their page; N is the PDF page plus offset.
 * Titles are marked "# ", "## ", "### "… from the largest type in the book down, so a reader can tell a section
 * from the parts under it.
 */

let library = null;
async function loadLibrary() {
  if ( library ) return library;
  const vendor = new URL("../../vendor/pdfjs/", import.meta.url);
  library = await import(new URL("pdf.mjs", vendor).href);
  library.GlobalWorkerOptions.workerSrc = new URL("pdf.worker.mjs", vendor).href;
  return library;
}

/**
 * Open a PDF and keep it open, so other pages can be read later without loading the file again.
 * Call close() on the result when done with it.
 * @returns {Promise<{pdf: object, total: number, close: Function}>}
 */
export async function openPDF(bytes, { pdfjs } = {}) {
  pdfjs ??= await loadLibrary();
  // PDF.js hands the bytes to its worker; give it a copy so the caller's stay usable.
  const task = pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false, fontExtraProperties: true });
  try {
    const pdf = await task.promise;
    return { pdf, total: pdf.numPages, close: () => task.destroy() };
  }
  catch (err) {
    await task.destroy();
    if ( err.name === "PasswordException" ) throw new Error("This PDF needs a password. Open an unlocked copy and try again.");
    throw err;
  }
}

/**
 * Read pages of an open PDF (or of PDF bytes, which are opened and closed again).
 * @param {object|Uint8Array} source     The result of openPDF, or the bytes of a PDF.
 * @param {object} [options]
 * @param {string} [options.pages]       "1-10, 15"; empty for every page.
 * @param {string} [options.columns]     "auto", "single" or "two".
 * @param {number|"auto"} [options.offset]  Added to the PDF page number to give the printed page number.
 */
export async function extractPDF(source, { pages = "", columns = "auto", offset = 0, onProgress = () => {}, signal, pdfjs } = {}) {
  const opened = (source instanceof Uint8Array) ? await openPDF(source, { pdfjs }) : source;
  const canceled = () => new Error("Reading the PDF was canceled.");
  const output = [];
  const warnings = [];
  try {
    if ( signal?.aborted ) throw canceled();
    const { pdf } = opened;
    const selected = pageRange(pages, pdf.numPages);
    for ( const [index, number] of selected.entries() ) {
      if ( signal?.aborted ) throw canceled();
      onProgress(`Reading page ${number} (${index + 1} of ${selected.length})…`);
      const page = await pdf.getPage(number);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      // The font names tell which runs are italic; they are only known once the page's drawing is loaded.
      const fonts = {};
      try {
        await page.getOperatorList();
        for ( const id of Object.keys(content.styles ?? {}) ) {
          try { fonts[id] = fontStyle(page.commonObjs.get(id)?.name); } catch { /* A font that never loaded has no style. */ }
        }
      } catch { /* Without fonts the text is still read, only without italics. */ }
      const text = pageText(content.items, viewport.width, { columns, fonts, height: viewport.height, sizes: true });
      if ( text.replace(/\s/g, "").length < 30 ) warnings.push(`Page ${number} has no readable text. It may be a picture or a scan.`);
      output.push({ page: number, text });
      page.cleanup();
    }
    const levelled = headingLevels(output);
    const shift = (offset === "auto") ? detectOffset(levelled) : (Number(offset) || 0);
    const cleaned = removeRunningHeaders(levelled, shift);
    const text = cleaned.map(p => `[[p.${p.page + shift}]]\n${p.text}`).join("\n\n");
    return { text, pages: cleaned, warnings, total: pdf.numPages, offset: shift };
  }
  catch (err) {
    if ( signal?.aborted ) throw canceled();
    throw err;
  }
  finally {
    if ( opened !== source ) await opened.close();
  }
}
