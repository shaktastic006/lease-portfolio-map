import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import LeaseMap, { STATE_OPTIONS, stateOf } from "./LeaseMap";
import Guide from "./Guide";
import HoverCard from "./HoverCard";
import DetailPanel from "./DetailPanel";
import PdfViewer from "./PdfViewer";
import Settings from "./Settings";
import Uploader from "./Uploader";
import { leases as sampleLeases, type Lease } from "./leases";
import { STATUS, asOfLabel, type StatusKey } from "./status";
import { NO_DEADLINE, sourceEntries, URGENCY, type Urgency } from "./terms";
import { useReviews } from "./reviews";
import { abstractsCsv, criticalDatesIcs, forwardRentCsv, rentRollCsv } from "./exporters";
import { loadUploads, removeUpload, saveUpload, useSourceChecks } from "./store";
import Sidebar, { matches, NO_FILTERS, type Filters } from "./Sidebar";
import { portfolioStats } from "./portfolio";
import { useTheme } from "./theme";

const CLOSE_DELAY = 350; // ms of grace to move the mouse from a dot onto its card

export default function App() {
  const [uploads, setUploads] = useState<Lease[]>([]);
  const leases = useMemo(() => [...sampleLeases, ...uploads], [uploads]);
  const checks = useSourceChecks(leases);

  const [hover, setHover] = useState<{ lease: Lease; x: number; y: number } | null>(null);
  const [selected, setSelected] = useState<Lease | null>(null);
  const [source, setSource] = useState<{ lease: Lease; key: string } | null>(null);
  const [reviews, setReview] = useReviews();
  const [colorBy, setColorBy] = useState<"status" | "deadline">("status");
  const [exportOpen, setExportOpen] = useState(false);
  const [settings, setSettings] = useState<{ reason?: string } | null>(null);
  const closeTimer = useRef<number | undefined>(undefined);
  const fileInput = useRef<HTMLInputElement>(null);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [highlight, setHighlight] = useState<string[]>([]);
  const [theme, toggleTheme] = useTheme();
  // Map framing: the leases, the whole US, or one selected state (everything else dimmed).
  const [view, setView] = useState<"portfolio" | "us" | "state">("portfolio");
  const [selectedState, setSelectedState] = useState<string | null>(null);
  const selectState = useCallback((id: string) => {
    setSelectedState(id);
    setView("state");
  }, []);
  const clearState = () => {
    setSelectedState(null);
    setView("us");
  };
  const [page, setPage] = useState<"dashboard" | "guide">("dashboard");

  useEffect(() => {
    loadUploads().then(setUploads);
  }, []);

  // Close the export menu on any click outside it.
  useEffect(() => {
    if (!exportOpen) return;
    const close = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest(".menu-wrap")) setExportOpen(false);
    };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [exportOpen]);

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
    setPage("dashboard");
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
      setExportOpen(false);
      setSource((s) => {
        if (!s) setSelected(null);
        return null;
      });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const stats = useMemo(() => portfolioStats(leases, checks), [leases, checks]);
  // Which state each lease sits in, from its map coordinates (for the state dropdown's counts).
  const leasesByState = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of leases) {
      const st = stateOf(l.lat, l.lng);
      if (st) m.set(st, (m.get(st) ?? 0) + 1);
    }
    return m;
  }, [leases]);
  const visibleIds = useMemo(
    () => new Set(leases.filter((l) => matches(l, filters, checks[l.id])).map((l) => l.id)),
    [leases, filters, checks],
  );

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="logo" aria-hidden>
            ◆
          </span>
          <div className="title">
            <h1>Lease Portfolio</h1>
            <p>
              {leases.length} leases · as of {asOfLabel()} ·{" "}
              {stats.checkedTerms && !stats.leasesToReview
                ? `✓ ${stats.verifiedTerms}/${stats.checkedTerms} terms traced to the PDFs`
                : "every term linked to its source"}
            </p>
          </div>
          <nav className="tabs" aria-label="Pages">
            <button className={`tab ${page === "dashboard" ? "on" : ""}`} aria-current={page === "dashboard"} onClick={() => setPage("dashboard")}>
              Dashboard
            </button>
            <button className={`tab ${page === "guide" ? "on" : ""}`} aria-current={page === "guide"} onClick={() => setPage("guide")}>
              How it works
            </button>
          </nav>
        </div>
        <div className="actions">
          <button className="icon-btn" onClick={toggleTheme} aria-label="Toggle dark mode" title={theme === "dark" ? "Light mode" : "Dark mode"}>
            {theme === "dark" ? "☀" : "☾"}
          </button>
          <button className="icon-btn" onClick={() => setSettings({})} aria-label="AI settings" title="AI settings">
            ⚙
          </button>
          <div className="menu-wrap">
            <button className="btn-outline" onClick={() => setExportOpen((o) => !o)} aria-expanded={exportOpen}>
              ⤓<span className="long-label"> Export</span>
            </button>
            {exportOpen && (
              <div className="menu" role="menu" onClick={() => setExportOpen(false)}>
                <button role="menuitem" onClick={() => rentRollCsv(leases, checks, reviews)}>
                  <strong>Rent roll</strong>
                  <span>CSV for Excel · current rent, deadlines, issues</span>
                </button>
                <button role="menuitem" onClick={() => criticalDatesIcs(leases)}>
                  <strong>Critical dates calendar</strong>
                  <span>.ics for Outlook / Google / Apple · with reminders</span>
                </button>
                <button role="menuitem" onClick={() => forwardRentCsv(leases)}>
                  <strong>Forward rent roll</strong>
                  <span>CSV · contracted rent per lease, next 5 years</span>
                </button>
                <button role="menuitem" onClick={() => abstractsCsv(leases, checks, reviews)}>
                  <strong>Lease abstracts with sources</strong>
                  <span>CSV · every term, its quote, page, check and review</span>
                </button>
              </div>
            )}
          </div>
          <button className="btn-solid" onClick={() => fileInput.current?.click()} aria-label="Add lease">
            +<span className="long-label"> Add lease</span>
          </button>
        </div>
      </header>

      {page === "guide" && (
        <Guide
          onOpenDashboard={() => setPage("dashboard")}
          onAddLease={() => {
            setPage("dashboard");
            fileInput.current?.click();
          }}
        />
      )}
      {/* The dashboard stays mounted behind the guide so the map keeps its place. */}
      <div className={`layout ${page === "guide" ? "is-hidden" : ""}`}>
      <Sidebar
        leases={leases}
        checks={checks}
        stats={stats}
        filters={filters}
        setFilters={setFilters}
        selectedId={selected?.id ?? null}
        onHighlight={setHighlight}
        onSelect={open}
        onOpenSource={(lease, key) => {
          open(lease);
          setSource({ lease, key });
        }}
      />
      <main className="stage">
        <LeaseMap
          leases={leases}
          hoveredId={hover?.lease.id ?? null}
          selectedId={selected?.id ?? null}
          highlightIds={highlight}
          visibleIds={visibleIds}
          dark={theme === "dark"}
          view={view}
          selectedState={selectedState}
          onSelectState={selectState}
          colorBy={colorBy}
          onHover={onHover}
          onLeave={scheduleClose}
          onSelect={open}
          onBackgroundClick={closePanel}
        />

        <div className="legend" aria-label="Legend">
          <div className="legend-title">{colorBy === "status" ? "Lease status" : "Next notice deadline"}</div>
          {colorBy === "status"
            ? (Object.keys(STATUS) as StatusKey[]).map((k) => (
                <div key={k} className="legend-row">
                  <span className="dot" style={{ background: STATUS[k].color, color: k === "expiring" ? "#0b0b0b" : "#fff" }}>
                    {STATUS[k].icon}
                  </span>
                  {STATUS[k].label}
                </div>
              ))
            : [
                ...(Object.keys(URGENCY) as Urgency[]).map((k) => (
                  <div key={k} className="legend-row">
                    <span className="dot" style={{ background: URGENCY[k].color, color: URGENCY[k].ink }}>
                      {URGENCY[k].icon}
                    </span>
                    {URGENCY[k].label}
                  </div>
                )),
                <div key="none" className="legend-row">
                  <span className="dot" style={{ background: NO_DEADLINE.color }} />
                  {NO_DEADLINE.label}
                </div>,
              ]}
          <div className="legend-size">
            <span className="size-dots" aria-hidden>
              <i style={{ width: 8, height: 8 }} />
              <i style={{ width: 14, height: 14 }} />
              <i style={{ width: 20, height: 20 }} />
            </span>
            Dot size = annual base rent
          </div>
          <div className="legend-size">
            <span className="ring-dashed" aria-hidden />
            Dashed ring = unsigned document
          </div>
        </div>

        <div className="map-tools-col">
          <div className="map-tools">
            <button className={`seg ${view === "portfolio" ? "on" : ""}`} onClick={() => setView("portfolio")}>
              Portfolio
            </button>
            <button className={`seg ${view === "us" ? "on" : ""}`} onClick={() => setView("us")}>
              United States
            </button>
            <select
              className={`state-select ${selectedState ? "on" : ""}`}
              value={selectedState ?? ""}
              onChange={(e) => (e.target.value ? selectState(e.target.value) : clearState())}
              aria-label="Focus on a state"
              title="Focus on a state (dims the rest of the map)"
            >
              <option value="">All states</option>
              {STATE_OPTIONS.filter((o) => leasesByState.has(o.id)).length > 0 && (
                <optgroup label="States with leases">
                  {STATE_OPTIONS.filter((o) => leasesByState.has(o.id)).map((o) => (
                    <option key={`w-${o.id}`} value={o.id}>
                      {o.name} ({leasesByState.get(o.id)})
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="All states">
                {STATE_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                    {leasesByState.has(o.id) ? ` (${leasesByState.get(o.id)})` : ""}
                  </option>
                ))}
              </optgroup>
            </select>
            {selectedState && (
              <button className="seg chip-x" onClick={clearState} aria-label="Clear selected state" title="Show the whole map again">
                ×
              </button>
            )}
          </div>
          <div className="map-tools" role="group" aria-label="Color dots by">
            <button className={`seg ${colorBy === "status" ? "on" : ""}`} onClick={() => setColorBy("status")}>
              Status
            </button>
            <button className={`seg ${colorBy === "deadline" ? "on" : ""}`} onClick={() => setColorBy("deadline")}>
              Notice deadlines
            </button>
          </div>
        </div>
        <div className="map-hint">Hover a dot for details · click it for the full lease · zoomed out, click a state to focus on it</div>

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

        {source &&
          (() => {
            const entry = sourceEntries(source.lease).find((e) => e.key === source.key);
            return entry ? (
              <PdfViewer
                lease={source.lease}
                entry={entry}
                check={checks[source.lease.id]?.[source.key]}
                review={reviews[source.lease.id]?.[source.key]}
                onReview={(status) => setReview(source.lease.id, source.key, status)}
                onClose={() => setSource(null)}
              />
            ) : null;
          })()}

        <DetailPanel
          lease={selected}
          checks={selected ? checks[selected.id] : undefined}
          activeField={source?.lease.id === selected?.id ? source?.key : undefined}
          onViewSource={(key) => selected && setSource({ lease: selected, key })}
          reviews={selected ? reviews[selected.id] : undefined}
          onRemove={onRemove}
          onClose={closePanel}
          sectors={stats.sectors}
        />

        <Uploader inputRef={fileInput} onAdded={onAdded} onNeedKey={onNeedKey} />
        {settings && <Settings reason={settings.reason} onClose={() => setSettings(null)} />}
      </main>
      </div>
    </div>
  );
}
