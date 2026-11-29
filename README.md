# Lease Portfolio Map

An interactive dashboard for a property manager where **every lease term is linked to the exact text it came from**.

**Live demo:** https://shaktastic006.github.io/lease-portfolio-map/

- **Map of the portfolio:** each property is a dot, colored by status: active, expiring within 12 months, expired, or draft with no end date. Hover a dot to zoom in and preview key terms; click the card for the full lease.
- **Clickable sources:** click any term (rent, expiration, deposit, parties, use…) and the original PDF opens beside it with the source line highlighted.
- **Verified, not just extracted:** every quote is checked against the PDF's actual text. Terms whose quote is found show ✓; anything that can't be found is flagged for review, and the panel shows "12 of 12 terms verified".
- **Drop in any lease:** drag a lease PDF onto the page (or click *Add lease*). Claude reads it and returns each term with its supporting quote, normalized values, an approximate map location and a list of issues to act on (drafts, missing terms, inconsistencies). The dashboard verifies the quotes and adds the property to the map.

- **Notice deadlines:** renewal, termination and expansion options are extracted with their notice periods. The app computes each deadline (e.g. "9 months before Dec 31, 2028"), colors the map by days left, lists critical dates for the next 12 months and flags deadlines that have passed.
- **Rent schedules:** rent steps and free-rent periods (each with its source line) give current rent, a 5-year forward rent roll and consistency checks (rent/sf × area, steps back to back, schedule covers the term).
- **Trust layer:** a term passes only if its quote is in the PDF *and* contains the extracted value. You can mark each term reviewed or flag it; reviews are saved in the browser with a date.
- **Exports:** rent roll, forward rent roll and lease abstracts (CSV for Excel), and a critical-dates calendar (.ics with reminders).
- **Demo leases:** three fictional leases (`public/leases/demo_*.pdf`, built by `scripts/build-demo-leases.mjs`) contain options and rent steps, which the 10 class samples don't.

- **How it works tab:** a built-in guide (`src/Guide.tsx`) explaining every tile, map control, check mark and export, with step-by-step instructions.
- **State dropdown:** focus on any of the 50 states or DC; states with leases are listed first with their lease count (worked out from each lease's map position).

## Bring your own key

Extraction runs in the browser with the visitor's own Anthropic API key (gear icon → *AI extraction settings*). The key is kept in that browser's local storage and sent only to `api.anthropic.com`. Uploaded leases and their PDFs stay in the browser (IndexedDB). The 10 sample leases work without a key.

Model: Claude Opus 5.5 with structured outputs, plus server-side refusal fallbacks.

## How it's built

React, TypeScript, Vite, Leaflet, pdf.js and the Anthropic TypeScript SDK.

- `src/extract.ts` — Claude extraction (schema with `value` / `quote` / `page` per term)
- `src/pdf.ts` — PDF loading, whitespace-insensitive quote matching, highlight geometry
- `src/store.ts` — source verification and browser storage for uploads
- `src/PdfViewer.tsx` — the side-by-side source view
- `scripts/build-sample-sources.mjs` — builds the source quotes for the sample leases from their PDFs

The lease PDFs in `public/leases/` are fictional teaching samples from Yale SOM MGT 409.

## Run locally

```bash
npm install
npm run dev
```
