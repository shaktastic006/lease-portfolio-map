// The portfolio "command center": KPI tiles, expiration schedule, filters and the lease list.
import { useMemo, useState } from "react";
import type { Lease } from "./leases";
import { STATUS, statusOf, money, num, longDate, timeLeftLabel, isUnsigned, psfOf, psfText, PSF_DERIVED_NOTE, type StatusKey } from "./status";
import { criticalDates, derivedIssues, nextNotice, OPTION_LABEL, rentNow, toIso, URGENCY, type CriticalDate } from "./terms";
import { today } from "./status";
import { reviewCount, type Checks } from "./store";
import { bucketOf, compactMoney, expirySchedule, forwardRent, termProgress, type ExpiryBucket, type Portfolio } from "./portfolio";

export interface Filters {
  statuses: Set<StatusKey>; // empty = all
  query: string;
  bucket: string | null; // expiration-schedule bar the list is narrowed to
  issuesOnly: boolean;
}
export const NO_FILTERS: Filters = { statuses: new Set(), query: "", bucket: null, issuesOnly: false };

export function matches(l: Lease, f: Filters, checks?: Checks): boolean {
  if (f.statuses.size && !f.statuses.has(statusOf(l))) return false;
  if (f.bucket && bucketOf(l) !== f.bucket) return false;
  if (f.issuesOnly && derivedIssues(l).length === 0 && reviewCount(checks) === 0) return false;
  const q = f.query.trim().toLowerCase();
  if (q && ![l.tenant, l.landlord, l.city, l.street, l.spaceType].some((s) => s.toLowerCase().includes(q))) return false;
  return true;
}

type SortKey = "deadline" | "expiry" | "rent" | "psf" | "tenant";
const SORTS: Record<SortKey, string> = { deadline: "Next notice deadline", expiry: "Expires soonest", rent: "Highest base rent", psf: "Highest $ / sq ft", tenant: "Tenant A–Z" };
const expiryRank = (l: Lease) => (l.expiration ? l.expiration : "9999");
const psf = (l: Lease) => rentNow(l).step?.psf ?? psfOf(l).value ?? 0;
const deadlineRank = (l: Lease) => nextNotice(l)?.days ?? 1e9;

interface Props {
  leases: Lease[];
  checks: Record<string, Checks>;
  stats: Portfolio;
  filters: Filters;
  setFilters: (f: Filters) => void;
  selectedId: string | null;
  onHighlight: (ids: string[]) => void;
  onSelect: (lease: Lease) => void;
  onOpenSource: (lease: Lease, key: string) => void;
}

export default function Sidebar({ leases, checks, stats, filters, setFilters, selectedId, onHighlight, onSelect, onOpenSource }: Props) {
  const [sort, setSort] = useState<SortKey>("expiry");
  const shown = useMemo(() => {
    const list = leases.filter((l) => matches(l, filters, checks[l.id]));
    const by: Record<SortKey, (a: Lease, b: Lease) => number> = {
      expiry: (a, b) => expiryRank(a).localeCompare(expiryRank(b)),
      deadline: (a, b) => deadlineRank(a) - deadlineRank(b),
      rent: (a, b) => rentNow(b).annualRent - rentNow(a).annualRent,
      psf: (a, b) => psf(b) - psf(a),
      tenant: (a, b) => a.tenant.localeCompare(b.tenant),
    };
    return list.sort(by[sort]);
  }, [leases, filters, checks, sort]);

  const toggleStatus = (k: StatusKey) => {
    const s = new Set(filters.statuses);
    if (s.has(k)) s.delete(k);
    else s.add(k);
    setFilters({ ...filters, statuses: s });
  };
  const filtered = filters.statuses.size > 0 || filters.query || filters.bucket || filters.issuesOnly;
  const verifiedPct = stats.checkedTerms ? stats.verifiedTerms / stats.checkedTerms : null;

  return (
    <aside className="sidebar">
      <section className="kpi-grid" aria-label="Portfolio summary">
        <Tile
          wide
          label="In-force base rent"
          value={compactMoney(stats.inForceRent)}
          exact={money(stats.inForceRent)}
          sub={`${stats.inForceCount} leases · ${num(stats.inForceSqft)} sf · ${money(stats.inForceRent / 12)}/mo`}
          info="Annual base rent on leases that are signed and not yet expired, using the rent step in effect today. Mixes NNN, Gross and Modified Gross leases."
        />
        <Tile
          wide
          label="Option notice deadlines"
          value={
            stats.lapsedNotices.length
              ? `${stats.lapsedNotices.length} passed`
              : stats.upcomingNotices.length
                ? `${stats.upcomingNotices[0].n.days} days`
                : "None ≤ 12 mo"
          }
          sub={
            stats.lapsedNotices.length
              ? `${stats.lapsedNotices.map((x) => x.lease.tenant.split(" ").slice(0, 2).join(" ")).join(", ")}: confirm if exercised`
              : stats.upcomingNotices.length
                ? `next: ${longDate(stats.upcomingNotices[0].n.deadline)} · ${stats.upcomingNotices[0].lease.tenant} (${OPTION_LABEL[stats.upcomingNotices[0].n.option.kind].toLowerCase()})`
                : "no renewal or termination notices due in the next 12 months"
          }
          tone={stats.lapsedNotices.length ? "alert" : stats.upcomingNotices.some((x) => x.n.days <= 180) ? "warn" : undefined}
          info="The last day a tenant can give notice to renew or terminate. Missing it usually loses the option. Counted from the notice period in each lease."
        />
        <Tile
          label="Expiring ≤ 12 mo"
          value={compactMoney(stats.expiringRent)}
          exact={money(stats.expiringRent)}
          sub={`${Math.round(stats.expiringShare * 100)}% of in-force rent`}
          tone={stats.expiringShare >= 0.2 ? "warn" : undefined}
          meter={stats.expiringShare}
          info="In-force base rent on leases that end within the next 12 months."
        />
        <Tile
          label="WALT"
          value={stats.walt !== null ? `${stats.walt.toFixed(1)} yrs` : "—"}
          sub={`by base rent · ${stats.inForceCount} leases`}
          info="Weighted average lease term: years left on each in-force lease, weighted by its base rent."
        />
        <Tile
          label="Expired / no end date"
          value={compactMoney(stats.expiredRent + stats.draftRent)}
          exact={money(stats.expiredRent + stats.draftRent)}
          sub={`${compactMoney(stats.expiredRent)} expired · ${compactMoney(stats.draftRent)} no date`}
          tone={stats.expiredRent + stats.draftRent > 0 ? "alert" : undefined}
          info="Base rent on leases past expiration or without an agreed end date. Excluded from in-force totals and WALT. Whether those tenants are still in occupancy is not in the documents."
        />
        <Tile
          label="Unsigned documents"
          value={compactMoney(stats.unsignedRent)}
          exact={money(stats.unsignedRent)}
          sub={`${stats.unsignedCount} lease${stats.unsignedCount === 1 ? "" : "s"} not executed`}
          tone={stats.unsignedCount ? "alert" : undefined}
          info="Base rent on leases whose document is a draft or an unsigned amendment."
        />
        {(verifiedPct === null || stats.leasesToReview > 0) && (
          <Tile
            wide
            label="Source quotes found"
            value={verifiedPct === null ? "…" : `${Math.round(verifiedPct * 100)}%`}
            sub={verifiedPct === null ? "checking PDFs" : `${stats.leasesToReview} lease${stats.leasesToReview > 1 ? "s" : ""} to review`}
            tone={verifiedPct !== null ? "warn" : undefined}
            meter={verifiedPct ?? 0}
            info="Each extracted term's supporting quote was searched for in the lease PDF. This confirms where a value came from, not that it was audited."
          />
        )}
      </section>

      <CriticalDates leases={leases} onOpen={onOpenSource} onHighlight={onHighlight} />

      <details className="side-section" open>
        <summary className="side-head">
          <h3>Base rent / sf by sector</h3>
          <span className="side-note">in-force only</span>
        </summary>
        <table className="sector-table">
          <thead>
            <tr>
              <th>Sector</th>
              <th>Leases</th>
              <th>Sq ft</th>
              <th>$ / sf</th>
            </tr>
          </thead>
          <tbody>
            {stats.sectors.map((x) => (
              <tr key={x.sector} title={`Lease structures: ${x.structures}`}>
                <td>
                  {x.sector}
                  <span className="structs">{x.structures}</span>
                </td>
                <td>{x.leases}</td>
                <td>{num(x.sqft)}</td>
                <td className="strong">{x.psf ? money(x.psf, true) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>

      <section className="side-section">
        <div className="side-head">
          <h3>Lease rollover · base rent by year</h3>
          {filters.bucket && (
            <button className="link-btn small" onClick={() => setFilters({ ...filters, bucket: null })}>
              Clear year
            </button>
          )}
        </div>
        <ExpiryChart
          buckets={expirySchedule(leases)}
          inForceRent={stats.inForceRent}
          active={filters.bucket}
          onHover={(b) => onHighlight(b ? b.leases.map((l) => l.id) : [])}
          onPick={(b) => setFilters({ ...filters, bucket: filters.bucket === b.key ? null : b.key })}
        />
        <p className="chart-note">% = share of in-force base rent ({compactMoney(stats.inForceRent)})</p>
      </section>

      <section className="side-section">
        <div className="side-head">
          <h3>Contracted base rent · next 5 years</h3>
        </div>
        <ForwardRent leases={leases} />
        <p className="chart-note">Rent steps and free rent applied · flat where no schedule · no renewals assumed</p>
      </section>

      <section className="side-section list-section">
        <div className="chips" role="group" aria-label="Filter by status">
          {(Object.keys(STATUS) as StatusKey[]).map((k) => (
            <button
              key={k}
              className={`chip ${filters.statuses.has(k) ? "on" : ""}`}
              aria-pressed={filters.statuses.has(k)}
              onClick={() => toggleStatus(k)}
            >
              <span className="chip-dot" style={{ background: STATUS[k].color }}>
                {STATUS[k].icon}
              </span>
              {STATUS[k].label}
              <span className="chip-count">{stats.counts[k]}</span>
            </button>
          ))}
          <button
            className={`chip ${filters.issuesOnly ? "on" : ""}`}
            aria-pressed={filters.issuesOnly}
            onClick={() => setFilters({ ...filters, issuesOnly: !filters.issuesOnly })}
          >
            ⚠ Needs attention
            <span className="chip-count">{stats.leasesWithIssues}</span>
          </button>
        </div>
        <div className="list-tools">
          <input
            className="search"
            type="search"
            placeholder="Search tenant, city, landlord…"
            value={filters.query}
            onChange={(e) => setFilters({ ...filters, query: e.target.value })}
          />
          <select className="sort" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Sort leases">
            {(Object.keys(SORTS) as SortKey[]).map((k) => (
              <option key={k} value={k}>
                {SORTS[k]}
              </option>
            ))}
          </select>
        </div>
        <div className="list-meta">
          <span>
            {shown.length} of {leases.length} leases
          </span>
          {filtered && (
            <button className="link-btn small" onClick={() => setFilters(NO_FILTERS)}>
              Clear filters
            </button>
          )}
        </div>

        <ul className="lease-list">
          {shown.map((l) => (
            <LeaseRow
              key={l.id}
              lease={l}
              checks={checks[l.id]}
              selected={l.id === selectedId}
              onEnter={() => onHighlight([l.id])}
              onLeave={() => onHighlight([])}
              onClick={() => onSelect(l)}
            />
          ))}
          {shown.length === 0 && <li className="empty">No leases match these filters.</li>}
        </ul>
      </section>
    </aside>
  );
}

function Tile(props: { label: string; value: string; exact?: string; sub: string; info?: string; tone?: "ok" | "warn" | "alert"; meter?: number; wide?: boolean }) {
  const { label, value, exact, sub, info, tone, meter, wide } = props;
  return (
    <div className={`tile ${tone ?? ""} ${wide ? "wide" : ""}`} title={[exact, info].filter(Boolean).join(" — ")}>
      <span className="tile-label">
        {label}
        {info && <span className="info">i</span>}
      </span>
      <span className="tile-value">{value}</span>
      {meter !== undefined && (
        <span className="tile-meter">
          <span style={{ width: `${Math.min(100, meter * 100)}%` }} />
        </span>
      )}
      <span className="tile-sub">{sub}</span>
    </div>
  );
}

function LeaseRow(props: { lease: Lease; checks?: Checks; selected: boolean; onEnter: () => void; onLeave: () => void; onClick: () => void }) {
  const { lease, checks, selected, onEnter, onLeave, onClick } = props;
  const key = statusOf(lease);
  const s = STATUS[key];
  const progress = termProgress(lease);
  const toReview = reviewCount(checks);
  const issues = derivedIssues(lease);
  const p = psfOf(lease);
  const unsigned = isUnsigned(lease);
  const cur = rentNow(lease);
  const notice = nextNotice(lease);
  return (
    <li>
      <button className={`lease-row ${selected ? "selected" : ""}`} onMouseEnter={onEnter} onMouseLeave={onLeave} onFocus={onEnter} onBlur={onLeave} onClick={onClick}>
        <span className="row-dot" style={{ background: s.color, color: key === "expiring" ? "#0b0b0b" : "#fff" }} title={s.label}>
          {s.icon}
        </span>
        <span className="row-main">
          <span className="row-top">
            <span className="row-tenant">{lease.tenant}</span>
            <span className="row-rent" title={cur.fromSchedule ? "Current rent step" : "Stated annual base rent"}>
              {money(cur.annualRent)}
            </span>
          </span>
          <span className="row-sub">
            <span>
              {lease.city} · {lease.spaceType}
            </span>
            <span title={p.derived && !cur.step ? PSF_DERIVED_NOTE : undefined}>{cur.step?.psf ? `${money(cur.step.psf, true)}/sf` : psfText(lease)}</span>
          </span>
          <span className="row-term">
            <span className="mini-track" aria-hidden>
              {progress !== null && <span className="mini-fill" style={{ width: `${progress * 100}%`, background: s.color }} />}
            </span>
            <span className={`row-left ${key}`}>{timeLeftLabel(lease)}</span>
          </span>
          {(issues.length > 0 || toReview > 0 || lease.uploaded || unsigned || notice || lease.demo) && (
            <span className="badges">
              {unsigned && <span className="badge alert">Unsigned</span>}
              {notice && (
                <span
                  className="badge deadline"
                  style={{ ["--c" as string]: URGENCY[notice.urgency].color }}
                  title={`${OPTION_LABEL[notice.option.kind]}: notice by ${longDate(notice.deadline)}`}
                >
                  {notice.urgency === "lapsed" ? "Notice passed" : `Notice in ${notice.days}d`}
                </span>
              )}
              {issues.length > 0 && (
                <span className="badge warn" title={issues.join("\n")}>
                  ⚠ {issues.length} issue{issues.length > 1 ? "s" : ""}
                </span>
              )}
              {toReview > 0 && <span className="badge warn">{toReview} unverified</span>}
              {lease.uploaded && <span className="badge">Uploaded</span>}
              {lease.demo && <span className="badge" title="Fictional demo lease made to test options and rent schedules">Demo</span>}
            </span>
          )}
        </span>
      </button>
    </li>
  );
}

/** Bar chart of annual rent by the year the lease ends. Hover highlights those leases; click filters to them. */
function ExpiryChart({ buckets, inForceRent, active, onHover, onPick }: { buckets: ExpiryBucket[]; inForceRent: number; active: string | null; onHover: (b: ExpiryBucket | null) => void; onPick: (b: ExpiryBucket) => void }) {
  const [tip, setTip] = useState<{ b: ExpiryBucket; x: number } | null>(null);
  const W = 320, H = 146, top = 28, bottom = 22, gap = 6;
  // Rollover share is of in-force rent, so it matches the "Expiring ≤ 12 mo" tile; expired/no-date bars aren't in-force.
  const share = (b: ExpiryBucket) => (b.kind === "year" || b.kind === "soon" ? Math.round((b.rent / Math.max(1, inForceRent)) * 100) : null);
  const max = Math.max(1, ...buckets.map((b) => b.rent));
  const bw = (W - gap * (buckets.length - 1)) / buckets.length;
  const plotH = H - top - bottom;

  return (
    <div className="chart" onMouseLeave={() => { setTip(null); onHover(null); }}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Annual rent by lease expiration year">
        <line x1={0} x2={W} y1={H - bottom + 0.5} y2={H - bottom + 0.5} className="chart-base" />
        {buckets.map((b, i) => {
          const x = i * (bw + gap);
          const h = b.rent ? Math.max(3, (b.rent / max) * plotH) : 0;
          const y = H - bottom - h;
          const r = Math.min(4, h, bw / 2);
          const dim = active && active !== b.key;
          return (
            <g
              key={b.key}
              className={`bar ${b.kind} ${dim ? "dim" : ""} ${active === b.key ? "on" : ""}`}
              onMouseEnter={() => { setTip({ b, x: x + bw / 2 }); onHover(b); }}
              onClick={() => b.leases.length && onPick(b)}
            >
              <rect className="hit" x={x - gap / 2} y={0} width={bw + gap} height={H} />
              {h > 0 && <path d={`M${x},${H - bottom} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${H - bottom} Z`} />}
              {b.rent > 0 && (
                <text x={x + bw / 2} y={y - (share(b) !== null ? 15 : 5)} className="bar-val">
                  {compactMoney(b.rent)}
                  {share(b) !== null && (
                    <tspan x={x + bw / 2} dy={10} className="bar-pct">
                      {share(b)}%
                    </tspan>
                  )}
                </text>
              )}
              <text x={x + bw / 2} y={H - 6} className="bar-lab">
                {b.label}
              </text>
            </g>
          );
        })}
      </svg>
      {tip && tip.b.leases.length > 0 && (
        <div className="chart-tip" style={{ left: `${Math.min(70, Math.max(30, (tip.x / W) * 100))}%` }}>
          <strong>
            {tip.b.kind === "year" || tip.b.kind === "soon" ? `Ending in ${tip.b.label}` : tip.b.kind === "expired" ? "Already expired" : "No end date agreed"}
          </strong>
          <span>
            {money(tip.b.rent)} / yr · {tip.b.leases.length} lease{tip.b.leases.length > 1 ? "s" : ""}
          </span>
          <span>
            {num(tip.b.sqft)} sf · {share(tip.b) !== null ? `${share(tip.b)}% of in-force base rent` : "not in in-force totals"}
          </span>
          <ul>
            {tip.b.leases.map((l) => (
              <li key={l.id}>
                {l.tenant}
                {l.expiration ? ` · ends ${longDate(l.expiration)}` : ""}
              </li>
            ))}
          </ul>
          <em>Click to filter the list</em>
        </div>
      )}
    </div>
  );
}

const KIND_ICON: Record<CriticalDate["kind"], string> = {
  notice: "⚑",
  "window-opens": "◷",
  expiration: "⏹",
  "rent-step": "↑",
  "abatement-ends": "🎁",
};

/** Lapsed notice deadlines plus every dated event in the next 12 months, soonest first. */
function CriticalDates({ leases, onOpen, onHighlight }: { leases: Lease[]; onOpen: (l: Lease, key: string) => void; onHighlight: (ids: string[]) => void }) {
  const [all, setAll] = useState(false);
  const now = today();
  const from = toIso(now);
  const to = toIso(new Date(now.getFullYear() + 1, now.getMonth(), now.getDate()));
  const lapsed = leases.flatMap((l) => {
    const n = nextNotice(l);
    return n?.urgency === "lapsed"
      ? [{ lease: l, date: n.deadline, kind: "notice" as const, title: `${OPTION_LABEL[n.option.kind]}: notice deadline passed`, detail: "Confirm whether the option was exercised.", sourceKey: `option:${n.index}` }]
      : [];
  });
  const upcoming = leases.flatMap((l) => criticalDates(l)).filter((d) => d.date >= from && d.date <= to).sort((a, b) => a.date.localeCompare(b.date));
  const items: CriticalDate[] = [...lapsed, ...upcoming];
  const shown = all ? items : items.slice(0, 5);
  return (
    <section className="side-section">
      <div className="side-head">
        <h3>Critical dates · next 12 months</h3>
        <span className="side-note">{items.length}</span>
      </div>
      {items.length === 0 ? (
        <p className="term-empty">Nothing due in the next 12 months.</p>
      ) : (
        <ul className="cd-list">
          {shown.map((d, i) => {
            const days = Math.round((new Date(`${d.date}T00:00:00`).getTime() - now.getTime()) / 86_400_000);
            const tone = days < 0 ? "lapsed" : d.kind === "notice" && days <= 90 ? "critical" : d.kind === "notice" && days <= 180 ? "soon" : d.kind === "notice" || d.kind === "expiration" ? "upcoming" : "info";
            return (
              <li key={i}>
                <button
                  className={`cd-row ${tone}`}
                  onClick={() => onOpen(d.lease, d.sourceKey)}
                  onMouseEnter={() => onHighlight([d.lease.id])}
                  onMouseLeave={() => onHighlight([])}
                  title="Open the lease and show the clause in the PDF"
                >
                  <span className="cd-date">
                    <strong>{new Date(`${d.date}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</strong>
                    <span>{days < 0 ? `${-days}d ago` : `in ${days}d`}</span>
                  </span>
                  <span className="cd-main">
                    <span className="cd-title">
                      {KIND_ICON[d.kind]} {d.title}
                    </span>
                    <span className="cd-tenant">{d.lease.tenant}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {items.length > 5 && (
        <button className="link-btn small" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${items.length}`}
        </button>
      )}
    </section>
  );
}

/** Contracted base rent per calendar year: shows how rent falls off as leases end without renewals. */
function ForwardRent({ leases }: { leases: Lease[] }) {
  const rows = forwardRent(leases);
  const max = Math.max(1, ...rows.map((r) => r.rent));
  return (
    <div className="fwd">
      {rows.map((r) => (
        <div key={r.year} className="fwd-row" title={`${r.year}: ${money(r.rent)} from ${r.leases} lease${r.leases === 1 ? "" : "s"}`}>
          <span className="fwd-year">{r.year}</span>
          <span className="fwd-track">
            <span className="fwd-bar" style={{ width: `${(r.rent / max) * 100}%` }} />
          </span>
          <span className="fwd-val">{compactMoney(r.rent)}</span>
          <span className="fwd-n">{r.leases} leases</span>
        </div>
      ))}
    </div>
  );
}
