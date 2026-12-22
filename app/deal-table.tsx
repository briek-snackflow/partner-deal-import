import type { Deal } from "@/lib/deals";
import { formatAmount, formatDate } from "@/lib/format";

/** The deals of one partner, as the vendor sees them: with the other partners' names. */
export function DealTable({ deals }: { deals: Deal[] }) {
  return (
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
        {deals.map((deal) => (
          <DealRow key={`${deal.current.customerKey}|${deal.current.dealKey}`} deal={deal} />
        ))}
      </tbody>
    </table>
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
