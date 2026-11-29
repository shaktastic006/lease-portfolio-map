// Reads a lease PDF with Claude and returns structured terms, each with the exact text it came from.
// Runs in the browser with the visitor's own API key (bring-your-own-key); the key goes only to Anthropic.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { Lease, Source, SourceField } from "./leases";
import { toBase64 } from "./pdf";

export const KEY_STORAGE = "anthropic-api-key";
export const getApiKey = () => localStorage.getItem(KEY_STORAGE) ?? "";

const field = <T extends z.ZodType>(value: T) =>
  z.object({
    value: value.nullable(),
    quote: z.string(),
    page: z.number().int(),
  });

const LeaseExtraction = z.object({
  documentType: z.string(),
  tenant: field(z.string()),
  landlord: field(z.string()),
  address: field(z.string()),
  street: z.string(),
  suite: z.string(),
  city: z.string(),
  state: z.string(),
  zip: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  spaceType: field(z.string()),
  sqft: field(z.number()),
  annualRent: field(z.number()),
  rentPerSqft: field(z.number()),
  structure: field(z.string()),
  structureNote: z.string(),
  commencement: field(z.string()),
  expiration: field(z.string()),
  deposit: field(z.number()),
  permittedUse: field(z.string()),
  options: z.array(
    z.object({
      kind: z.enum(["renewal", "termination", "expansion", "other"]),
      summary: z.string(),
      noticeMonths: z.number().nullable(),
      noticeEarliestMonths: z.number().nullable(),
      referenceDate: z.string().nullable(),
      noticeDeadline: z.string().nullable(),
      quote: z.string(),
      page: z.number().int(),
    }),
  ),
  rentSteps: z.array(
    z.object({ start: z.string(), end: z.string(), annualRent: z.number(), psf: z.number().nullable(), quote: z.string(), page: z.number().int() }),
  ),
  abatements: z.array(z.object({ start: z.string(), end: z.string(), summary: z.string(), quote: z.string(), page: z.number().int() })),
  issues: z.array(z.string()),
});

const SYSTEM = `You extract key terms from commercial lease documents for a property manager's portfolio.

For every field you return:
- value: the term, normalized. Money and areas as plain numbers (380250, not "$380,250.00"). Dates as YYYY-MM-DD. Use null when the document does not state it.
- quote: text copied character for character from the document that supports the value, typically the full line with its label (e.g. "Expiration Date: February 28, 2028"). Never paraphrase or reformat the quote. When the value is null, quote the text that says it is missing or undecided if there is any; otherwise use an empty string.
- page: the 1-based page number where the quote appears.

Other fields:
- documentType: what the document is (e.g. "Commercial Lease Agreement", "Unsigned draft amendment").
- street, suite, city, state, zip: the premises address split into parts (empty string when absent).
- latitude, longitude: your best estimate of the premises location from the address. It is shown on a map as approximate.
- structureNote: one sentence on who pays taxes, insurance and common-area costs under this lease.
- options: every tenant option to renew/extend, terminate early, or expand. For each: kind; summary (one short line, e.g. "One 5-year extension at 95% of Fair Market Rent"); noticeMonths = the latest notice in months before referenceDate ("not less than nine (9) months prior" -> 9); noticeEarliestMonths = the earliest notice when the lease sets a window ("no earlier than 15 months" -> 15), else null; referenceDate = the date notice is counted back from (YYYY-MM-DD: the expiration date for renewals, the effective date for terminations), null if not stated; noticeDeadline = a notice date the lease states outright, else null; quote = the clause copied exactly; page. Do not compute deadlines yourself. Empty list when the document has no options.
- rentSteps: the base-rent schedule, one entry per period (start, end as YYYY-MM-DD, annualRent, psf or null), each with the exact line quoted. Empty list when rent is flat or no schedule is given.
- abatements: free-rent periods (start, end, one-line summary) with the exact quote. Empty list when none.
- issues: short plain-language notes a property manager must act on: unsigned or draft status, missing or undecided terms, internal inconsistencies (e.g. rent per square foot that doesn't match rent divided by area). Empty list when there are none.`;

export type Step = "reading" | "extracting" | "checking";

export class ExtractionError extends Error {}

/** Extract a lease from PDF bytes. Throws ExtractionError with a message fit to show the user. */
export async function extractLease(pdf: ArrayBuffer, fileName: string, onStep: (s: Step) => void): Promise<Lease> {
  const apiKey = getApiKey();
  if (!apiKey) throw new ExtractionError("Add your Anthropic API key in Settings first.");

  onStep("reading");
  const data = toBase64(pdf);

  onStep("extracting");
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  let message;
  try {
    message = await client.beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: betaZodOutputFormat(LeaseExtraction) },
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: [
            { type: "document", source: { type: "base64", media_type: "application/pdf", data }, title: fileName },
            { type: "text", text: "Extract this lease." },
          ],
        },
      ],
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new ExtractionError("Anthropic rejected the API key. Check it in Settings.");
    if (e instanceof Anthropic.PermissionDeniedError) throw new ExtractionError("This API key isn't allowed to use this model.");
    if (e instanceof Anthropic.RateLimitError) throw new ExtractionError("Rate limited by Anthropic. Wait a minute and try again.");
    if (e instanceof Anthropic.BadRequestError) throw new ExtractionError(`Anthropic couldn't process this file: ${e.message}`);
    if (e instanceof Anthropic.APIConnectionError) throw new ExtractionError("Couldn't reach Anthropic. Check your internet connection.");
    if (e instanceof Anthropic.APIError) throw new ExtractionError(`Anthropic API error ${e.status ?? ""}: ${e.message}`);
    throw new ExtractionError(e instanceof Error ? e.message : String(e));
  }

  if (message.stop_reason === "refusal") throw new ExtractionError("Claude declined to process this document.");
  if (message.stop_reason === "max_tokens") throw new ExtractionError("The response was cut off. Try a shorter document.");
  const x = message.parsed_output;
  if (!x) throw new ExtractionError("Claude's answer couldn't be read as lease data. Try again.");

  onStep("checking");
  const src = (f: { quote: string; page: number }): Source | undefined =>
    f.quote.trim() ? { quote: f.quote.trim(), page: Math.max(1, f.page) } : undefined;
  const sources: Partial<Record<SourceField, Source>> = {};
  (
    ["tenant", "landlord", "address", "spaceType", "sqft", "annualRent", "rentPerSqft", "structure", "commencement", "expiration", "deposit", "permittedUse"] as const
  ).forEach((k) => {
    const s = src(x[k]);
    if (s) sources[k] = s;
  });

  const isoDate = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const commencement = isoDate(x.commencement.value);

  const quoted = (f: { quote: string; page: number }) => src(f);
  const options = x.options.map((o) => ({
    kind: o.kind,
    summary: o.summary,
    noticeMonths: o.noticeMonths,
    noticeEarliestMonths: o.noticeEarliestMonths,
    referenceDate: isoDate(o.referenceDate),
    noticeDeadline: isoDate(o.noticeDeadline),
    source: quoted(o),
  }));
  const rentSteps = x.rentSteps
    .filter((st) => isoDate(st.start) && isoDate(st.end))
    .map((st) => ({ start: st.start, end: st.end, annualRent: st.annualRent, psf: st.psf, source: quoted(st) }));
  const abatements = x.abatements
    .filter((a) => isoDate(a.start) && isoDate(a.end))
    .map((a) => ({ start: a.start, end: a.end, summary: a.summary, source: quoted(a) }));

  return {
    options,
    rentSteps,
    abatements,
    id: `upload-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    file: fileName,
    uploaded: true,
    documentType: x.documentType,
    landlord: x.landlord.value ?? "Not stated",
    tenant: x.tenant.value ?? "Unknown tenant",
    street: x.street || x.address.value || "Address not stated",
    suite: x.suite,
    city: x.city,
    zip: x.zip,
    lat: x.latitude,
    lng: x.longitude,
    spaceType: x.spaceType.value ?? "Not stated",
    sqft: x.sqft.value ?? 0,
    annualRent: x.annualRent.value ?? 0,
    rentPerSqft: x.rentPerSqft.value,
    structure: x.structure.value,
    commencement,
    expiration: isoDate(x.expiration.value),
    deposit: x.deposit.value,
    permittedUse: x.permittedUse.value ?? "Not stated",
    structureNote: x.structureNote,
    issues: [...(commencement ? [] : ["No commencement date found."]), ...x.issues],
    sources,
  };
}
