import { useLayoutEffect, useRef, useState } from "react";
import type { Lease } from "./leases";
import { STATUS, statusOf, money, num, longDate, timeLeftLabel, isUnsigned, psfText, psfOf, PSF_DERIVED_NOTE } from "./status";
import { reviewCount, type Checks } from "./store";
import { nextNotice, OPTION_LABEL, rentNow, URGENCY } from "./terms";

interface Props {
  lease: Lease;
  checks?: Checks;
  x: number;
  y: number;
  onEnter: () => void;
  onLeave: () => void;
  onOpen: () => void;
}

const GAP = 14;

export default function HoverCard({ lease, checks, x, y, onEnter, onLeave, onOpen }: Props) {
  const toReview = reviewCount(checks);
  const ref = useRef<HTMLButtonElement>(null);
  const [pos, setPos] = useState({ left: x + GAP, top: y + GAP });
  const s = STATUS[statusOf(lease)];

  // Sit to the lower-right of the cursor, flipping if it would run off screen.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const left = x + GAP + width > window.innerWidth - 8 ? x - GAP - width : x + GAP;
    const top = y + GAP + height > window.innerHeight - 8 ? y - GAP - height : y + GAP;
    setPos({ left: Math.max(8, left), top: Math.max(8, top) });
  }, [x, y, lease.id]);

  return (
    <button
      ref={ref}
      className="hover-card"
      style={pos}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      onClick={onOpen}
    >
      <div className="hc-head">
        <span className="pill" style={{ ["--c" as string]: s.color }}>
          <span className="pill-icon">{s.icon}</span>
          {s.label}
        </span>
        <span className="hc-type">
          {isUnsigned(lease) && <span className="badge alert">Unsigned</span>} {lease.spaceType}
        </span>
      </div>
      <div className="hc-tenant">{lease.tenant}</div>
      <div className="hc-addr">
        {lease.street}, {lease.suite} · {lease.city}
      </div>
      <dl className="hc-grid">
        <div>
          <dt>Annual base rent</dt>
          <dd>{money(rentNow(lease).annualRent)}</dd>
        </div>
        <div>
          <dt>Rent / sq ft</dt>
          <dd title={psfOf(lease).derived ? PSF_DERIVED_NOTE : undefined}>{psfText(lease, "")}</dd>
        </div>
        <div>
          <dt>Size</dt>
          <dd>{num(lease.sqft)} sq ft</dd>
        </div>
        <div>
          <dt>Expires</dt>
          <dd>{lease.expiration ? longDate(lease.expiration) : "Not agreed"}</dd>
        </div>
      </dl>
      {(() => {
        const n = nextNotice(lease);
        if (!n) return null;
        return (
          <div className="hc-notice" style={{ ["--c" as string]: URGENCY[n.urgency].color }}>
            ⚑ {OPTION_LABEL[n.option.kind]} notice {n.urgency === "lapsed" ? "deadline passed" : "due"} {longDate(n.deadline)}
            {n.urgency !== "lapsed" && ` · ${n.days} days`}
          </div>
        );
      })()}
      {checks && (
        <div className={`hc-trust ${toReview ? "warn" : "ok"}`}>
          {toReview ? `⚠ ${toReview} term${toReview > 1 ? "s" : ""} to review` : "✓ All terms traced to the PDF"}
        </div>
      )}
      <div className="hc-foot">
        <span>{timeLeftLabel(lease)}</span>
        <span className="hc-cta">Full lease →</span>
      </div>
    </button>
  );
}
