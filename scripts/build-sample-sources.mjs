// Builds src/sampleSources.json: for each sample lease and each field, the exact line of
// the PDF the value comes from, so the app can open the PDF and highlight it.
// Run: node scripts/build-sample-sources.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const leaseDir = path.join(root, "public", "leases");

const FILES = {
  harborview: "01_harborview_biotech_chapel.pdf",
  whitney: "02_whitney_corridor_retail.pdf",
  longwharf: "03_long_wharf_industrial.pdf",
  orange: "04_orange_street_professional.pdf",
  westville: "05_westville_medical_retail.pdf",
  sciencepark: "06_science_park_office.pdf",
  chapelwest: "07_chapel_west_boutique.pdf",
  milford: "08_milford_flex_space.pdf",
  statestreet: "09_state_street_amendment.pdf",
  branford: "10_branford_office_draft.pdf",
};

// Field -> labels to look for, in order. Bracketed notes explain why a value is missing.
const LABELS = {
  landlord: ["Landlord Name:"],
  tenant: ["Tenant Name:"],
  address: ["Full Street Address:"],
  spaceType: ["Space Type:"],
  sqft: ["Rentable Square Footage:"],
  annualRent: ["Annual Base Rent:"],
  rentPerSqft: ["Rent per SqFt:", "[Unit rent rate not stated"],
  structure: ["Lease Structure:", "[Expense structure"],
  commencement: ["Commencement Date:"],
  expiration: ["Expiration Date:", "[Term end date"],
  deposit: ["Security Deposit:", "[Deposit amount"],
  permittedUse: ["Permitted Use / Business Description:"],
};

const norm = (s) => s.replace(/\s+/g, " ").trim();

async function pageLines(file) {
  const data = new Uint8Array(fs.readFileSync(path.join(leaseDir, file)));
  const doc = await getDocument({ data, verbosity: 0 }).promise;
  const lines = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const { items } = await page.getTextContent();
    let current = "";
    for (const it of items) {
      if (!("str" in it)) continue;
      current += it.str;
      if (it.hasEOL) {
        if (norm(current)) lines.push({ page: p, text: norm(current) });
        current = "";
      }
    }
    if (norm(current)) lines.push({ page: p, text: norm(current) });
  }
  return lines;
}

const out = {};
for (const [id, file] of Object.entries(FILES)) {
  const lines = await pageLines(file);
  out[id] = {};
  for (const [field, labels] of Object.entries(LABELS)) {
    for (const label of labels) {
      const line = lines.find((l) => l.text.includes(label));
      if (line) {
        out[id][field] = { quote: line.text.slice(line.text.indexOf(label)), page: line.page };
        break;
      }
    }
    if (!out[id][field]) console.warn(`no source for ${id}.${field}`);
  }
}

fs.writeFileSync(path.join(root, "src", "sampleSources.json"), JSON.stringify(out, null, 2) + "\n");
console.log("wrote src/sampleSources.json for", Object.keys(out).length, "leases");
