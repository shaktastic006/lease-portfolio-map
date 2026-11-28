# Lease Portfolio Map

An interactive dashboard for a property manager. Ten unstructured lease documents were turned into structured data, then shown on a map of Connecticut:

- **Hover a property dot** to zoom into the area and preview key terms (rent, size, expiration).
- **Click the preview card** to open a side panel with the full lease: term progress, financials, premises, lease structure, parties, permitted use, and gaps flagged in draft agreements.
- **Status colors** mark active leases, leases expiring within 12 months, expired leases, and drafts with no end date.

**Live demo:** https://shaktastic006.github.io/lease-portfolio-map/

Built with React, TypeScript, Vite and Leaflet. The lease PDFs in `public/leases/` are fictional teaching samples from Yale SOM MGT 409.

## Run locally

```bash
npm install
npm run dev
```
