// "How it works" tab: what the app does and step-by-step instructions, in plain language.
import { asOfLabel } from "./status";
import { URGENCY, type Urgency } from "./terms";
import { STATUS, type StatusKey } from "./status";

export default function Guide({ onOpenDashboard, onAddLease }: { onOpenDashboard: () => void; onAddLease: () => void }) {
  return (
    <div className="guide">
      <div className="guide-inner">
        <header className="guide-hero">
          <h1>A lease portfolio you can check, not just read</h1>
          <p>
            This dashboard turns lease PDFs into a map, a rent roll and a list of deadlines. Every number links back to the exact sentence in the
            lease it came from, so you can see where it came from and confirm it in seconds.
          </p>
          <div className="guide-cta">
            <button className="btn-solid" onClick={onOpenDashboard}>
              Open the dashboard →
            </button>
            <button className="btn-outline" onClick={onAddLease}>
              + Add a lease PDF
            </button>
          </div>
        </header>

        <section className="guide-cards">
          <Card icon="⚑" title="Never miss a notice date">
            Renewal and termination options usually need written notice months before the lease ends. Miss that date and the option is usually
            lost. The app works out each deadline and warns you early.
          </Card>
          <Card icon="✓" title="Every term traced to its source">
            Each value is matched against the PDF text. A term passes only if its quote is really in the document <em>and</em> contains the value
            shown. You can mark terms reviewed.
          </Card>
          <Card icon="⤓" title="Ready for Excel and your calendar">
            Export a rent roll, a 5-year forward rent roll and lease abstracts as CSV, plus a calendar file with reminders before each deadline.
          </Card>
        </section>

        <Section n="1" title="Quick start">
          <ol className="steps-list">
            <li>
              <strong>Look at the summary.</strong> The left sidebar shows the portfolio's key numbers. Red tiles need action now.
            </li>
            <li>
              <strong>Check the critical dates list</strong> for anything due in the next 12 months. Click an item to open the lease with that clause
              highlighted.
            </li>
            <li>
              <strong>Hover a dot on the map</strong> for a quick summary. <strong>Click it</strong> (or a row in the list) to open the full lease.
            </li>
            <li>
              <strong>Click any term</strong> in the lease panel to see the PDF with the source text highlighted. If it's right, press{" "}
              <em>Mark reviewed</em>. If it's wrong, press <em>Flag as wrong</em>.
            </li>
            <li>
              <strong>Export</strong> what you need (top right) or <strong>add a lease</strong> by dropping a PDF anywhere on the page.
            </li>
          </ol>
        </Section>

        <Section n="2" title="The summary tiles">
          <table className="guide-table">
            <tbody>
              <Row term="In-force base rent">Yearly base rent from leases that are signed and not expired, using today's rent step.</Row>
              <Row term="Option notice deadlines">
                Days until the next renewal or termination notice is due, or how many deadlines have already passed.
              </Row>
              <Row term="Expiring ≤ 12 mo">In-force rent on leases that end within a year, and its share of the total.</Row>
              <Row term="WALT">
                Weighted average lease term: the average years left on in-force leases, with bigger rents counting more.
              </Row>
              <Row term="Expired / no end date">Rent on leases past their end date or with no agreed end date. Left out of the totals above.</Row>
              <Row term="Unsigned documents">Rent on drafts or unsigned amendments.</Row>
            </tbody>
          </table>
          <p className="guide-note">
            Below the tiles: the critical dates list, base rent per sq ft by sector (office, retail, industrial), rent by expiration year, contracted
            rent for the next 5 years, and the searchable lease list. Click a bar in the expiration chart to filter the list to those leases.
          </p>
        </Section>

        <Section n="3" title="The map">
          <div className="guide-two">
            <div>
              <h4>Dots</h4>
              <ul>
                <li>
                  <strong>Size</strong> = annual base rent.
                </li>
                <li>
                  <strong>Dashed ring</strong> = the document isn't signed.
                </li>
                <li>
                  <strong>Color</strong>: switch between <em>Status</em> and <em>Notice deadlines</em> (top right).
                </li>
              </ul>
              <div className="guide-legend">
                {(Object.keys(STATUS) as StatusKey[]).map((k) => (
                  <span key={k}>
                    <i style={{ background: STATUS[k].color }} /> {STATUS[k].label}
                  </span>
                ))}
              </div>
              <div className="guide-legend">
                {(Object.keys(URGENCY) as Urgency[]).map((k) => (
                  <span key={k}>
                    <i style={{ background: URGENCY[k].color }} /> {URGENCY[k].label}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <h4>Moving around</h4>
              <ul>
                <li>
                  <strong>Portfolio</strong> frames your leases. <strong>United States</strong> shows the whole country.
                </li>
                <li>
                  <strong>State dropdown</strong>: pick a state to zoom to it and dim the rest. The number in brackets is how many leases are there.
                  Choose <em>All states</em> or × to clear.
                </li>
                <li>When zoomed out, you can also click a state on the map.</li>
                <li>Scroll or use + / − to zoom. Hovering a dot never moves the map.</li>
              </ul>
            </div>
          </div>
        </Section>

        <Section n="4" title="Reading a lease">
          <ul>
            <li>
              <strong>Needs attention</strong>: expired or expiring terms, passed or upcoming notice deadlines, unsigned documents, and failed
              checks.
            </li>
            <li>
              <strong>Options & notice deadlines</strong>: each renewal, termination or expansion right, the last day to give notice, and how that
              date was worked out (for example "9 months before Dec 31, 2028").
            </li>
            <li>
              <strong>Rent schedule</strong>: every rent step and free-rent period. The step in effect today is marked <em>now</em>.
            </li>
            <li>
              <strong>Consistency checks</strong>: the arithmetic a lease administrator would do by hand, such as rent per sq ft × area = annual rent, and
              rent steps with no gaps.
            </li>
            <li>
              <strong>Rent vs peers</strong>: this lease's rent per sq ft compared with other in-force leases in the same sector.
            </li>
          </ul>
        </Section>

        <Section n="5" title="Checking the AI's work">
          <table className="guide-table marks">
            <tbody>
              <Mark cls="ok" sym="✓">Quote found in the PDF and it contains the value. Not yet reviewed by a person.</Mark>
              <Mark cls="reviewed" sym="✓">You reviewed it (the date is saved).</Mark>
              <Mark cls="warn mismatch" sym="≠">The quote is in the PDF but doesn't contain the value shown. Check it.</Mark>
              <Mark cls="warn" sym="!">The quote couldn't be found in the PDF, or there's no source. Check it by hand.</Mark>
              <Mark cls="flag" sym="⚑">You flagged it as wrong.</Mark>
            </tbody>
          </table>
          <p className="guide-note">
            A ✓ shows where a value came from. It isn't a legal review. Amendments, side letters and exhibits can change terms, so review key
            terms against the full lease file.
          </p>
        </Section>

        <Section n="6" title="Adding your own leases">
          <ol className="steps-list">
            <li>
              Click <strong>⚙</strong> (top right) and paste your Anthropic API key. It's stored only in this browser and sent only to Anthropic.
            </li>
            <li>
              Drag a lease PDF onto the page, or click <strong>+ Add lease</strong>.
            </li>
            <li>
              Claude reads it and returns each term with a supporting quote: parties, address, area, rent, dates, deposit, use, options and notice
              periods, rent steps and free rent. The app then checks every quote against the PDF and adds a dot to the map.
            </li>
            <li>Open the new lease, review anything without a ✓, and mark terms reviewed as you go.</li>
          </ol>
          <p className="guide-note">Uploaded leases and their PDFs stay in this browser. Remove one from the bottom of its lease panel.</p>
        </Section>

        <Section n="7" title="Exports">
          <table className="guide-table">
            <tbody>
              <Row term="Rent roll (CSV)">One row per lease: current rent, $/sf, dates, next notice deadline, issues and review status.</Row>
              <Row term="Critical dates (.ics)">
                Notice deadlines, rent steps, free-rent end dates and expirations for Outlook, Google or Apple Calendar, with reminders 90 and 30 days
                before notice deadlines.
              </Row>
              <Row term="Forward rent roll (CSV)">Contracted rent per lease for each of the next 5 years. Assumes no renewals.</Row>
              <Row term="Lease abstracts (CSV)">Every term with its exact quote, page, check result and your review.</Row>
            </tbody>
          </table>
        </Section>

        <Section n="8" title="About the data">
          <ul>
            <li>
              <strong>10 class sample leases</strong> (Yale SOM MGT 409). They're fictional one-page summaries with no options or rent steps, so those
              sections say so.
            </li>
            <li>
              <strong>3 demo leases</strong>, marked <em>Demo</em>, were made to show options, notice deadlines, rent steps and free rent. They're
              fictional too.
            </li>
            <li>
              Dates are calculated as of today ({asOfLabel()}). Map locations are approximate. Reviews are saved in this browser only.
            </li>
          </ul>
        </Section>

        <Section n="9" title="Glossary">
          <dl className="glossary">
            <dt>Base rent</dt>
            <dd>The fixed rent, before taxes, insurance and shared costs.</dd>
            <dt>NNN / Gross / Modified Gross</dt>
            <dd>Who pays the building's taxes, insurance and maintenance: the tenant (NNN), the landlord (Gross), or a split.</dd>
            <dt>CAM</dt>
            <dd>Common area maintenance: shared building costs billed to tenants.</dd>
            <dt>Notice deadline</dt>
            <dd>The last day a tenant can tell the landlord it will use an option. Missing it usually loses the option.</dd>
            <dt>Holdover</dt>
            <dd>A tenant staying after the lease ends, often at 150–200% of the last rent.</dd>
            <dt>Rent step / abatement</dt>
            <dd>A scheduled rent increase / a free-rent period.</dd>
            <dt>WALT</dt>
            <dd>Weighted average lease term remaining.</dd>
            <dt>Rent roll</dt>
            <dd>The list of tenants with their rents and key dates, used by owners and lenders.</dd>
          </dl>
        </Section>
      </div>
    </div>
  );
}

function Section({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <section className="guide-section">
      <h2>
        <span className="guide-n">{n}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Card({ icon, title, children }: { icon: string; title: string; children: React.ReactNode }) {
  return (
    <div className="guide-card">
      <span className="guide-icon">{icon}</span>
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}

function Row({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <tr>
      <th>{term}</th>
      <td>{children}</td>
    </tr>
  );
}

function Mark({ cls, sym, children }: { cls: string; sym: string; children: React.ReactNode }) {
  return (
    <tr>
      <th>
        <span className={`ck ${cls}`}>{sym}</span>
      </th>
      <td>{children}</td>
    </tr>
  );
}
