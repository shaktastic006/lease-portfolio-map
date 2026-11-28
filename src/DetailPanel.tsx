import { useEffect, useState } from "react";
import type { Lease } from "./leases";
import { STATUS, statusOf, money, num, longDate, timeLeftLabel, parseDate, today } from "./status";

export default function DetailPanel({ lease, onClose }: { lease: Lease | null; onClose: () => void }) {
  // Keep showing the last lease while the panel slides out.
  const [shown, setShown] = useState<Lease | null>(lease);
  useEffect(() => {
    if (lease) setShown(lease);
  }, [lease]);

  const open = lease !== null;
  return (
    <aside className={`panel ${open ? "open" : ""}`} aria-hidden={!open}>
      {shown && <PanelBody lease={shown} onClose={onClose} />}
    </aside>
  );
}

function PanelBody({ lease, onClose }: { lease: Lease; onClose: () => void }) {
  const s = STATUS[statusOf(lease)];
  const derivedPsf = lease.annualRent / lease.sqft;
  const monthly = lease.annualRent / 12;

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
            {lease.street}, {lease.suite}
            <br />
            {lease.city}, CT {lease.zip}
          </p>
        </div>
        <button className="close" onClick={onClose} aria-label="Close panel">
          ×
        </button>
      </div>

      {lease.issues.length > 0 && (
        <div className="issues">
          <strong>⚠ Gaps in this document</strong>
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
            ["Commencement", longDate(lease.commencement)],
            ["Expiration", lease.expiration ? longDate(lease.expiration) : "Not agreed"],
            ["Remaining", timeLeftLabel(lease)],
          ]}
        />
      </Section>

      <Section title="Financials">
        <Rows
          rows={[
            ["Annual base rent", money(lease.annualRent, true)],
            ["Monthly base rent", money(monthly, true)],
            [
              "Rent per sq ft",
              lease.rentPerSqft !== null
                ? `${money(lease.rentPerSqft, true)} / sq ft`
                : `${money(derivedPsf, true)} / sq ft (calculated, not stated)`,
            ],
            [
              "Security deposit",
              lease.deposit !== null
                ? `${money(lease.deposit, true)} (${(lease.deposit / monthly).toFixed(1)} months of rent)`
                : "Not specified",
            ],
          ]}
        />
      </Section>

      <Section title="Premises">
        <Rows
          rows={[
            ["Space type", lease.spaceType],
            ["Rentable area", `${num(lease.sqft)} sq ft`],
            ["Suite", lease.suite],
          ]}
        />
      </Section>

      <Section title="Lease structure">
        <p className="structure">{lease.structure ?? "Not agreed"}</p>
        <p className="muted">{lease.structureNote}</p>
      </Section>

      <Section title="Parties">
        <Rows
          rows={[
            ["Landlord", lease.landlord],
            ["Tenant", lease.tenant],
          ]}
        />
      </Section>

      <Section title="Permitted use">
        <p>{lease.permittedUse}</p>
      </Section>

      <Section title="Source document">
        <Rows rows={[["Type", lease.documentType]]} />
        <a className="pdf-link" href={`${import.meta.env.BASE_URL}leases/${lease.file}`} target="_blank" rel="noreferrer">
          Open original PDF ↗
        </a>
      </Section>
    </>
  );
}

function TermBar({ lease }: { lease: Lease }) {
  if (!lease.expiration) return <div className="term-empty">No end date yet — term length still being negotiated.</div>;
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

function Rows({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="rows">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
