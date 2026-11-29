// Lease logic beyond the 12 basic fields: notice deadlines, rent schedules, consistency checks,
// and the list of every quoted term (with a check that the quote actually contains the value).
import { FIELD_LABELS, SOURCE_FIELDS, type Lease, type LeaseOption, type RentStep, type Source } from "./leases";
import { isUnsigned, longDate, money, parseDate, statusOf, today } from "./status";

// ---------- dates ----------

export const toIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Add (or subtract) whole months. Month-ends stay month-ends: Dec 31 − 9 months = Mar 31. */
export function addMonths(iso: string, n: number): string {
  const d = parseDate(iso);
  const lastDay = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
  const wasMonthEnd = d.getDate() === lastDay(d.getFullYear(), d.getMonth());
  const t = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const day = wasMonthEnd ? lastDay(t.getFullYear(), t.getMonth()) : Math.min(d.getDate(), lastDay(t.getFullYear(), t.getMonth()));
  return toIso(new Date(t.getFullYear(), t.getMonth(), day));
}

export const daysUntil = (iso: string, now = today()) => Math.round((parseDate(iso).getTime() - now.getTime()) / 86_400_000);

// ---------- options and notice deadlines ----------

export const OPTION_LABEL: Record<LeaseOption["kind"], string> = {
  renewal: "Renewal option",
  termination: "Termination right",
  expansion: "Expansion option",
  other: "Option",
};

/** The last day the tenant can give notice: stated in the document, or counted back from the reference date. */
export function noticeDeadline(o: LeaseOption): string | null {
  if (o.noticeDeadline) return o.noticeDeadline;
  if (o.referenceDate && o.noticeMonths !== null) return addMonths(o.referenceDate, -o.noticeMonths);
  return null;
}
/** When the notice window opens (only when the document sets an earliest date). */
export function noticeOpens(o: LeaseOption): string | null {
  return o.referenceDate && o.noticeEarliestMonths !== null ? addMonths(o.referenceDate, -o.noticeEarliestMonths) : null;
}
/** Plain-language explanation of how the deadline was worked out. */
export function deadlineBasis(o: LeaseOption): string {
  if (o.noticeDeadline) return "Date stated in the lease";
  if (o.referenceDate && o.noticeMonths !== null)
    return `${o.noticeMonths} months before ${longDate(o.referenceDate)}${o.kind === "renewal" ? " (expiration)" : ""}`;
  return "Notice period not stated";
}

/** lapsed = deadline passed while the option still mattered; then bands by days left. */
export type Urgency = "lapsed" | "critical" | "soon" | "upcoming" | "later";
export const URGENCY: Record<Urgency, { label: string; color: string; icon: string; ink: string }> = {
  lapsed: { label: "Deadline passed", color: "#d03b3b", icon: "✕", ink: "#fff" },
  critical: { label: "≤ 90 days", color: "#d03b3b", icon: "!", ink: "#fff" },
  soon: { label: "91–180 days", color: "#ec835a", icon: "!", ink: "#fff" },
  upcoming: { label: "181–365 days", color: "#fab219", icon: "•", ink: "#0b0b0b" },
  later: { label: "> 1 year", color: "#0ca30c", icon: "✓", ink: "#fff" },
};
export const NO_DEADLINE = { label: "No notice deadline", color: "#8a8984" };

export function urgencyOf(days: number): Urgency {
  if (days < 0) return "lapsed";
  if (days <= 90) return "critical";
  if (days <= 180) return "soon";
  if (days <= 365) return "upcoming";
  return "later";
}

export interface NextNotice {
  option: LeaseOption;
  index: number;
  deadline: string;
  days: number;
  urgency: Urgency;
}

/**
 * The notice deadline that needs attention: a lapsed one first (the option still mattered but the
 * date has passed), otherwise the soonest upcoming. Options whose effective date has passed are ignored.
 */
export function nextNotice(lease: Lease, now = today()): NextNotice | null {
  const all = (lease.options ?? [])
    .map((option, index) => ({ option, index, deadline: noticeDeadline(option) }))
    .filter((x): x is { option: LeaseOption; index: number; deadline: string } => !!x.deadline)
    .filter((x) => !x.option.referenceDate || parseDate(x.option.referenceDate) >= now)
    .map((x) => ({ ...x, days: daysUntil(x.deadline, now) }))
    .map((x) => ({ ...x, urgency: urgencyOf(x.days) }));
  const lapsed = all.filter((x) => x.days < 0).sort((a, b) => a.days - b.days);
  if (lapsed.length) return lapsed[lapsed.length - 1];
  return all.sort((a, b) => a.days - b.days)[0] ?? null;
}

export interface CriticalDate {
  lease: Lease;
  date: string;
  kind: "notice" | "window-opens" | "expiration" | "rent-step" | "abatement-ends";
  title: string;
  detail: string;
  sourceKey: string;
}

/** Every dated event in a lease: notice deadlines, notice windows opening, rent steps, free rent ending, expiration. */
export function criticalDates(lease: Lease): CriticalDate[] {
  const out: CriticalDate[] = [];
  (lease.options ?? []).forEach((o, i) => {
    const d = noticeDeadline(o);
    if (d)
      out.push({
        lease,
        date: d,
        kind: "notice",
        title: `${OPTION_LABEL[o.kind]}: notice deadline`,
        detail: `${o.summary}. ${deadlineBasis(o)}.`,
        sourceKey: `option:${i}`,
      });
    const open = noticeOpens(o);
    if (open)
      out.push({ lease, date: open, kind: "window-opens", title: `${OPTION_LABEL[o.kind]}: notice window opens`, detail: o.summary, sourceKey: `option:${i}` });
  });
  (lease.rentSteps ?? []).forEach((s, i) => {
    if (i === 0) return;
    out.push({ lease, date: s.start, kind: "rent-step", title: `Rent steps to ${money(s.annualRent)} / yr`, detail: s.psf ? `${money(s.psf, true)} / sq ft` : "", sourceKey: `step:${i}` });
  });
  (lease.abatements ?? []).forEach((a, i) =>
    out.push({ lease, date: a.end, kind: "abatement-ends", title: "Free rent ends", detail: a.summary, sourceKey: `abate:${i}` }),
  );
  if (lease.expiration) out.push({ lease, date: lease.expiration, kind: "expiration", title: "Lease expires", detail: "", sourceKey: "expiration" });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

// ---------- rent schedule ----------

const stepOn = (lease: Lease, d: Date): RentStep | undefined =>
  (lease.rentSteps ?? []).find((s) => parseDate(s.start) <= d && d <= parseDate(s.end));
const abatedOn = (lease: Lease, d: Date) => (lease.abatements ?? []).some((a) => parseDate(a.start) <= d && d <= parseDate(a.end));

/** Contractual base rent today: the rent step in effect, or the stated annual rent when there is no schedule. */
export function rentNow(lease: Lease, now = today()): { annualRent: number; step?: RentStep; abated: boolean; fromSchedule: boolean } {
  const s = stepOn(lease, now) ?? (lease.rentSteps?.length && statusOf(lease, now) === "expired" ? lease.rentSteps[lease.rentSteps.length - 1] : undefined);
  return { annualRent: s?.annualRent ?? lease.annualRent, step: s, abated: abatedOn(lease, now), fromSchedule: !!s };
}

/**
 * Contracted base rent in a calendar year, month by month: the rent step in effect (or flat stated rent),
 * zero in free-rent months, only inside the lease term. No renewals assumed. Leases with no end date are excluded.
 */
export function rentInYear(lease: Lease, year: number): number {
  if (!lease.commencement || !lease.expiration) return 0;
  const start = parseDate(lease.commencement);
  const end = parseDate(lease.expiration);
  let total = 0;
  for (let m = 0; m < 12; m++) {
    const mid = new Date(year, m, 15);
    if (mid < start || mid > end || abatedOn(lease, mid)) continue;
    total += (stepOn(lease, mid)?.annualRent ?? lease.annualRent) / 12;
  }
  return total;
}

// ---------- consistency checks ----------

export interface Consistency {
  ok: boolean;
  label: string;
  detail: string;
}

const close = (a: number, b: number, tol = 0.01) => Math.abs(a - b) <= Math.max(1, Math.abs(b) * tol);
const dayAfter = (iso: string) => toIso(new Date(parseDate(iso).getTime() + 86_400_000 + 3_600_000));

/** Arithmetic and date checks a lease administrator would do by hand. */
export function consistencyChecks(lease: Lease): Consistency[] {
  const out: Consistency[] = [];
  if (lease.rentPerSqft !== null && lease.sqft) {
    const calc = lease.rentPerSqft * lease.sqft;
    out.push({
      ok: close(calc, lease.annualRent),
      label: "Rent per sq ft × area = annual rent",
      detail: `${money(lease.rentPerSqft, true)} × ${lease.sqft.toLocaleString("en-US")} sf = ${money(calc)} vs stated ${money(lease.annualRent)}`,
    });
  }
  if (lease.commencement && lease.expiration)
    out.push({
      ok: lease.commencement < lease.expiration,
      label: "Commencement is before expiration",
      detail: `${longDate(lease.commencement)} → ${longDate(lease.expiration)}`,
    });
  const steps = lease.rentSteps ?? [];
  if (steps.length) {
    out.push({
      ok: close(steps[0].annualRent, lease.annualRent),
      label: "First rent step matches stated annual rent",
      detail: `${money(steps[0].annualRent)} vs ${money(lease.annualRent)}`,
    });
    const gaps = steps.slice(1).filter((s, i) => s.start !== dayAfter(steps[i].end));
    out.push({
      ok: gaps.length === 0,
      label: "Rent steps run back to back",
      detail: gaps.length ? `Gap or overlap before ${gaps.map((g) => longDate(g.start)).join(", ")}` : `${steps.length} steps, no gaps`,
    });
    if (lease.commencement && lease.expiration)
      out.push({
        ok: steps[0].start === lease.commencement && steps[steps.length - 1].end === lease.expiration,
        label: "Rent schedule covers the whole term",
        detail: `${longDate(steps[0].start)} → ${longDate(steps[steps.length - 1].end)}`,
      });
    const bad = steps.filter((s) => s.psf !== null && lease.sqft && !close(s.psf * lease.sqft, s.annualRent));
    out.push({
      ok: bad.length === 0,
      label: "Each step's $/sf × area = its annual rent",
      detail: bad.length ? `Off for steps starting ${bad.map((b) => longDate(b.start)).join(", ")}` : "All steps add up",
    });
  }
  (lease.options ?? []).forEach((o) => {
    const d = noticeDeadline(o);
    if (d && o.referenceDate)
      out.push({
        ok: d < o.referenceDate,
        label: `${OPTION_LABEL[o.kind]} notice falls before its effective date`,
        detail: `${longDate(d)} before ${longDate(o.referenceDate)}`,
      });
    if (o.kind === "renewal" && o.referenceDate && lease.expiration)
      out.push({
        ok: o.referenceDate === lease.expiration,
        label: "Renewal notice is counted from the expiration date",
        detail: `${longDate(o.referenceDate)} vs expiration ${longDate(lease.expiration)}`,
      });
  });
  return out;
}

// ---------- issues ----------

/** Issues typed in from the document, plus ones that follow from dates, options, document type and arithmetic. */
export function derivedIssues(lease: Lease, now = today()): string[] {
  const out = [...lease.issues];
  const s = statusOf(lease, now);
  if (s === "expired") out.unshift(`Expired ${longDate(lease.expiration!)}. Confirm holdover, renewal or move-out.`);
  if (s === "expiring") out.unshift(`Expires ${longDate(lease.expiration!)}, within 12 months.`);
  const n = nextNotice(lease, now);
  if (n?.urgency === "lapsed")
    out.unshift(`${OPTION_LABEL[n.option.kind]} notice deadline passed on ${longDate(n.deadline)}. Confirm whether the option was exercised.`);
  else if (n && n.days <= 180) out.unshift(`${OPTION_LABEL[n.option.kind]} notice due ${longDate(n.deadline)} (${n.days} days).`);
  if (isUnsigned(lease) && !out.some((i) => /draft|unsigned/i.test(i))) out.unshift("Document is not executed.");
  for (const c of consistencyChecks(lease)) if (!c.ok) out.push(`Check failed: ${c.label} (${c.detail}).`);
  return out;
}

// ---------- every quoted term, and whether the quote contains the value ----------

export interface SourceEntry {
  key: string;
  label: string;
  value: string;
  source?: Source;
  /** Does the quote contain the extracted value? null = nothing to compare. */
  valueInQuote: (quote: string) => boolean | null;
}

const squash = (s: string) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();
const words = (s: string) => squash(s).replace(/[^a-z0-9 ]/g, " ").split(" ").filter((w) => w.length >= 3);

function hasNumber(quote: string, n: number): boolean {
  const variants = new Set([
    n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    n.toLocaleString("en-US", { maximumFractionDigits: 2 }),
    n.toFixed(2),
    String(n),
  ]);
  const q = quote.replace(/\s+/g, "");
  return [...variants].some((v) => new RegExp(`(^|[^\\d.,])${v.replace(/[.,]/g, (c) => `\\${c}`)}(?!\\d|,\\d)`).test(q));
}

function hasDate(quote: string, iso: string): boolean {
  const d = parseDate(iso);
  const m = d.getMonth() + 1, day = d.getDate(), y = d.getFullYear();
  const long = d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const short = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const variants = [long, short, `${m}/${day}/${y}`, `${String(m).padStart(2, "0")}/${String(day).padStart(2, "0")}/${y}`, iso];
  const q = squash(quote);
  return variants.some((v) => q.includes(squash(v)));
}

function hasText(quote: string, value: string): boolean {
  if (squash(quote).includes(squash(value))) return true;
  const w = words(value);
  if (!w.length) return true;
  const q = new Set(words(quote));
  return w.filter((x) => q.has(x)).length / w.length >= 0.8;
}

/** Every term that can carry a source quote: the 12 fields, each option, rent step and free-rent period. */
export function sourceEntries(lease: Lease): SourceEntry[] {
  const f = (key: (typeof SOURCE_FIELDS)[number], value: string, check: SourceEntry["valueInQuote"]): SourceEntry => ({
    key,
    label: FIELD_LABELS[key],
    value,
    source: lease.sources?.[key],
    valueInQuote: check,
  });
  const num = (n: number | null) => (q: string) => (n === null || n === 0 ? null : hasNumber(q, n));
  const date = (d: string | null) => (q: string) => (d ? hasDate(q, d) : null);
  const text = (t: string | null) => (q: string) => (t ? hasText(q, t) : null);
  const out: SourceEntry[] = [
    f("tenant", lease.tenant, text(lease.tenant)),
    f("landlord", lease.landlord, text(lease.landlord)),
    f("address", [lease.street, lease.suite, lease.city].filter(Boolean).join(", "), text(lease.street)),
    f("spaceType", lease.spaceType, text(lease.spaceType)),
    f("sqft", `${lease.sqft.toLocaleString("en-US")} sq ft`, num(lease.sqft)),
    f("annualRent", money(lease.annualRent, true), num(lease.annualRent)),
    f("rentPerSqft", lease.rentPerSqft !== null ? money(lease.rentPerSqft, true) : "Not stated", num(lease.rentPerSqft)),
    f("structure", lease.structure ?? "Not agreed", text(lease.structure)),
    f("commencement", lease.commencement ? longDate(lease.commencement) : "Not stated", date(lease.commencement)),
    f("expiration", lease.expiration ? longDate(lease.expiration) : "Not agreed", date(lease.expiration)),
    f("deposit", lease.deposit !== null ? money(lease.deposit, true) : "Not specified", num(lease.deposit)),
    f("permittedUse", lease.permittedUse, text(lease.permittedUse)),
  ];
  (lease.options ?? []).forEach((o, i) =>
    out.push({
      key: `option:${i}`,
      label: OPTION_LABEL[o.kind],
      value: o.summary,
      source: o.source,
      valueInQuote: (q) =>
        o.noticeDeadline ? hasDate(q, o.noticeDeadline) : o.noticeMonths !== null ? new RegExp(`\\(${o.noticeMonths}\\)|\\b${o.noticeMonths}\\s*months`).test(q) : null,
    }),
  );
  (lease.rentSteps ?? []).forEach((s, i) =>
    out.push({
      key: `step:${i}`,
      label: `Rent step ${i + 1}`,
      value: `${money(s.annualRent)} from ${longDate(s.start)}`,
      source: s.source,
      valueInQuote: (q) => hasNumber(q, s.annualRent) && hasDate(q, s.start),
    }),
  );
  (lease.abatements ?? []).forEach((a, i) =>
    out.push({ key: `abate:${i}`, label: "Free rent", value: a.summary, source: a.source, valueInQuote: (q) => hasDate(q, a.start) && hasDate(q, a.end) }),
  );
  return out;
}
