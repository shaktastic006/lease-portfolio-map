import { useEffect, useRef, useState } from "react";
import type { PageViewport } from "pdfjs-dist";
import type { Lease } from "./leases";
import type { SourceEntry } from "./terms";
import type { Review, ReviewStatus } from "./reviews";
import { boxToCss, findQuote, type QuoteMatch } from "./pdf";
import { leasePdf, type Check } from "./store";

interface Props {
  lease: Lease;
  entry: SourceEntry;
  check?: Check;
  review?: Review;
  onReview: (status: ReviewStatus | null) => void;
  onClose: () => void;
}

const WIDTH = 620;

/** Opens the lease PDF on the page a field came from, with the source text highlighted. */
export default function PdfViewer({ lease, entry, check, review, onReview, onClose }: Props) {
  const source = entry.source;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [page, setPage] = useState(source?.page ?? 1);
  const [pages, setPages] = useState(1);
  const [match, setMatch] = useState<QuoteMatch | null>(null);
  const [viewport, setViewport] = useState<PageViewport | null>(null);

  // Find the quote once per field, then jump to its page.
  useEffect(() => {
    let cancelled = false;
    setState("loading");
    setMatch(null);
    (async () => {
      try {
        const doc = await leasePdf(lease);
        const m = source ? await findQuote(doc, source.quote, source.page) : null;
        if (cancelled) return;
        setPages(doc.numPages);
        setMatch(m);
        setPage(m?.page ?? source?.page ?? 1);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : String(e));
          setState("error");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [lease, entry.key, source]);

  // Render the current page.
  useEffect(() => {
    let cancelled = false;
    let task: { cancel: () => void; promise: Promise<void> } | null = null;
    (async () => {
      try {
        const doc = await leasePdf(lease);
        const pdfPage = await doc.getPage(page);
        const base = pdfPage.getViewport({ scale: 1 });
        const vp = pdfPage.getViewport({ scale: WIDTH / base.width });
        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;
        const ratio = window.devicePixelRatio || 1;
        canvas.width = Math.floor(vp.width * ratio);
        canvas.height = Math.floor(vp.height * ratio);
        canvas.style.width = `${vp.width}px`;
        canvas.style.height = `${vp.height}px`;
        task = pdfPage.render({
          canvas,
          viewport: vp,
          transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : undefined,
        });
        await task.promise;
        if (cancelled) return;
        setViewport(vp);
        setState((s) => (s === "error" ? s : "ready"));
      } catch (e) {
        if (!cancelled && !(e instanceof Error && e.name === "RenderingCancelledException")) {
          setError(e instanceof Error ? e.message : String(e));
          setState("error");
        }
      }
    })();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [lease, page]);

  // Bring the highlight into view.
  const boxes = viewport && match && match.page === page ? match.boxes.map((b) => boxToCss(viewport, b)) : [];
  useEffect(() => {
    if (!boxes.length || !wrapRef.current) return;
    const top = Math.min(...boxes.map((b) => b.top));
    wrapRef.current.scrollTo({ top: Math.max(0, top - 140), behavior: "smooth" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewport, match]);

  return (
    <div className="viewer" role="dialog" aria-label={`Source for ${entry.label}`}>
      <div className="viewer-head">
        <div className="viewer-title">
          <span className="viewer-field">
            {entry.label}: <span className="viewer-value">{entry.value}</span>
          </span>
          <span className="viewer-file">{lease.file}</span>
        </div>
        <button className="close" onClick={onClose} aria-label="Close source">
          ×
        </button>
      </div>
      <div className={`viewer-quote ${check === "verified" ? "ok" : "warn"}`}>
        {check === "verified" ? (
          <strong>✓ Found in the document{pages > 1 ? `, page ${match?.page ?? page}` : ""}, and it contains the value shown</strong>
        ) : check === "mismatch" ? (
          <strong>≠ This quote is in the document, but it doesn't contain the value shown ({entry.value}). Check it by hand.</strong>
        ) : source ? (
          <strong>⚠ Couldn't find this exact text in the document. Check it by hand.</strong>
        ) : (
          <strong>No source text was recorded for this field.</strong>
        )}
        {source && <q>{source.quote}</q>}
        <div className="review-bar">
          {review ? (
            <span className={review.status === "approved" ? "rv-ok" : "rv-flag"}>
              {review.status === "approved" ? "👤 Reviewed by you" : "⚑ Flagged by you"} on {new Date(review.at).toLocaleString()}
            </span>
          ) : (
            <span className="rv-none">Not reviewed yet. Compare the value with the highlighted text.</span>
          )}
          <span className="rv-actions">
            {review?.status !== "approved" && (
              <button className="rv-btn ok" onClick={() => onReview("approved")}>
                ✓ Mark reviewed
              </button>
            )}
            {review?.status !== "flagged" && (
              <button className="rv-btn flag" onClick={() => onReview("flagged")}>
                ⚑ Flag as wrong
              </button>
            )}
            {review && (
              <button className="rv-btn" onClick={() => onReview(null)}>
                Undo
              </button>
            )}
          </span>
        </div>
      </div>
      <div className="viewer-page" ref={wrapRef}>
        {state === "error" && <p className="viewer-error">Couldn't open the PDF: {error}</p>}
        <div className="viewer-sheet" style={{ width: WIDTH }}>
          <canvas ref={canvasRef} />
          {boxes.map((b, i) => (
            <span key={i} className="hl" style={b} />
          ))}
          {state === "loading" && <div className="viewer-loading">Opening PDF…</div>}
        </div>
      </div>
      {pages > 1 && (
        <div className="viewer-pager">
          <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            ← Prev
          </button>
          <span>
            Page {page} of {pages}
          </span>
          <button disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
            Next →
          </button>
        </div>
      )}
    </div>
  );
}
