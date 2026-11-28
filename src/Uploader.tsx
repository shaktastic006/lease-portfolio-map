import { useEffect, useRef, useState, type RefObject } from "react";
import type { Lease } from "./leases";
import { ExtractionError, extractLease, getApiKey, type Step } from "./extract";

interface Job {
  id: number;
  name: string;
  step: Step | "done" | "error";
  message?: string;
}

const STEP_TEXT: Record<Job["step"], string> = {
  reading: "Reading the PDF",
  extracting: "Claude is extracting the terms",
  checking: "Checking every quote against the PDF",
  done: "Added to the map",
  error: "Failed",
};

interface Props {
  inputRef: RefObject<HTMLInputElement | null>;
  onAdded: (lease: Lease, pdf: ArrayBuffer) => void;
  onNeedKey: () => void;
}

/** Drag-and-drop anywhere (or the Add lease button) -> Claude extraction -> new dot on the map. */
export default function Uploader({ inputRef, onAdded, onNeedKey }: Props) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [dragging, setDragging] = useState(false);
  const depth = useRef(0);
  const nextId = useRef(1);

  const update = (id: number, patch: Partial<Job>) => setJobs((js) => js.map((j) => (j.id === id ? { ...j, ...patch } : j)));

  const handleFiles = async (files: FileList | File[]) => {
    const pdfs = [...files].filter((f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf"));
    if (!pdfs.length) return;
    if (!getApiKey()) {
      onNeedKey();
      return;
    }
    for (const file of pdfs) {
      const id = nextId.current++;
      setJobs((js) => [...js, { id, name: file.name, step: "reading" }]);
      try {
        const buf = await file.arrayBuffer();
        const lease = await extractLease(buf.slice(0), file.name, (step) => update(id, { step }));
        onAdded(lease, buf);
        update(id, { step: "done" });
        setTimeout(() => setJobs((js) => js.filter((j) => j.id !== id)), 4000);
      } catch (e) {
        update(id, { step: "error", message: e instanceof ExtractionError ? e.message : `Something went wrong: ${String(e)}` });
      }
    }
  };

  // Accept files dropped anywhere on the page.
  useEffect(() => {
    const hasFiles = (e: DragEvent) => [...(e.dataTransfer?.types ?? [])].includes("Files");
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth.current++;
      setDragging(true);
    };
    const over = (e: DragEvent) => hasFiles(e) && e.preventDefault();
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth.current = Math.max(0, depth.current - 1);
      if (!depth.current) setDragging(false);
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth.current = 0;
      setDragging(false);
      if (e.dataTransfer?.files) handleFiles(e.dataTransfer.files);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files) handleFiles(e.target.files);
          e.target.value = "";
        }}
      />
      {dragging && (
        <div className="dropzone">
          <div className="dropzone-card">
            <div className="dropzone-icon">⬇</div>
            <strong>Drop lease PDFs to add them</strong>
            <span>Claude reads each one and links every term to its source text.</span>
          </div>
        </div>
      )}
      {jobs.length > 0 && (
        <div className="jobs" aria-live="polite">
          {jobs.map((j) => (
            <div key={j.id} className={`job ${j.step}`}>
              <div className="job-name">{j.name}</div>
              <div className="job-step">
                {j.step !== "done" && j.step !== "error" && <span className="spinner" />}
                {j.step === "done" && "✓ "}
                {j.step === "error" ? j.message : STEP_TEXT[j.step]}
              </div>
              {j.step === "error" && (
                <button className="job-dismiss" onClick={() => setJobs((js) => js.filter((x) => x.id !== j.id))}>
                  Dismiss
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
