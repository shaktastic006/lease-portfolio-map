// Portfolio-level numbers for the sidebar: KPIs, the expiration schedule and term progress.
import type { Lease } from "./leases";
import { isUnsigned, monthsBetween, parseDate, statusOf, today, type StatusKey } from "./status";
import type { Checks } from "./store";
import { derivedIssues, nextNotice, rentInYear, rentNow, type NextNotice } from "./terms";

export const SECTORS = ["Office", "Retail", "Industrial / Flex"] as const;
export type Sector = (typeof SECTORS)[number];
/** Sector from the lease's space type. Medical/retail counts as retail; office/lab as office. */
export const sectorOf = (l: Lease): Sector =>
  /industrial|flex|warehouse/i.test(l.spaceType) ? "Industrial / Flex" : /retail|showroom/i.test(l.spaceType) ? "Retail" : "Office";

export interface SectorStat {
  sector: Sector;
  leases: number;
  sqft: number;
  rent: number;
  psf: number | null; // SF-weighted: rent / sq ft
  structures: string; // e.g. "2 NNN, 1 Gross"
  members: { id: string; rent: number; sqft: number; psf: number; structure: string }[];
}

export interface Portfolio {
  totalRent: number; // every lease, any status
  inForceCount: number;
  expiredRent: number;
  draftRent: number;
  unsignedRent: number;
  unsignedCount: number;
  sectors: SectorStat[]; // in-force leases only
  inForceRent: number;
  inForceSqft: number;
  avgPsf: number | null; // SF-weighted: total in-force rent / total in-force sq ft
  walt: number | null; // weighted average lease term remaining, in years, weighted by rent
  expiringRent: number; // in-force rent on leases ending within 12 months
  expiringShare: number; // expiringRent / inForceRent
  verifiedTerms: number;
  checkedTerms: number;
  leasesToReview: number; // leases with at least one unverified term
  leasesWithIssues: number;
  counts: Record<StatusKey, number>;
  /** Notice deadlines: lapsed ones, and upcoming within 12 months, soonest first. */
  lapsedNotices: { lease: Lease; n: NextNotice }[];
  upcomingNotices: { lease: Lease; n: NextNotice }[];
}

export function portfolioStats(leases: Lease[], checks: Record<string, Checks>, now = today()): Portfolio {
  const counts: Record<StatusKey, number> = { active: 0, expiring: 0, expired: 0, draft: 0 };
  let inForceRent = 0, inForceSqft = 0, weightedYears = 0, expiringRent = 0;
  let verifiedTerms = 0, checkedTerms = 0, leasesToReview = 0, expiredRent = 0, draftRent = 0;
  const bySector = new Map<Sector, { leases: number; sqft: number; rent: number; structures: Map<string, number>; members: SectorStat["members"] }>();
  for (const l of leases) {
    const s = statusOf(l, now);
    counts[s]++;
    if (s === "expired") expiredRent += rentNow(l, now).annualRent;
    if (s === "draft") draftRent += rentNow(l, now).annualRent;
    if (s === "active" || s === "expiring") {
      const k = sectorOf(l);
      const v = bySector.get(k) ?? { leases: 0, sqft: 0, rent: 0, structures: new Map(), members: [] as SectorStat["members"] };
      v.leases++;
      v.sqft += l.sqft;
      v.rent += rentNow(l, now).annualRent;
      const st = l.structure ?? "TBD";
      v.structures.set(st, (v.structures.get(st) ?? 0) + 1);
      v.members.push({ id: l.id, rent: rentNow(l, now).annualRent, sqft: l.sqft, psf: l.sqft ? rentNow(l, now).annualRent / l.sqft : 0, structure: st });
      bySector.set(k, v);
    }
    if (s === "active" || s === "expiring") {
      inForceRent += rentNow(l, now).annualRent;
      inForceSqft += l.sqft;
      weightedYears += rentNow(l, now).annualRent * (monthsBetween(now, parseDate(l.expiration!)) / 12);
      if (s === "expiring") expiringRent += rentNow(l, now).annualRent;
    }
    const c = checks[l.id];
    if (c) {
      const all = Object.values(c);
      const ok = all.filter((v) => v === "verified").length;
      verifiedTerms += ok;
      checkedTerms += all.length;
      if (ok < all.length) leasesToReview++;
    }
  }
  const notices = leases
    .map((lease) => ({ lease, n: nextNotice(lease, now) }))
    .filter((x): x is { lease: Lease; n: NextNotice } => !!x.n)
    .sort((a, b) => a.n.days - b.n.days);
  const sectors: SectorStat[] = SECTORS.filter((k) => bySector.has(k)).map((k) => {
    const v = bySector.get(k)!;
    return {
      sector: k,
      leases: v.leases,
      sqft: v.sqft,
      rent: v.rent,
      psf: v.sqft ? v.rent / v.sqft : null,
      structures: [...v.structures].map(([st, n]) => `${n} ${st}`).join(", "),
      members: v.members,
    };
  });
  return {
    totalRent: leases.reduce((t, l) => t + rentNow(l, now).annualRent, 0),
    inForceCount: counts.active + counts.expiring,
    expiredRent,
    draftRent,
    unsignedRent: leases.filter(isUnsigned).reduce((t, l) => t + rentNow(l, now).annualRent, 0),
    unsignedCount: leases.filter(isUnsigned).length,
    sectors,
    inForceRent,
    inForceSqft,
    avgPsf: inForceSqft ? inForceRent / inForceSqft : null,
    walt: inForceRent ? weightedYears / inForceRent : null,
    expiringRent,
    expiringShare: inForceRent ? expiringRent / inForceRent : 0,
    verifiedTerms,
    checkedTerms,
    leasesToReview,
    leasesWithIssues: leases.filter((l) => derivedIssues(l, now).length > 0).length,
    lapsedNotices: notices.filter((x) => x.n.urgency === "lapsed"),
    upcomingNotices: notices.filter((x) => x.n.urgency !== "lapsed" && x.n.days <= 365),
    counts,
  };
}

/** One bar of the expiration schedule: a calendar year, or the "Expired" / "No end date" buckets. */
export interface ExpiryBucket {
  key: string;
  label: string;
  kind: "expired" | "year" | "soon" | "none";
  rent: number;
  sqft: number;
  leases: Lease[];
}

export function bucketOf(lease: Lease, now = today()): string {
  const s = statusOf(lease, now);
  if (s === "draft") return "none";
  if (s === "expired") return "expired";
  return String(parseDate(lease.expiration!).getFullYear());
}

export function expirySchedule(leases: Lease[], now = today()): ExpiryBucket[] {
  const byKey = new Map<string, Lease[]>();
  for (const l of leases) {
    const k = bucketOf(l, now);
    byKey.set(k, [...(byKey.get(k) ?? []), l]);
  }
  const years = [...byKey.keys()].filter((k) => /^\d+$/.test(k)).map(Number);
  const first = now.getFullYear();
  const last = Math.max(first, ...years);
  const out: ExpiryBucket[] = [];
  const push = (key: string, label: string, kind: ExpiryBucket["kind"]) => {
    const ls = byKey.get(key) ?? [];
    // A year whose leases all end within 12 months is shown in the "expiring" color.
    const soon = kind === "year" && ls.length > 0 && ls.every((l) => statusOf(l, now) === "expiring");
    out.push({ key, label, kind: soon ? "soon" : kind, leases: ls, rent: ls.reduce((s, l) => s + rentNow(l, now).annualRent, 0), sqft: ls.reduce((s, l) => s + l.sqft, 0) });
  };
  if (byKey.has("expired")) push("expired", "Expired", "expired");
  for (let y = first; y <= last; y++) {
    // Skip an empty current year: next to "Expired" it would read as "nothing rolled this year".
    if (y === first && !byKey.has(String(y))) continue;
    push(String(y), String(y), "year");
  }
  if (byKey.has("none")) push("none", "No date", "none");
  return out;
}

/** Share of the term elapsed, 0–1, or null when a start or end date is missing. */
export function termProgress(lease: Lease, now = today()): number | null {
  if (!lease.commencement || !lease.expiration) return null;
  const start = parseDate(lease.commencement).getTime();
  const end = parseDate(lease.expiration).getTime();
  return Math.min(1, Math.max(0, (now.getTime() - start) / (end - start)));
}

export const compactMoney = (n: number) =>
  n >= 1e6 ? `$${(n / 1e6).toFixed(n >= 1e7 ? 0 : 2)}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}K` : `$${Math.round(n)}`;

/** Contracted base rent per calendar year for the next `years` years (no renewals assumed). */
export function forwardRent(leases: Lease[], years = 5, now = today()): { year: number; rent: number; leases: number }[] {
  const first = now.getFullYear() + 1;
  return Array.from({ length: years }, (_, i) => {
    const year = first + i;
    const per = leases.map((l) => rentInYear(l, year));
    return { year, rent: per.reduce((a, b) => a + b, 0), leases: per.filter((r) => r > 0).length };
  });
}
