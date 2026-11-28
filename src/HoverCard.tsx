import { useLayoutEffect, useRef, useState } from "react";
import type { Lease } from "./leases";
import { STATUS, statusOf, money, num, longDate, timeLeftLabel } from "./status";
import { reviewCount, type Checks } from "./store";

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
        <span className="hc-type">{lease.spaceType}</span>
      </div>
      <div className="hc-tenant">{lease.tenant}</div>
      <div className="hc-addr">
        {lease.street}, {lease.suite} · {lease.city}
      </div>
      <dl className="hc-grid">
        <div>
          <dt>Annual rent</dt>
          <dd>{money(lease.annualRent)}</dd>
        </div>
        <div>
          <dt>Rent / sq ft</dt>
          <dd>{lease.rentPerSqft ? money(lease.rentPerSqft, true) : "—"}</dd>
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
      {checks && (
        <div className={`hc-trust ${toReview ? "warn" : "ok"}`}>
          {toReview ? `⚠ ${toReview} term${toReview > 1 ? "s" : ""} to review` : "✓ Every term verified in the PDF"}
        </div>
      )}
      <div className="hc-foot">
        <span>{timeLeftLabel(lease)}</span>
        <span className="hc-cta">Full lease →</span>
      </div>
    </button>
  );
}
