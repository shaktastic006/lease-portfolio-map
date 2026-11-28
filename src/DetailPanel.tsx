import { useEffect, useState } from "react";
import { FIELD_LABELS, SOURCE_FIELDS, type Lease, type SourceField } from "./leases";
import { STATUS, statusOf, money, num, longDate, timeLeftLabel, parseDate, today } from "./status";
import type { Check, Checks } from "./store";

interface Props {
  lease: Lease | null;
  checks?: Checks;
  activeField?: SourceField;
  onViewSource: (field: SourceField) => void;
  onRemove: (lease: Lease) => void;
  onClose: () => void;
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

function PanelBody({ lease, checks, activeField, onViewSource, onRemove, onClose }: Omit<Props, "lease"> & { lease: Lease }) {
  const s = STATUS[statusOf(lease)];
  const monthly = lease.annualRent / 12;
  const derivedPsf = lease.sqft ? lease.annualRent / lease.sqft : null;
  const verified = checks ? SOURCE_FIELDS.filter((f) => checks[f] === "verified").length : null;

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
            <span className={verified === SOURCE_FIELDS.length ? "trust-ok" : "trust-warn"}>
              {verified === SOURCE_FIELDS.length ? "✓" : "⚠"} {verified} of {SOURCE_FIELDS.length} terms verified in the
              document
            </span>
            <span className="trust-hint">Click any term to see where it comes from.</span>
          </>
        )}
      </div>

      {lease.issues.length > 0 && (
        <div className="issues">
          <strong>⚠ Needs attention</strong>
          <ul>
            {lease.issues.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </div>
      )}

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
            row("annualRent", "Annual base rent", money(lease.annualRent, true)),
            row(null, "Monthly base rent", money(monthly, true)),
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
          {lease.permittedUse} <CheckMark check={checks?.permittedUse} />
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

function SourceRow(props: { label: string; value: string; check?: Check; hasSource: boolean; active: boolean; onClick: () => void }) {
  const { label, value, check, hasSource, active, onClick } = props;
  return (
    <div className={`src-row ${active ? "active" : ""}`}>
      <dt>{label}</dt>
      <dd>
        <button onClick={onClick} title={hasSource ? "Show where this comes from" : "No source recorded"}>
          <span>{value}</span>
          <CheckMark check={check} />
        </button>
      </dd>
    </div>
  );
}

function CheckMark({ check }: { check?: Check }) {
  if (!check) return <span className="ck pending" aria-label="Checking" />;
  if (check === "verified")
    return (
      <span className="ck ok" title="Verified: this text is in the document" aria-label="Verified">
        ✓
      </span>
    );
  return (
    <span className="ck warn" title={check === "review" ? "Needs review: quote not found in the document" : "No source text"} aria-label="Needs review">
      !
    </span>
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

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="section">
      <h3>{title}</h3>
      {children}
    </section>
  );
}
