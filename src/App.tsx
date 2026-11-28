import { useCallback, useEffect, useRef, useState } from "react";
import LeaseMap from "./LeaseMap";
import HoverCard from "./HoverCard";
import DetailPanel from "./DetailPanel";
import { leases, type Lease } from "./leases";
import { STATUS, statusOf, money, num, type StatusKey } from "./status";

const CLOSE_DELAY = 350; // ms of grace to move the mouse from a dot onto its card

export default function App() {
  const [hover, setHover] = useState<{ lease: Lease; x: number; y: number } | null>(null);
  const [selected, setSelected] = useState<Lease | null>(null);
  const closeTimer = useRef<number | undefined>(undefined);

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
    setSelected(lease);
  };
  const closePanel = useCallback(() => setSelected(null), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSelected(null);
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
          <p>Connecticut · {leases.length} properties</p>
        </div>
        <div className="kpis">
          <Kpi label="In-force annual rent" value={money(inForceRent)} />
          <Kpi label="In-force sq ft" value={num(inForceSqft)} />
          <Kpi label="Expiring within 12 mo" value={String(counts.expiring)} />
          <Kpi label="Expired" value={String(counts.expired)} />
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
          <div className="legend-hint">Hover a dot to zoom in · click the card for the full lease</div>
        </div>

        {hover && (
          <HoverCard
            lease={hover.lease}
            x={hover.x}
            y={hover.y}
            onEnter={cancelClose}
            onLeave={scheduleClose}
            onOpen={() => open(hover.lease)}
          />
        )}

        <DetailPanel lease={selected} onClose={closePanel} />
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
