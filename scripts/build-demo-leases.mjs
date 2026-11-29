// Builds 3 fictional demo lease PDFs (public/leases/demo_*.pdf) that contain the clauses the
// 10 class samples don't: renewal/termination options with notice periods, rent steps and free rent.
// They exist to demo notice deadlines and rent schedules; every page is marked as a demo.
// Run: node scripts/build-demo-leases.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(here, "..", "public", "leases");

const FOOTER = "DEMO LEASE — created by Echo to test the dashboard · fictional parties and terms · not a class sample";

// Each line: [style, text]. Styles: T title, S subtitle, H heading, B body, G gap.
const LEASES = {
  "demo_01_wooster_office.pdf": [
    [
      ["T", "WOOSTER STREET HOLDINGS LLC"],
      ["S", "Office Lease Agreement · 88 Olive Street"],
      ["G"],
      ["B", "This Office Lease Agreement (the \"Lease\") is made between Landlord Name: Wooster Street Holdings LLC"],
      ["B", "(\"Landlord\") and Tenant Name: Cove Street Architects LLP (\"Tenant\")."],
      ["H", "1. Premises"],
      ["B", "Full Street Address: 88 Olive Street, Suite 300, New Haven, CT 06511"],
      ["B", "Space Type: Office"],
      ["B", "Rentable Square Footage: 5,200 sqft"],
      ["H", "2. Term"],
      ["B", "Commencement Date: January 1, 2024"],
      ["B", "Expiration Date: December 31, 2028"],
      ["H", "3. Base Rent"],
      ["B", "Annual Base Rent (Lease Year 1): $187,200.00"],
      ["B", "Rent per SqFt (Lease Year 1): $36.00 /sqft"],
      ["B", "Base Rent increases by three percent (3%) on each anniversary of the Commencement Date, as follows:"],
      ["B", "Lease Year 1 (01/01/2024 - 12/31/2024): $36.00 /sqft, $187,200.00 annually"],
      ["B", "Lease Year 2 (01/01/2025 - 12/31/2025): $37.08 /sqft, $192,816.00 annually"],
      ["B", "Lease Year 3 (01/01/2026 - 12/31/2026): $38.19 /sqft, $198,588.00 annually"],
      ["B", "Lease Year 4 (01/01/2027 - 12/31/2027): $39.34 /sqft, $204,568.00 annually"],
      ["B", "Lease Year 5 (01/01/2028 - 12/31/2028): $40.52 /sqft, $210,704.00 annually"],
      ["H", "4. Rent Abatement"],
      ["B", "Base Rent shall be abated for the first three (3) months of the Term (January 1, 2024 through"],
      ["B", "March 31, 2024). Operating expense charges are not abated."],
      ["H", "5. Lease Structure and Deposit"],
      ["B", "Lease Structure: Modified Gross"],
      ["B", "Tenant pays its share of operating expenses above a 2024 base year; Landlord pays base-year taxes and insurance."],
      ["B", "Security Deposit: $31,200.00"],
    ],
    [
      ["H", "6. Permitted Use"],
      ["B", "Permitted Use / Business Description: Architecture and interior design studio, general office use and"],
      ["B", "client meetings."],
      ["H", "7. Option to Extend"],
      ["B", "Tenant shall have one (1) option to extend the Term for five (5) years by giving Landlord written notice"],
      ["B", "not less than nine (9) months prior to the Expiration Date. Base Rent for the extension term shall be"],
      ["B", "ninety-five percent (95%) of Fair Market Rent."],
      ["H", "8. Early Termination Right"],
      ["B", "Tenant may terminate this Lease effective December 31, 2027 by giving Landlord written notice no later"],
      ["B", "than March 31, 2027, together with a termination fee equal to four (4) months of then-current Base Rent."],
      ["H", "9. Miscellaneous"],
      ["B", "Holdover: if Tenant remains after expiration, Base Rent shall be 150% of the last monthly Base Rent."],
      ["B", "Governing law: State of Connecticut."],
      ["G"],
      ["B", "Landlord: Wooster Street Holdings LLC   By: /s/ M. Alvarez   Date: December 4, 2023"],
      ["B", "Tenant: Cove Street Architects LLP   By: /s/ R. Okafor   Date: December 6, 2023"],
    ],
  ],
  "demo_02_dixwell_retail.pdf": [
    [
      ["T", "DIXWELL COMMONS LLC"],
      ["S", "Retail Lease Agreement · Dixwell Commons, Hamden"],
      ["G"],
      ["B", "This Retail Lease Agreement is made between Landlord Name: Dixwell Commons LLC (\"Landlord\") and"],
      ["B", "Tenant Name: Mill Rock Pharmacy LLC (\"Tenant\")."],
      ["H", "1. Premises"],
      ["B", "Full Street Address: 2300 Dixwell Avenue, Unit 5, Hamden, CT 06514"],
      ["B", "Space Type: Retail"],
      ["B", "Rentable Square Footage: 6,000 sqft"],
      ["H", "2. Term"],
      ["B", "Commencement Date: July 1, 2017"],
      ["B", "Expiration Date: June 30, 2027"],
      ["H", "3. Base Rent"],
      ["B", "Annual Base Rent (Lease Years 1-5): $168,000.00"],
      ["B", "Rent per SqFt (Lease Years 1-5): $28.00 /sqft"],
      ["B", "Lease Years 1-5 (07/01/2017 - 06/30/2022): $28.00 /sqft, $168,000.00 annually"],
      ["B", "Lease Years 6-10 (07/01/2022 - 06/30/2027): $31.00 /sqft, $186,000.00 annually"],
      ["H", "4. Lease Structure and Deposit"],
      ["B", "Lease Structure: Triple Net (NNN)"],
      ["B", "Tenant pays its pro rata share of real estate taxes, insurance and common area maintenance (CAM)."],
      ["B", "Security Deposit: $28,000.00"],
    ],
    [
      ["H", "5. Permitted Use"],
      ["B", "Permitted Use / Business Description: Retail pharmacy, health and beauty products and related"],
      ["B", "convenience items."],
      ["H", "6. Options to Extend"],
      ["B", "Tenant shall have two (2) consecutive options to extend the Term for five (5) years each, exercisable by"],
      ["B", "written notice to Landlord not less than twelve (12) months prior to the expiration of the then-current"],
      ["B", "Term. Base Rent for each extension term shall be the greater of 95% of Fair Market Rent or the Base Rent"],
      ["B", "then in effect."],
      ["H", "7. Miscellaneous"],
      ["B", "Holdover: if Tenant remains after expiration, Base Rent shall be 200% of the last monthly Base Rent."],
      ["B", "Governing law: State of Connecticut."],
      ["G"],
      ["B", "Landlord: Dixwell Commons LLC   By: /s/ J. Brennan   Date: May 22, 2017"],
      ["B", "Tenant: Mill Rock Pharmacy LLC   By: /s/ A. Shah   Date: May 24, 2017"],
    ],
  ],
  "demo_03_universal_industrial.pdf": [
    [
      ["T", "UNIVERSAL DRIVE INDUSTRIAL LP"],
      ["S", "Industrial Lease Agreement · 45 Universal Drive"],
      ["G"],
      ["B", "This Industrial Lease Agreement is made between Landlord Name: Universal Drive Industrial LP"],
      ["B", "(\"Landlord\") and Tenant Name: Quinnipiac Cold Storage, Inc. (\"Tenant\")."],
      ["H", "1. Premises"],
      ["B", "Full Street Address: 45 Universal Drive, North Haven, CT 06473"],
      ["B", "Space Type: Industrial / Warehouse"],
      ["B", "Rentable Square Footage: 40,000 sqft"],
      ["H", "2. Term"],
      ["B", "Commencement Date: April 1, 2025"],
      ["B", "Expiration Date: March 31, 2032"],
      ["H", "3. Base Rent"],
      ["B", "Annual Base Rent (Lease Year 1): $460,000.00"],
      ["B", "Rent per SqFt (Lease Year 1): $11.50 /sqft"],
      ["B", "Base Rent increases by $0.35 per square foot on each anniversary of the Commencement Date:"],
      ["B", "Lease Year 1 (04/01/2025 - 03/31/2026): $11.50 /sqft, $460,000.00 annually"],
      ["B", "Lease Year 2 (04/01/2026 - 03/31/2027): $11.85 /sqft, $474,000.00 annually"],
      ["B", "Lease Year 3 (04/01/2027 - 03/31/2028): $12.20 /sqft, $488,000.00 annually"],
      ["B", "Lease Year 4 (04/01/2028 - 03/31/2029): $12.55 /sqft, $502,000.00 annually"],
      ["B", "Lease Year 5 (04/01/2029 - 03/31/2030): $12.90 /sqft, $516,000.00 annually"],
      ["B", "Lease Year 6 (04/01/2030 - 03/31/2031): $13.25 /sqft, $530,000.00 annually"],
      ["B", "Lease Year 7 (04/01/2031 - 03/31/2032): $13.60 /sqft, $544,000.00 annually"],
      ["H", "4. Rent Abatement"],
      ["B", "Base Rent for the first two (2) months of the Term (April 1, 2025 through May 31, 2025) shall be abated."],
    ],
    [
      ["H", "5. Lease Structure and Deposit"],
      ["B", "Lease Structure: Triple Net (NNN)"],
      ["B", "Tenant pays real estate taxes, insurance and all operating costs of the Premises."],
      ["B", "Security Deposit: $80,000.00"],
      ["H", "6. Permitted Use"],
      ["B", "Permitted Use / Business Description: Refrigerated warehousing and distribution of packaged food"],
      ["B", "products, with related office use."],
      ["H", "7. Option to Extend"],
      ["B", "Tenant shall have one (1) option to extend the Term for five (5) years at ninety-five percent (95%) of"],
      ["B", "Fair Market Rent, exercisable by written notice given no earlier than fifteen (15) months and no later"],
      ["B", "than twelve (12) months prior to the Expiration Date."],
      ["H", "8. Miscellaneous"],
      ["B", "Holdover: if Tenant remains after expiration, Base Rent shall be 150% of the last monthly Base Rent."],
      ["B", "Governing law: State of Connecticut."],
      ["G"],
      ["B", "Landlord: Universal Drive Industrial LP   By: /s/ D. Kim   Date: February 10, 2025"],
      ["B", "Tenant: Quinnipiac Cold Storage, Inc.   By: /s/ L. Moreau   Date: February 12, 2025"],
    ],
  ],
};

const STYLE = {
  T: { size: 15, bold: true, gap: 22 },
  S: { size: 10.5, bold: false, gap: 16, color: rgb(0.32, 0.32, 0.3) },
  H: { size: 11, bold: true, gap: 20, before: 6 },
  B: { size: 9.5, bold: false, gap: 14 },
  G: { gap: 12 },
};

for (const [file, pages] of Object.entries(LEASES)) {
  const doc = await PDFDocument.create();
  doc.setTitle(`Demo lease ${file}`);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  pages.forEach((lines, i) => {
    const page = doc.addPage([612, 792]);
    let y = 740;
    for (const [style, text] of lines) {
      const s = STYLE[style];
      y -= s.before ?? 0;
      if (text) page.drawText(text, { x: 56, y, size: s.size, font: s.bold ? bold : regular, color: s.color ?? rgb(0.05, 0.05, 0.05) });
      y -= s.gap;
    }
    page.drawText(FOOTER, { x: 56, y: 36, size: 7.5, font: regular, color: rgb(0.7, 0.1, 0.1) });
    page.drawText(`Page ${i + 1} of ${pages.length}`, { x: 500, y: 36, size: 7.5, font: regular, color: rgb(0.4, 0.4, 0.4) });
  });
  fs.writeFileSync(path.join(outDir, file), await doc.save());
  console.log("wrote", file);
}
