import type { Lease } from "./leases";

export type StatusKey = "active" | "expiring" | "expired" | "draft";

export const STATUS: Record<StatusKey, { label: string; color: string; icon: string }> = {
  active: { label: "Active", color: "#0ca30c", icon: "✓" },
  expiring: { label: "Expiring ≤ 12 mo", color: "#fab219", icon: "!" },
  expired: { label: "Expired", color: "#d03b3b", icon: "✕" },
  draft: { label: "No agreed end date", color: "#8a8984", icon: "…" },
};

export function parseDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function today(): Date {
  const t = new Date();
  return new Date(t.getFullYear(), t.getMonth(), t.getDate());
}

export function monthsBetween(a: Date, b: Date): number {
  return (b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24 * 30.4375);
}

export function statusOf(lease: Lease, now = today()): StatusKey {
  if (!lease.expiration) return "draft";
  const months = monthsBetween(now, parseDate(lease.expiration));
  if (months < 0) return "expired";
  if (months <= 12) return "expiring";
  return "active";
}

export function timeLeftLabel(lease: Lease, now = today()): string {
  if (!lease.expiration) return "Term not agreed";
  const months = monthsBetween(now, parseDate(lease.expiration));
  const abs = Math.abs(months);
  const text =
    abs < 1
      ? `${Math.round(abs * 30.4)} days`
      : abs < 24
        ? `${Math.round(abs)} months`
        : `${(abs / 12).toFixed(1)} years`;
  return months < 0 ? `Expired ${text} ago` : `${text} left`;
}

export const money = (n: number, cents = false) =>
  n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  });

export const num = (n: number) => n.toLocaleString("en-US");

export const longDate = (iso: string) =>
  parseDate(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

/** Rent per sq ft: the stated figure, or annual rent ÷ sq ft (flagged as derived) when the lease doesn't state one. */
export function psfOf(lease: Lease): { value: number | null; derived: boolean } {
  if (lease.rentPerSqft !== null) return { value: lease.rentPerSqft, derived: false };
  return { value: lease.sqft ? lease.annualRent / lease.sqft : null, derived: true };
}
export const PSF_DERIVED_NOTE = "Calculated: annual base rent ÷ sq ft (not stated in the lease)";
export const psfText = (lease: Lease, suffix = "/sf") => {
  const p = psfOf(lease);
  return p.value === null ? "—" : `${money(p.value, true)}${suffix}${p.derived ? "*" : ""}`;
};

/** The document isn't an executed lease (a draft, or an unsigned amendment). */
export const isUnsigned = (lease: Lease) => /draft|unsigned/i.test(lease.documentType);

export const asOfLabel = (now = today()) => now.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
