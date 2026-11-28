// Uploaded leases live in this browser (IndexedDB), and every field's source quote is checked
// against the PDF text so the UI can say "verified in source" or "needs review".
import { useEffect, useState } from "react";
import { get, set, del } from "idb-keyval";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { SOURCE_FIELDS, samplePdfUrl, type Lease, type SourceField } from "./leases";
import { findQuote, loadPdf } from "./pdf";

const UPLOADS_KEY = "uploaded-leases";
const pdfKey = (id: string) => `pdf:${id}`;

export async function loadUploads(): Promise<Lease[]> {
  return (await get<Lease[]>(UPLOADS_KEY)) ?? [];
}

export async function saveUpload(lease: Lease, pdf: ArrayBuffer, all: Lease[]) {
  await set(pdfKey(lease.id), pdf);
  await set(UPLOADS_KEY, all);
}

export async function removeUpload(id: string, all: Lease[]) {
  await del(pdfKey(id));
  await set(UPLOADS_KEY, all);
}

/** The lease's PDF, from /public for samples or IndexedDB for uploads. */
export function leasePdf(lease: Lease): Promise<PDFDocumentProxy> {
  if (!lease.uploaded) return loadPdf(lease.id, samplePdfUrl(lease));
  return loadPdf(lease.id, async () => {
    const buf = await get<ArrayBuffer>(pdfKey(lease.id));
    if (!buf) throw new Error("This lease's PDF is no longer stored in this browser.");
    return buf;
  });
}

/** verified = the quote is in the PDF; review = a quote was given but can't be found; none = no source. */
export type Check = "verified" | "review" | "none";
export type Checks = Partial<Record<SourceField, Check>>;

/** Check every field's quote against its PDF. Results are keyed by lease id. */
export function useSourceChecks(leases: Lease[]): Record<string, Checks> {
  const [checks, setChecks] = useState<Record<string, Checks>>({});
  useEffect(() => {
    let cancelled = false;
    for (const lease of leases) {
      if (checks[lease.id]) continue;
      (async () => {
        const result: Checks = {};
        let doc: PDFDocumentProxy | null = null;
        try {
          doc = await leasePdf(lease);
        } catch {
          /* PDF missing: every quoted field becomes "review" */
        }
        for (const f of SOURCE_FIELDS) {
          const src = lease.sources?.[f];
          if (!src?.quote) result[f] = "none";
          else result[f] = doc && (await findQuote(doc, src.quote, src.page)) ? "verified" : "review";
        }
        if (!cancelled) setChecks((c) => ({ ...c, [lease.id]: result }));
      })();
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leases]);
  return checks;
}

export const reviewCount = (c?: Checks) => (c ? Object.values(c).filter((v) => v !== "verified").length : 0);
