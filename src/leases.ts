// Data extracted by hand from the 10 PDFs in ../sample_leases.
// Map coordinates are approximate, placed from each street address.

export interface Lease {
  id: string;
  file: string; // PDF in /public/leases
  documentType: string;
  landlord: string;
  tenant: string;
  street: string;
  suite: string;
  city: string;
  zip: string;
  lat: number;
  lng: number;
  spaceType: string;
  sqft: number;
  annualRent: number;
  rentPerSqft: number | null; // null = not stated in the document
  structure: string | null; // null = not agreed yet
  commencement: string; // YYYY-MM-DD
  expiration: string | null; // null = not agreed yet
  deposit: number | null; // null = not stated in the document
  permittedUse: string;
  structureNote: string;
  issues: string[]; // gaps or caveats found in the document
}

export const leases: Lease[] = [
  {
    id: "harborview",
    file: "01_harborview_biotech_chapel.pdf",
    documentType: "Commercial Lease Agreement",
    landlord: "Harborview Realty Partners LLC",
    tenant: "Elm City Biotech Labs, Inc.",
    street: "300 George Street",
    suite: "Suite 420",
    city: "New Haven",
    zip: "06511",
    lat: 41.3036,
    lng: -72.9338,
    spaceType: "Office / Laboratory",
    sqft: 8450,
    annualRent: 380250,
    rentPerSqft: 45,
    structure: "Triple Net (NNN)",
    commencement: "2023-03-01",
    expiration: "2028-02-28",
    deposit: 95062.5,
    permittedUse:
      "Research and development laboratory operations, related office use, and ancillary storage of non-hazardous materials, subject to all applicable laws and building rules.",
    structureNote:
      "Tenant pays its proportionate share of real estate taxes, building insurance, and common area maintenance (CAM).",
    issues: [],
  },
  {
    id: "whitney",
    file: "02_whitney_corridor_retail.pdf",
    documentType: "Lease Deal Memo (executed summary)",
    landlord: "Whitney Corridor Holdings LLC",
    tenant: "Quinnipiac Coffee Roasters LLC",
    street: "1156 Whitney Avenue",
    suite: "Suite 1",
    city: "Hamden",
    zip: "06517",
    lat: 41.3528,
    lng: -72.9066,
    spaceType: "Retail",
    sqft: 2200,
    annualRent: 72600,
    rentPerSqft: 33,
    structure: "Modified Gross",
    commencement: "2022-06-15",
    expiration: "2027-06-14",
    deposit: 12100,
    permittedUse:
      "Retail sale of coffee, tea, baked goods, and related merchandise; limited on-premises consumption seating not to exceed twenty (20) seats.",
    structureNote:
      "Landlord and Tenant share certain operating expenses per Exhibit B (expense stop and exclusions).",
    issues: [],
  },
  {
    id: "longwharf",
    file: "03_long_wharf_industrial.pdf",
    documentType: "Commercial Lease Agreement",
    landlord: "Long Wharf Industrial Trust",
    tenant: "Shoreline Logistics & Fulfillment Co.",
    street: "100 Long Wharf Drive",
    suite: "Building B, Suite 12",
    city: "New Haven",
    zip: "06511",
    lat: 41.2965,
    lng: -72.9178,
    spaceType: "Industrial / Warehouse",
    sqft: 24000,
    annualRent: 288000,
    rentPerSqft: 12,
    structure: "Triple Net (NNN)",
    commencement: "2021-10-01",
    expiration: "2031-09-30",
    deposit: 72000,
    permittedUse:
      "Warehousing, light assembly, order fulfillment, and distribution of consumer goods; truck loading and staging as shown on Exhibit A.",
    structureNote:
      "Tenant pays its proportionate share of real estate taxes, building insurance, and common area maintenance (CAM).",
    issues: [],
  },
  {
    id: "orange",
    file: "04_orange_street_professional.pdf",
    documentType: "Office Lease — Schedule A",
    landlord: "Orange Street Office Partners LP",
    tenant: "Mill River Accounting Group PC",
    street: "59 Elm Street",
    suite: "Suite 300",
    city: "New Haven",
    zip: "06510",
    lat: 41.3072,
    lng: -72.9226,
    spaceType: "Office",
    sqft: 4100,
    annualRent: 143500,
    rentPerSqft: 35,
    structure: "Gross",
    commencement: "2024-01-01",
    expiration: "2029-12-31",
    deposit: 23916.67,
    permittedUse:
      "General professional office use for certified public accounting and related advisory services. No retail walk-in traffic.",
    structureNote:
      "Base rent includes Landlord's share of taxes, insurance, and standard CAM for the building.",
    issues: [],
  },
  {
    id: "westville",
    file: "05_westville_medical_retail.pdf",
    documentType: "Commercial Lease Agreement",
    landlord: "Westville Square Properties LLC",
    tenant: "Yale-New Haven Area Dental Care PLLC",
    street: "960 Whalley Avenue",
    suite: "Suite 2B",
    city: "New Haven",
    zip: "06515",
    lat: 41.3262,
    lng: -72.9638,
    spaceType: "Medical / Retail",
    sqft: 1850,
    annualRent: 74000,
    rentPerSqft: 40,
    structure: "Modified Gross",
    commencement: "2023-08-01",
    expiration: "2028-07-31",
    deposit: 18500,
    permittedUse:
      "Outpatient dental practice and related administrative offices, including patient waiting areas and sterilization rooms.",
    structureNote:
      "Landlord and Tenant share certain operating expenses per Exhibit B (expense stop and exclusions).",
    issues: [],
  },
  {
    id: "sciencepark",
    file: "06_science_park_office.pdf",
    documentType: "Executed Lease Cover Sheet",
    landlord: "Science Park Redevelopment LLC",
    tenant: "Northside Software Systems, Inc.",
    street: "25 Science Park",
    suite: "Suite 410",
    city: "New Haven",
    zip: "06511",
    lat: 41.3243,
    lng: -72.9297,
    spaceType: "Office",
    sqft: 6750,
    annualRent: 270000,
    rentPerSqft: 40,
    structure: "Triple Net (NNN)",
    commencement: "2022-05-01",
    expiration: "2027-04-30",
    deposit: 67500,
    permittedUse:
      "Software development, customer support, and general administrative office use. No manufacturing or wet laboratory activity.",
    structureNote:
      "Tenant pays its proportionate share of real estate taxes, building insurance, and common area maintenance (CAM).",
    issues: [],
  },
  {
    id: "chapelwest",
    file: "07_chapel_west_boutique.pdf",
    documentType: "Commercial Lease Agreement",
    landlord: "Chapel West Retail Collective LLC",
    tenant: "East Rock Outdoor Apparel LLC",
    street: "910 Chapel Street",
    suite: "Suite A",
    city: "New Haven",
    zip: "06510",
    lat: 41.3058,
    lng: -72.9268,
    spaceType: "Retail",
    sqft: 1420,
    annualRent: 63900,
    rentPerSqft: 45,
    structure: "Gross",
    commencement: "2023-11-01",
    expiration: "2026-10-31",
    deposit: 10650,
    permittedUse:
      "Retail sale of apparel, footwear, and outdoor recreational goods; occasional in-store promotional events with Landlord prior written consent.",
    structureNote:
      "Base rent includes Landlord's share of taxes, insurance, and standard CAM for the building.",
    issues: [],
  },
  {
    id: "milford",
    file: "08_milford_flex_space.pdf",
    documentType: "Short-Form Commercial Lease",
    landlord: "Connecticut Shoreline Flex LLC",
    tenant: "Amity Precision Components LLC",
    street: "350 Woodmont Road",
    suite: "Suite 7",
    city: "Milford",
    zip: "06460",
    lat: 41.2508,
    lng: -73.0082,
    spaceType: "Flex / Light Industrial",
    sqft: 11200,
    annualRent: 168000,
    rentPerSqft: 15,
    structure: "Triple Net (NNN)",
    commencement: "2024-02-15",
    expiration: "2029-02-14",
    deposit: 42000,
    permittedUse:
      "Light manufacturing, quality inspection, and related office and warehouse use for precision metal and polymer components.",
    structureNote:
      "Tenant pays its proportionate share of real estate taxes, building insurance, and CAM. Premises accepted “as is” except for latent structural defects.",
    issues: [],
  },
  {
    id: "statestreet",
    file: "09_state_street_amendment.pdf",
    documentType: "First Amendment (unsigned draft)",
    landlord: "State Street Commercial LLC",
    tenant: "New Haven Kitchen Supply Co.",
    street: "195 State Street",
    suite: "Suite 2",
    city: "New Haven",
    zip: "06510",
    lat: 41.3046,
    lng: -72.9212,
    spaceType: "Retail / Showroom",
    sqft: 3600,
    annualRent: 108000,
    rentPerSqft: null,
    structure: "Modified Gross",
    commencement: "2021-04-01",
    expiration: "2026-03-31",
    deposit: null,
    permittedUse:
      "Retail showroom and wholesale sales of kitchen equipment and related housewares to trade customers and the general public.",
    structureNote:
      "Landlord and Tenant share certain operating expenses per Exhibit B (expense stop and exclusions).",
    issues: [
      "Document is an unsigned draft amendment.",
      "Rent per sq ft is not stated (to be confirmed by Landlord).",
      "Security deposit is not specified.",
    ],
  },
  {
    id: "branford",
    file: "10_branford_office_draft.pdf",
    documentType: "Working Draft — terms TBD",
    landlord: "Branford Harbor Partners LLC",
    tenant: "Soundview Maritime Advisors LLC",
    street: "48 Montowese Street",
    suite: "Suite 210",
    city: "Branford",
    zip: "06405",
    lat: 41.2786,
    lng: -72.8146,
    spaceType: "Office",
    sqft: 2950,
    annualRent: 88500,
    rentPerSqft: 30,
    structure: null,
    commencement: "2024-09-01",
    expiration: null,
    deposit: 14750,
    permittedUse:
      "Professional office use for maritime consulting and brokerage services. Client meetings by appointment only.",
    structureNote:
      "Operating expense allocation between Landlord and Tenant has not been finalized.",
    issues: [
      "Document is a working draft.",
      "Lease structure is under negotiation (Gross vs. NNN).",
      "No expiration date — term length not yet agreed.",
    ],
  },
];
