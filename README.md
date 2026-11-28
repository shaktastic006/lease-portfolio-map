# Lease Portfolio Map

An interactive dashboard for a property manager where **every lease term is linked to the exact text it came from**.

**Live demo:** https://shaktastic006.github.io/lease-portfolio-map/

- **Map of the portfolio:** each property is a dot, colored by status: active, expiring within 12 months, expired, or draft with no end date. Hover a dot to zoom in and preview key terms; click the card for the full lease.
- **Clickable sources:** click any term (rent, expiration, deposit, parties, use…) and the original PDF opens beside it with the source line highlighted.
- **Verified, not just extracted:** every quote is checked against the PDF's actual text. Terms whose quote is found show ✓; anything that can't be found is flagged for review, and the panel shows "12 of 12 terms verified".
- **Drop in any lease:** drag a lease PDF onto the page (or click *Add lease*). Claude reads it and returns each term with its supporting quote, normalized values, an approximate map location and a list of issues to act on (drafts, missing terms, inconsistencies). The dashboard verifies the quotes and adds the property to the map.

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
