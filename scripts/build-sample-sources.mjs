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
      const at = lines.findIndex((l) => l.text.includes(label));
      if (at >= 0) {
        const line = lines[at];
        let quote = line.text.slice(line.text.indexOf(label));
        // A value can wrap onto the next line ("Landlord Name: Harborview Realty" / "Partners LLC ...").
        // Keep reading while the text hasn't ended and the next line isn't a heading or another label.
        const otherLabels = Object.values(LABELS).flat().filter((l) => l !== label && !l.startsWith("["));
        // Only party names and permitted use wrap in these documents; a name is finished once it ends in an
        // entity suffix (LLC, Inc., LP...), a use clause once it ends in a period.
        const unfinished = (q) =>
          field === "permittedUse" ? !/\.$/.test(q) : (field === "landlord" || field === "tenant") && !/(LLC|LLP|Inc\.?|LP|PC|PLLC|Co\.|Trust|Ltd\.?)[;.]?$/.test(q);
        for (let k = at + 1; k < lines.length && unfinished(quote) && !label.startsWith("["); k++) {
          const next = lines[k];
          if (next.page !== line.page || /^\d+\.\s/.test(next.text) || otherLabels.some((l) => next.text.startsWith(l))) break;
          quote += " " + next.text;
        }
        // A use clause can end in a short extra sentence on its own line ("Client meetings by appointment only.").
        if (field === "permittedUse") {
          const used = lines.slice(at + 1).findIndex((l) => !quote.includes(l.text));
          const next = used >= 0 ? lines[at + 1 + used] : undefined;
          if (next && next.page === line.page && next.text.length <= 60 && /\.$/.test(next.text) && !/:/.test(next.text)) quote += " " + next.text;
        }
        // Stop at the next field's label on the same line (e.g. "... (“Landlord”) and Tenant Name: ...").
        const cut = Math.min(...otherLabels.map((l) => quote.indexOf(l, label.length)).filter((i) => i > 0), quote.length);
        quote = quote.slice(0, cut).replace(/\s+and\s*$/, "").trim();
        out[id][field] = { quote, page: line.page };
        break;
      }
    }
    if (!out[id][field]) console.warn(`no source for ${id}.${field}`);
  }
}

fs.writeFileSync(path.join(root, "src", "sampleSources.json"), JSON.stringify(out, null, 2) + "\n");
console.log("wrote src/sampleSources.json for", Object.keys(out).length, "leases");
