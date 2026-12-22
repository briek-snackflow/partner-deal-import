import Link from "next/link";
import { notFound } from "next/navigation";
import { groupDeals } from "@/lib/deals";
import { loadRegistrations } from "@/lib/store";
import { DealTable } from "../../deal-table";

export const dynamic = "force-dynamic";

export default async function PartnerPage({ params }: { params: Promise<{ partner: string }> }) {
  const { partner: partnerKey } = await params;
  const partner = groupDeals(await loadRegistrations()).find((p) => p.partnerKey === decodeURIComponent(partnerKey));
  if (!partner) notFound();

  return (
    <main>
      <p><Link href="/">← All partners</Link></p>
      <h1>
        {partner.partnerName} <span className="muted">{partner.deals.length} deals</span>
      </h1>
      <DealTable deals={partner.deals} />
    </main>
  );
}
