import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { groupDeals } from "@/lib/deals";
import { formatAmount, formatDate } from "@/lib/format";
import { partnerView, type PartnerStatus } from "@/lib/partner-view";
import { loadRegistrations, partnerForToken } from "@/lib/store";

export const dynamic = "force-dynamic";

// The link is the key: keep it out of search engines and out of other sites' logs.
export const metadata: Metadata = {
  title: "Your deals",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

const LABEL: Record<PartnerStatus, string> = {
  kept: "Kept",
  lost: "Lost to another partner",
  "needs a decision": "Needs a decision",
};

export default async function PartnerLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const partnerKey = await partnerForToken((await params).token);
  if (!partnerKey) notFound();

  // Claims depend on every partner's rows, so group them all, then show only this partner.
  const partner = groupDeals(await loadRegistrations()).find((p) => p.partnerKey === partnerKey);
  const deals = partner?.deals.map(partnerView) ?? [];
  const count = (status: PartnerStatus) => deals.filter((d) => d.status === status).length;

  return (
    <main>
      <h1>{partner?.partnerName ?? "Your deals"}</h1>
      <p className="muted">
        {deals.length} deals: {count("kept")} kept, {count("lost")} lost to another partner,{" "}
        {count("needs a decision")} need a decision.
      </p>
      <p className="muted">
        The first partner to submit a deal keeps it. A deal is the same customer and the same deal name.
        When another partner submitted it on the same day, the vendor decides.
      </p>
      <table>
        <thead>
          <tr>
            <th>Customer</th>
            <th>Deal</th>
            <th className="num">Amount</th>
            <th>Submitted</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {deals.map((d, i) => (
            <tr key={i}>
              <td>
                {d.customer}
                <div className="muted">{d.domain ?? "no domain"}</div>
              </td>
              <td>{d.dealName ?? <em>no name</em>}</td>
              <td className="num">{formatAmount(d.amount, d.currency)}</td>
              <td>{formatDate(d.submittedAt)}</td>
              <td className={{ kept: "ok", lost: "conflict", "needs a decision": "warning" }[d.status]}>{LABEL[d.status]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
