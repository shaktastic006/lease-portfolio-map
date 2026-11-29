import { useEffect, useState } from "react";
import type { Lease, SourceField } from "./leases";
import { STATUS, statusOf, money, num, longDate, timeLeftLabel, parseDate, today, isUnsigned, psfOf, PSF_DERIVED_NOTE } from "./status";
import {
  consistencyChecks, daysUntil, deadlineBasis, derivedIssues, noticeDeadline, noticeOpens, OPTION_LABEL, rentNow, URGENCY, urgencyOf,
} from "./terms";
import type { Review } from "./reviews";
import { sectorOf, type SectorStat } from "./portfolio";
import type { Check, Checks } from "./store";

interface Props {
  lease: Lease | null;
  checks?: Checks;
  activeField?: string;
  onViewSource: (key: string) => void;
  reviews?: Record<string, Review>;
  onRemove: (lease: Lease) => void;
  onClose: () => void;
  sectors?: SectorStat[];
}

export default function DetailPanel({ lease, ...rest }: Props) {
  // Keep showing the last lease while the panel slides out.
  const [shown, setShown] = useState<Lease | null>(lease);
  useEffect(() => {
    if (lease) setShown(lease);
  }, [lease]);

  const open = lease !== null;
  return (
    <aside className={`panel ${open ? "open" : ""}`} aria-hidden={!open}>
      {shown && <PanelBody lease={shown} {...rest} />}
    </aside>
  );
}

type Row = [SourceField | null, string, string];

function PanelBody({ lease, checks, activeField, onViewSource, onRemove, onClose, sectors, reviews }: Omit<Props, "lease"> & { lease: Lease }) {
  const s = STATUS[statusOf(lease)];
  const now = rentNow(lease);
  const monthly = now.annualRent / 12;
  const derivedPsf = lease.sqft ? lease.annualRent / lease.sqft : null;
  const keys = checks ? Object.keys(checks) : [];
  const verified = checks ? keys.filter((k) => checks[k] === "verified").length : null;
  const reviewed = keys.filter((k) => reviews?.[k]?.status === "approved").length;
  const flagged = keys.filter((k) => reviews?.[k]?.status === "flagged").length;
  const term = (key: string) => ({ check: checks?.[key], review: reviews?.[key], active: activeField === key, onClick: () => onViewSource(key) });

  const row = (field: SourceField | null, label: string, value: string): Row => [field, label, value];
  const Rows = ({ rows }: { rows: Row[] }) => (
    <dl className="rows">
      {rows.map(([field, label, value]) =>
        field ? (
          <SourceRow
            key={label}
            label={label}
            value={value}
            check={checks?.[field]}
            review={reviews?.[field]}
            hasSource={!!lease.sources?.[field]}
            active={activeField === field}
            onClick={() => onViewSource(field)}
          />
        ) : (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ),
      )}
    </dl>
  );

  return (
    <>
      <div className="panel-head">
        <div>
          <span className="pill" style={{ ["--c" as string]: s.color }}>
            <span className="pill-icon">{s.icon}</span>
            {s.label}
          </span>
          {isUnsigned(lease) && (
            <span className="badge alert pill-gap" title={lease.documentType}>
              Not executed
            </span>
          )}
          <h2>{lease.tenant}</h2>
          <p className="panel-addr">
            {lease.street}
            {lease.suite ? `, ${lease.suite}` : ""}
            <br />
            {[lease.city, lease.zip].filter(Boolean).join(", ")}
          </p>
        </div>
        <button className="close" onClick={onClose} aria-label="Close panel">
          ×
        </button>
      </div>

      <div className="trust">
        {verified === null ? (
          <span>Checking sources…</span>
        ) : (
          <>
            <span className={verified === keys.length ? "trust-ok" : "trust-warn"}>
              {verified === keys.length ? "✓" : "⚠"} {verified} of {keys.length} terms traced to a quote that contains the value
            </span>
            <span className={reviewed === keys.length ? "trust-ok" : "trust-hint"}>
              👤 {reviewed} of {keys.length} reviewed by you{flagged ? ` · ⚑ ${flagged} flagged` : ""}
            </span>
            <span className="trust-hint">Click any term to see its source and mark it reviewed.</span>
          </>
        )}
      </div>

      {derivedIssues(lease).length > 0 && (
        <div className="issues">
          <strong>⚠ Needs attention</strong>
          <ul>
            {derivedIssues(lease).map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="facts">
        <Fact label={now.abated ? "Base rent (abated now)" : now.fromSchedule ? "Current base rent" : "Annual base rent"} value={money(now.annualRent)} />
        <Fact label="Size" value={`${num(lease.sqft)} sf`} />
        <Fact
          label={statusOf(lease) === "expired" ? "Term ended" : "Time left"}
          value={timeLeftLabel(lease).replace(" left", "")}
          tone={statusOf(lease)}
        />
      </div>
      {(() => {
        const stated = psfOf(lease);
        const p = now.step ? { value: now.step.psf ?? now.annualRent / lease.sqft, derived: now.step.psf === null } : stated;
        if (!p.value) return null;
        const sector = sectorOf(lease);
        // Compare like with like: other in-force leases in the same sector (never the lease itself).
        const peers = sectors?.find((x) => x.sector === sector)?.members.filter((m) => m.id !== lease.id) ?? [];
        const head = (
          <span title={p.derived ? PSF_DERIVED_NOTE : undefined}>
            {money(p.value, true)} / sq ft{p.derived ? "* (calculated, not stated)" : ""}
          </span>
        );
        if (peers.length === 0)
          return (
            <div className="compare">
              <div className="compare-text">
                {head}
                <span className="muted">No other in-force {sector.toLowerCase()} lease to compare with.</span>
              </div>
            </div>
          );
        const avg = peers.reduce((t, m) => t + m.rent, 0) / peers.reduce((t, m) => t + m.sqft, 0);
        const lo = Math.min(...peers.map((m) => m.psf));
        const hi = Math.max(...peers.map((m) => m.psf));
        const diff = p.value / avg - 1;
        const pct = Math.round(Math.abs(diff) * 100);
        const mixed = peers.some((m) => m.structure !== (lease.structure ?? "TBD"));
        return (
          <div className="compare">
            <div className="compare-text">
              {head}
              <span className="muted">
                {pct < 3 ? "In line with" : `${pct}% ${diff > 0 ? "above" : "below"}`} other in-force {sector.toLowerCase()} leases ·
                peers {lo === hi ? money(lo, true) : `${money(lo, true)}–${money(hi, true)}`}/sf ({peers.length} lease{peers.length > 1 ? "s" : ""})
              </span>
              {mixed && (
                <span className="muted">
                  Peers use different lease structures ({[...new Set(peers.map((m) => m.structure))].join(", ")}), so not like-for-like.
                </span>
              )}
            </div>
            {peers.length >= 3 && (
              <div className="compare-track" aria-hidden>
                <span className="compare-avg" style={{ left: "50%" }} />
                <span className="compare-me" style={{ left: `${Math.min(96, Math.max(4, 50 + diff * 50))}%` }} />
              </div>
            )}
          </div>
        );
      })()}

      <Section title="Options & notice deadlines">
        <OptionsBlock lease={lease} term={term} />
      </Section>

      <Section title="Lease term">
        <TermBar lease={lease} />
        <Rows
          rows={[
            row("commencement", "Commencement", lease.commencement ? longDate(lease.commencement) : "Not stated"),
            row("expiration", "Expiration", lease.expiration ? longDate(lease.expiration) : "Not agreed"),
            row(null, "Remaining", timeLeftLabel(lease)),
          ]}
        />
      </Section>

      <Section title="Financials">
        <Rows
          rows={[
            row("annualRent", now.fromSchedule ? "Stated annual base rent (year 1)" : "Annual base rent", money(lease.annualRent, true)),
            row(null, now.fromSchedule ? "Current monthly base rent" : "Monthly base rent", money(monthly, true)),
            row(
              "rentPerSqft",
              "Rent per sq ft",
              lease.rentPerSqft !== null
                ? `${money(lease.rentPerSqft, true)} / sq ft`
                : derivedPsf
                  ? `${money(derivedPsf, true)} / sq ft (calculated, not stated)`
                  : "Not stated",
            ),
            row(
              "deposit",
              "Security deposit",
              lease.deposit !== null
                ? `${money(lease.deposit, true)} (${(lease.deposit / monthly).toFixed(1)} months of rent)`
                : "Not specified",
            ),
          ]}
        />
      </Section>

      <Section title="Rent schedule">
        <RentSchedule lease={lease} term={term} />
      </Section>

      <Section title="Consistency checks">
        <ul className="checks">
          {consistencyChecks(lease).map((c) => (
            <li key={c.label} className={c.ok ? "ok" : "bad"}>
              <span className={`ck ${c.ok ? "ok" : "warn"}`}>{c.ok ? "✓" : "!"}</span>
              <span>
                {c.label}
                <span className="muted-line">{c.detail}</span>
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Premises">
        <Rows
          rows={[
            row("address", "Address", [lease.street, lease.suite, lease.city].filter(Boolean).join(", ")),
            row("spaceType", "Space type", lease.spaceType),
            row("sqft", "Rentable area", `${num(lease.sqft)} sq ft`),
          ]}
        />
      </Section>

      <Section title="Lease structure">
        <Rows rows={[row("structure", "Structure", lease.structure ?? "Not agreed")]} />
        <p className="muted">{lease.structureNote}</p>
      </Section>

      <Section title="Parties">
        <Rows rows={[row("landlord", "Landlord", lease.landlord), row("tenant", "Tenant", lease.tenant)]} />
      </Section>

      <Section title="Permitted use">
        <button
          className={`use-text ${activeField === "permittedUse" ? "active" : ""}`}
          onClick={() => onViewSource("permittedUse")}
          title="Show where this comes from"
        >
          {lease.permittedUse} <CheckMark check={checks?.permittedUse} review={reviews?.permittedUse} />
        </button>
      </Section>

      <Section title="Source document">
        <dl className="rows">
          <div>
            <dt>Type</dt>
            <dd>{lease.documentType}</dd>
          </div>
          <div>
            <dt>File</dt>
            <dd>{lease.file}</dd>
          </div>
        </dl>
        <div className="panel-links">
          <button className="link-btn" onClick={() => onViewSource("tenant")}>
            Open the PDF →
          </button>
          {lease.uploaded && (
            <button className="link-btn danger" onClick={() => onRemove(lease)}>
              Remove this lease
            </button>
          )}
        </div>
      </Section>
    </>
  );
}

function SourceRow(props: { label: string; value: string; check?: Check; review?: Review; hasSource: boolean; active: boolean; onClick: () => void }) {
  const { label, value, check, review, hasSource, active, onClick } = props;
  return (
    <div className={`src-row ${active ? "active" : ""}`}>
      <dt>{label}</dt>
      <dd>
        <button onClick={onClick} title={hasSource ? "Show where this comes from" : "No source recorded"}>
          <span>{value}</span>
          <CheckMark check={check} review={review} />
        </button>
      </dd>
    </div>
  );
}

export function CheckMark({ check, review }: { check?: Check; review?: Review }) {
  if (review?.status === "flagged")
    return (
      <span className="ck flag" title={`Flagged by you on ${new Date(review.at).toLocaleDateString()}`} aria-label="Flagged">
        ⚑
      </span>
    );
  if (!check) return <span className="ck pending" aria-label="Checking" />;
  if (check === "verified")
    return review?.status === "approved" ? (
      <span className="ck reviewed" title={`Quote found and reviewed by you on ${new Date(review.at).toLocaleDateString()}`} aria-label="Reviewed">
        ✓
      </span>
    ) : (
      <span className="ck ok" title="Quote found in the document and it contains this value" aria-label="Traced">
        ✓
      </span>
    );
  const why =
    check === "mismatch"
      ? "Quote found, but it doesn't contain this value. Check it."
      : check === "review"
        ? "Needs review: quote not found in the document"
        : "No source text";
  return (
    <span className={`ck warn ${check === "mismatch" ? "mismatch" : ""}`} title={why} aria-label="Needs review">
      {check === "mismatch" ? "≠" : "!"}
    </span>
  );
}

type TermProps = (key: string) => { check?: Check; review?: Review; active: boolean; onClick: () => void };

function OptionsBlock({ lease, term }: { lease: Lease; term: TermProps }) {
  if (lease.options === undefined)
    return <p className="term-empty">Options weren't extracted for this lease (added before this feature). Re-upload it to extract them.</p>;
  if (lease.options.length === 0)
    return <p className="term-empty">No renewal, termination or expansion options in this document.</p>;
  return (
    <div className="options">
      {lease.options.map((o, i) => {
        const d = noticeDeadline(o);
        const opens = noticeOpens(o);
        const past = o.referenceDate ? daysUntil(o.referenceDate) < 0 : false;
        const days = d ? daysUntil(d) : null;
        const u = days !== null && !past ? URGENCY[urgencyOf(days)] : null;
        const t = term(`option:${i}`);
        return (
          <button key={i} className={`option-card ${t.active ? "active" : ""}`} onClick={t.onClick} title="Show the clause in the PDF">
            <span className="option-top">
              <span className="option-kind">{OPTION_LABEL[o.kind]}</span>
              <CheckMark check={t.check} review={t.review} />
            </span>
            <span className="option-summary">{o.summary}</span>
            {d ? (
              <span className="option-deadline">
                {u && (
                  <span className="urg" style={{ background: u.color, color: URGENCY[urgencyOf(days!)].ink }}>
                    {u.icon}
                  </span>
                )}
                <span>
                  Notice by <strong>{longDate(d)}</strong>
                  {past ? " · option date has passed" : days! < 0 ? ` · passed ${-days!} days ago` : ` · ${days} days left`}
                  <span className="muted-line">
                    {deadlineBasis(o)}
                    {opens ? ` · window opens ${longDate(opens)}` : ""}
                  </span>
                </span>
              </span>
            ) : (
              <span className="muted-line">Notice period not stated in the document.</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function RentSchedule({ lease, term }: { lease: Lease; term: TermProps }) {
  const steps = lease.rentSteps ?? [];
  const abatements = lease.abatements ?? [];
  const now = today();
  if (!steps.length && !abatements.length)
    return <p className="term-empty">Flat rent: no increases or free rent stated in the document.</p>;
  return (
    <>
      {steps.length > 0 && (
        <table className="steps">
          <thead>
            <tr>
              <th>Period</th>
              <th>$ / sf</th>
              <th>Annual</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {steps.map((st, i) => {
              const t = term(`step:${i}`);
              const current = parseDate(st.start) <= now && now <= parseDate(st.end);
              return (
                <tr key={i} className={`${current ? "current" : ""} ${t.active ? "active" : ""}`} onClick={t.onClick} title="Show this line in the PDF">
                  <td>
                    {parseDate(st.start).toLocaleDateString("en-US", { month: "short", year: "numeric" })} –{" "}
                    {parseDate(st.end).toLocaleDateString("en-US", { month: "short", year: "numeric" })}
                    {current && <span className="now-tag">now</span>}
                  </td>
                  <td>{st.psf !== null ? money(st.psf, true) : "—"}</td>
                  <td>{money(st.annualRent)}</td>
                  <td>
                    <CheckMark check={t.check} review={t.review} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {abatements.map((a, i) => {
        const t = term(`abate:${i}`);
        return (
          <button key={i} className={`abate ${t.active ? "active" : ""}`} onClick={t.onClick}>
            <span>
              🎁 Free rent {longDate(a.start)} – {longDate(a.end)}
              <span className="muted-line">{a.summary}</span>
            </span>
            <CheckMark check={t.check} review={t.review} />
          </button>
        );
      })}
    </>
  );
}

function TermBar({ lease }: { lease: Lease }) {
  if (!lease.expiration || !lease.commencement)
    return <div className="term-empty">No complete term yet — start or end date is missing.</div>;
  const start = parseDate(lease.commencement).getTime();
  const end = parseDate(lease.expiration).getTime();
  const now = today().getTime();
  const pct = Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100));
  const s = STATUS[statusOf(lease)];
  return (
    <div className="term">
      <div className="term-track">
        <div className="term-fill" style={{ width: `${pct}%`, background: s.color }} />
        {pct < 100 && <div className="term-today" style={{ left: `${pct}%` }} title="Today" />}
      </div>
      <div className="term-labels">
        <span>{parseDate(lease.commencement).getFullYear()}</span>
        <span>{pct >= 100 ? "Term complete" : `${Math.round(pct)}% of term elapsed`}</span>
        <span>{parseDate(lease.expiration).getFullYear()}</span>
      </div>
    </div>
  );
}

function Fact({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className={`fact ${tone ?? ""}`}>
      <span className="fact-value">{value}</span>
      <span className="fact-label">{label}</span>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="section">
      <h3>{title}</h3>
      {children}
    </section>
  );
}
