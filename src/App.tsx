import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import LeaseMap from "./LeaseMap";
import HoverCard from "./HoverCard";
import DetailPanel from "./DetailPanel";
import PdfViewer from "./PdfViewer";
import Settings from "./Settings";
import Uploader from "./Uploader";
import { leases as sampleLeases, type Lease, type SourceField } from "./leases";
import { STATUS, statusOf, money, num, type StatusKey } from "./status";
import { loadUploads, removeUpload, saveUpload, useSourceChecks } from "./store";

const CLOSE_DELAY = 350; // ms of grace to move the mouse from a dot onto its card

export default function App() {
  const [uploads, setUploads] = useState<Lease[]>([]);
  const leases = useMemo(() => [...sampleLeases, ...uploads], [uploads]);
  const checks = useSourceChecks(leases);

  const [hover, setHover] = useState<{ lease: Lease; x: number; y: number } | null>(null);
  const [selected, setSelected] = useState<Lease | null>(null);
  const [source, setSource] = useState<{ lease: Lease; field: SourceField } | null>(null);
  const [settings, setSettings] = useState<{ reason?: string } | null>(null);
  const closeTimer = useRef<number | undefined>(undefined);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadUploads().then(setUploads);
  }, []);

  const cancelClose = () => {
    window.clearTimeout(closeTimer.current);
    closeTimer.current = undefined;
  };
  // Starts the grace timer once; repeated calls while it's pending don't push it back.
  const scheduleClose = useCallback(() => {
    if (closeTimer.current !== undefined) return;
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = undefined;
      setHover(null);
    }, CLOSE_DELAY);
  }, []);

  const onHover = useCallback((lease: Lease, x: number, y: number) => {
    window.clearTimeout(closeTimer.current);
    closeTimer.current = undefined;
    setHover((h) => (h?.lease.id === lease.id ? h : { lease, x, y }));
  }, []);

  const open = (lease: Lease) => {
    cancelClose();
    setHover(null);
    setSource(null);
    setSelected(lease);
  };
  const closePanel = useCallback(() => {
    setSource(null);
    setSelected(null);
  }, []);

  const onAdded = useCallback((lease: Lease, pdf: ArrayBuffer) => {
    setUploads((prev) => {
      const next = [...prev, lease];
      saveUpload(lease, pdf, next);
      return next;
    });
    setSource(null);
    setSelected(lease);
  }, []);

  const onRemove = (lease: Lease) => {
    setUploads((prev) => {
      const next = prev.filter((l) => l.id !== lease.id);
      removeUpload(lease.id, next);
      return next;
    });
    closePanel();
  };

  const onNeedKey = useCallback(() => setSettings({ reason: "Add your Anthropic API key to read new leases." }), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setSource((s) => {
        if (!s) setSelected(null);
        return null;
      });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const counts = leases.reduce(
    (acc, l) => ({ ...acc, [statusOf(l)]: acc[statusOf(l)] + 1 }),
    { active: 0, expiring: 0, expired: 0, draft: 0 } as Record<StatusKey, number>,
  );
  const inForce = leases.filter((l) => ["active", "expiring"].includes(statusOf(l)));
  const inForceRent = inForce.reduce((s, l) => s + l.annualRent, 0);
  const inForceSqft = inForce.reduce((s, l) => s + l.sqft, 0);

  return (
    <div className="app">
      <header className="topbar">
        <div className="title">
          <h1>Lease Portfolio</h1>
          <p>
            {leases.length} properties · every term linked to its source
          </p>
        </div>
        <div className="kpis">
          <Kpi label="In-force annual rent" value={money(inForceRent)} />
          <Kpi label="In-force sq ft" value={num(inForceSqft)} />
          <Kpi label="Expiring within 12 mo" value={String(counts.expiring)} />
          <Kpi label="Expired" value={String(counts.expired)} />
        </div>
        <div className="actions">
          <button className="btn-solid" onClick={() => fileInput.current?.click()}>
            + Add lease
          </button>
          <button className="icon-btn" onClick={() => setSettings({})} aria-label="AI settings" title="AI settings">
            ⚙
          </button>
        </div>
      </header>

      <main className="stage">
        <LeaseMap
          leases={leases}
          hoveredId={hover?.lease.id ?? null}
          selectedId={selected?.id ?? null}
          onHover={onHover}
          onLeave={scheduleClose}
          onSelect={open}
          onBackgroundClick={closePanel}
        />

        <div className="legend" aria-label="Legend">
          {(Object.keys(STATUS) as StatusKey[]).map((k) => (
            <div key={k} className="legend-row">
              <span className="dot" style={{ background: STATUS[k].color }}>
                {STATUS[k].icon}
              </span>
              {STATUS[k].label}
              <span className="legend-count">{counts[k]}</span>
            </div>
          ))}
          <div className="legend-hint">Hover a dot to zoom in · drop a lease PDF anywhere to add it</div>
        </div>

        {hover && (
          <HoverCard
            lease={hover.lease}
            checks={checks[hover.lease.id]}
            x={hover.x}
            y={hover.y}
            onEnter={cancelClose}
            onLeave={scheduleClose}
            onOpen={() => open(hover.lease)}
          />
        )}

        {source && (
          <PdfViewer
            lease={source.lease}
            field={source.field}
            check={checks[source.lease.id]?.[source.field]}
            onClose={() => setSource(null)}
          />
        )}

        <DetailPanel
          lease={selected}
          checks={selected ? checks[selected.id] : undefined}
          activeField={source?.lease.id === selected?.id ? source?.field : undefined}
          onViewSource={(field) => selected && setSource({ lease: selected, field })}
          onRemove={onRemove}
          onClose={closePanel}
        />

        <Uploader inputRef={fileInput} onAdded={onAdded} onNeedKey={onNeedKey} />
        {settings && <Settings reason={settings.reason} onClose={() => setSettings(null)} />}
      </main>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="kpi">
      <span className="kpi-value">{value}</span>
      <span className="kpi-label">{label}</span>
    </div>
  );
}
