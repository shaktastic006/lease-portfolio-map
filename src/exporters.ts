// Downloads for the outside world: Excel-friendly CSVs (rent roll, abstracts, forward rent roll)
// and an .ics calendar of critical dates that Outlook, Google Calendar and Apple Calendar can import.
import type { Lease } from "./leases";
import { asOfLabel, isUnsigned, psfOf, STATUS, statusOf, today } from "./status";
import type { Checks } from "./store";
import type { Reviews } from "./reviews";
import { criticalDates, derivedIssues, nextNotice, OPTION_LABEL, rentInYear, rentNow, sourceEntries, toIso } from "./terms";
import { sectorOf } from "./portfolio";

const cell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = (rows: unknown[][]) => "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n"); // BOM so Excel reads UTF-8

export function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const stamp = () => toIso(today());

/** One row per lease: the rent roll a manager or lender expects, plus deadline and trust columns. */
export function rentRollCsv(leases: Lease[], checks: Record<string, Checks>, reviews: Reviews) {
  const rows: unknown[][] = [
    [`Rent roll as of ${asOfLabel()}. Current base rent uses the rent step in effect today; * = calculated $/sf.`],
    [
      "Tenant", "Address", "City", "Sector", "Space type", "Sq ft", "Status", "Document", "Lease structure",
      "Commencement", "Expiration", "Current annual base rent", "Current monthly base rent", "Rent / sf", "Free rent now",
      "Security deposit", "Next notice deadline", "Option", "Days to deadline", "Issues", "Terms traced", "Terms reviewed",
    ],
  ];
  for (const l of leases) {
    const now = rentNow(l);
    const n = nextNotice(l);
    const c = checks[l.id] ?? {};
    const keys = Object.keys(c);
    const psf = now.step?.psf ?? psfOf(l).value;
    rows.push([
      l.tenant, [l.street, l.suite].filter(Boolean).join(", "), l.city, sectorOf(l), l.spaceType, l.sqft,
      STATUS[statusOf(l)].label, `${l.documentType}${isUnsigned(l) ? " (not executed)" : ""}`, l.structure ?? "Not agreed",
      l.commencement ?? "", l.expiration ?? "", Math.round(now.annualRent), Math.round(now.annualRent / 12),
      psf !== null ? `${psf.toFixed(2)}${!now.step && psfOf(l).derived ? "*" : ""}` : "", now.abated ? "Yes" : "",
      l.deposit ?? "", n?.deadline ?? "", n ? OPTION_LABEL[n.option.kind] : "", n?.days ?? "",
      derivedIssues(l).join(" | "),
      `${keys.filter((k) => c[k] === "verified").length} of ${keys.length}`,
      `${keys.filter((k) => reviews[l.id]?.[k]?.status === "approved").length} of ${keys.length}`,
    ]);
  }
  download(`rent-roll-${stamp()}.csv`, csv(rows), "text/csv;charset=utf-8");
}

/** One row per term per lease: the value, the exact quote and page, and its check and review status. */
export function abstractsCsv(leases: Lease[], checks: Record<string, Checks>, reviews: Reviews) {
  const CHECK = { verified: "Quote found, contains value", mismatch: "Quote found, value NOT in quote", review: "Quote NOT found", none: "No source" };
  const rows: unknown[][] = [["Tenant", "Term", "Value", "Quote (exact text from PDF)", "Page", "Check", "Your review", "Reviewed at", "File"]];
  for (const l of leases)
    for (const e of sourceEntries(l)) {
      const ch = checks[l.id]?.[e.key];
      const rv = reviews[l.id]?.[e.key];
      rows.push([l.tenant, e.label, e.value, e.source?.quote ?? "", e.source?.page ?? "", ch ? CHECK[ch] : "Not checked yet", rv?.status ?? "", rv?.at ?? "", l.file]);
    }
  download(`lease-abstracts-${stamp()}.csv`, csv(rows), "text/csv;charset=utf-8");
}

/** Contracted base rent per lease for the next 5 calendar years (no renewals assumed). */
export function forwardRentCsv(leases: Lease[]) {
  const first = today().getFullYear() + 1;
  const years = Array.from({ length: 5 }, (_, i) => first + i);
  const rows: unknown[][] = [
    ["Contracted base rent by calendar year. Rent steps and free rent applied; flat where no schedule; no renewals assumed; leases with no end date excluded."],
    ["Tenant", "Expiration", ...years.map(String)],
  ];
  for (const l of leases) rows.push([l.tenant, l.expiration ?? "No end date", ...years.map((y) => Math.round(rentInYear(l, y)))]);
  rows.push(["Total", "", ...years.map((y) => Math.round(leases.reduce((t, l) => t + rentInYear(l, y), 0)))]);
  download(`forward-rent-roll-${stamp()}.csv`, csv(rows), "text/csv;charset=utf-8");
}

/** All future critical dates as all-day calendar events, with reminders before notice deadlines. */
export function criticalDatesIcs(leases: Lease[]) {
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/[,;]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");
  const ymd = (iso: string) => iso.replace(/-/g, "");
  const next = (iso: string) => {
    const d = new Date(`${iso}T12:00:00`);
    d.setDate(d.getDate() + 1);
    return toIso(d).replace(/-/g, "");
  };
  const todayIso = toIso(today());
  const now = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Lease Portfolio Map//EN", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Lease critical dates"];
  for (const l of leases)
    for (const d of criticalDates(l)) {
      if (d.date < todayIso) continue;
      lines.push(
        "BEGIN:VEVENT",
        `UID:${l.id}-${d.sourceKey}-${d.kind}@lease-portfolio-map`,
        `DTSTAMP:${now}`,
        `DTSTART;VALUE=DATE:${ymd(d.date)}`,
        `DTEND;VALUE=DATE:${next(d.date)}`,
        `SUMMARY:${esc(`${d.title} — ${l.tenant}`)}`,
        `DESCRIPTION:${esc(`${d.detail}\n${l.street}${l.suite ? `, ${l.suite}` : ""}, ${l.city}\nSource: ${l.file}`)}`,
      );
      // Notice deadlines get reminders 90 and 30 days ahead; other dates 30 days ahead.
      for (const days of d.kind === "notice" ? [90, 30] : [30])
        lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(d.title)}`, `TRIGGER:-P${days}D`, "END:VALARM");
      lines.push("END:VEVENT");
    }
  lines.push("END:VCALENDAR");
  download(`lease-critical-dates-${stamp()}.ics`, lines.join("\r\n"), "text/calendar;charset=utf-8");
}
