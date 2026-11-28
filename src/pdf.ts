// PDF loading, quote matching and highlight geometry, built on pdf.js.
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy, type PageViewport } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

GlobalWorkerOptions.workerSrc = workerUrl;

const docs = new Map<string, Promise<PDFDocumentProxy>>();

/** Load (and cache) a PDF from a URL or from raw bytes stored under a key. */
export function loadPdf(key: string, src: string | (() => Promise<ArrayBuffer>)): Promise<PDFDocumentProxy> {
  let p = docs.get(key);
  if (!p) {
    p = (async () => {
      const data = typeof src === "string" ? undefined : new Uint8Array(await src());
      return getDocument(data ? { data, verbosity: 0 } : { url: src as string, verbosity: 0 }).promise;
    })();
    docs.set(key, p);
    p.catch(() => docs.delete(key));
  }
  return p;
}

interface Item {
  str: string;
  transform: number[];
  width: number;
  height: number;
  hasEOL: boolean;
}

/**
 * Each page's text with all whitespace removed and case/punctuation folded, plus a map from
 * every character back to the pdf.js text item (and position in it) it came from. Matching on
 * this "compact" form ignores line breaks and spacing differences between the PDF and a quote.
 */
interface PageText {
  items: Item[];
  compact: string;
  owner: { item: number; pos: number }[];
  itemLength: number[];
}

const fold = (s: string) =>
  s
    .toLowerCase()
    .replace(/[‘’‛′]/g, "'")
    .replace(/[“”‟″]/g, '"')
    .replace(/[‐-―−]/g, "-")
    .replace(/\s+/g, "");

const pageTexts = new WeakMap<PDFDocumentProxy, Map<number, Promise<PageText>>>();

function pageText(doc: PDFDocumentProxy, pageNum: number): Promise<PageText> {
  let perDoc = pageTexts.get(doc);
  if (!perDoc) pageTexts.set(doc, (perDoc = new Map()));
  let p = perDoc.get(pageNum);
  if (!p) {
    p = (async () => {
      const page = await doc.getPage(pageNum);
      const content = await page.getTextContent();
      const items = content.items.filter((i) => "str" in i) as Item[];
      let compact = "";
      const owner: PageText["owner"] = [];
      const itemLength: number[] = [];
      items.forEach((it, idx) => {
        const f = fold(it.str);
        itemLength.push(f.length);
        for (let k = 0; k < f.length; k++) owner.push({ item: idx, pos: k });
        compact += f;
      });
      return { items, compact, owner, itemLength };
    })();
    perDoc.set(pageNum, p);
  }
  return p;
}

export interface QuoteMatch {
  page: number;
  /** Rectangles in PDF user space: [x, yBottom, x2, yTop]. Convert with a viewport to draw. */
  boxes: [number, number, number, number][];
}

/** Find a quote in the PDF, trying the hinted page first. Returns null if it isn't there. */
export async function findQuote(doc: PDFDocumentProxy, quote: string, hintPage?: number): Promise<QuoteMatch | null> {
  const needle = fold(quote);
  if (needle.length < 3) return null;
  const order = [...Array(doc.numPages).keys()].map((i) => i + 1);
  if (hintPage && hintPage >= 1 && hintPage <= doc.numPages) {
    order.splice(order.indexOf(hintPage), 1);
    order.unshift(hintPage);
  }
  for (const pageNum of order) {
    const t = await pageText(doc, pageNum);
    const at = t.compact.indexOf(needle);
    if (at < 0) continue;
    // Collect, per item, the first and last matched character.
    const spans = new Map<number, [number, number]>();
    for (let c = at; c < at + needle.length; c++) {
      const { item, pos } = t.owner[c];
      const s = spans.get(item);
      spans.set(item, s ? [s[0], pos] : [pos, pos]);
    }
    const boxes: QuoteMatch["boxes"] = [];
    for (const [idx, [from, to]] of spans) {
      const it = t.items[idx];
      const len = t.itemLength[idx] || 1;
      const x = it.transform[4];
      const y = it.transform[5];
      const h = it.height || Math.hypot(it.transform[2], it.transform[3]) || 10;
      const x1 = x + (it.width * from) / len;
      const x2 = x + (it.width * (to + 1)) / len;
      boxes.push([x1, y - h * 0.25, x2, y + h * 0.95]);
    }
    return { page: pageNum, boxes };
  }
  return null;
}

/** A PDF box as a CSS rectangle on a page rendered with this viewport. */
export function boxToCss(viewport: PageViewport, [x1, y1, x2, y2]: [number, number, number, number]) {
  const [ax, ay] = viewport.convertToViewportPoint(x1, y2);
  const [bx, by] = viewport.convertToViewportPoint(x2, y1);
  return { left: Math.min(ax, bx), top: Math.min(ay, by), width: Math.abs(bx - ax), height: Math.abs(by - ay) };
}

/** Bytes -> base64 without blowing the call stack on large files. */
export function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
