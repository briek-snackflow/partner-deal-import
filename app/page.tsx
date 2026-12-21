import Link from "next/link";
import { groupDeals, type Deal } from "@/lib/deals";
import { formatAmount, formatDate } from "@/lib/format";
import { loadRegistrations } from "@/lib/store";
import { UploadForm } from "./upload-form";

export const dynamic = "force-dynamic";

export default async function Home() {
  const registrations = await loadRegistrations();
  const partners = groupDeals(registrations);
  const rejected = registrations.filter((r) => r.status === "rejected").length;

  if (registrations.length === 0) {
    return (
      <main>
        <h1>Partner deals</h1>
        <p>Nothing imported yet. Upload a CSV, or run <code>npm run import</code>.</p>
        <UploadForm />
      </main>
    );
  }

  return (
    <main>
      <h1>Partner deals</h1>
      <p className="muted">
        {registrations.length} rows read, {rejected} rejected, the rest grouped into{" "}
        {partners.reduce((n, p) => n + p.deals.length, 0)} deals. <Link href="/import">Import report</Link>
      </p>
      <UploadForm />

      {partners.map((partner) => (
        <section key={partner.partnerKey}>
          <h2>
            {partner.partnerName} <span className="muted">{partner.deals.length} deals</span>
          </h2>
          <table>
            <thead>
              <tr>
                <th>Customer</th>
                <th>Deal</th>
                <th className="num">Amount</th>
                <th>Submitted</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {partner.deals.map((deal) => (
                <DealRow key={`${deal.current.customerKey}|${deal.current.dealKey}`} deal={deal} />
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </main>
  );
}

function DealRow({ deal }: { deal: Deal }) {
  const { current } = deal;
  return (
    <tr>
      <td>
        {deal.customerName}
        <div className="muted">
          {current.customerKey?.startsWith("name:") ? "no domain" : current.customerKey}
        </div>
      </td>
      <td>{current.dealName ?? <em>no name</em>}</td>
      <td className="num">{formatAmount(current.amount, current.currency)}</td>
      <td>{formatDate(current.submittedAt)}</td>
      <td>
        {deal.alsoRegisteredBy.map((other) => (
          <div key={other.partnerName} className="conflict">
            Also registered by {other.partnerName} ({formatDate(other.firstSubmittedAt)})
          </div>
        ))}
        {deal.firstRegisteredBy.length > 0 && (
          <div className="conflict">
            {deal.firstRegisteredBy.length > 1 ? "Same day: " : "First: "}
            {deal.firstRegisteredBy.join(", ")}
          </div>
        )}
        {current.problems.map((problem) => (
          <div key={problem} className="warning">{problem}</div>
        ))}
        {deal.submissions.length > 1 && (
          <details>
            <summary>{deal.submissions.length} submissions, latest counts</summary>
            <ul>
              {deal.submissions.map((s) => (
                <li key={`${s.sourceFile}:${s.rowNumber}`}>
                  {s.sourceFile} line {s.rowNumber}: {s.raw.company} · {s.raw.deal_name} · {s.raw.amount || "–"} {s.raw.currency} ·{" "}
                  {s.raw.submitted_at}
                </li>
              ))}
            </ul>
          </details>
        )}
      </td>
    </tr>
  );
}
