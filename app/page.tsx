import Link from "next/link";
import { groupDeals, type Claim, type Deal } from "@/lib/deals";
import { loadRegistrations, partnerLinks } from "@/lib/store";
import { UploadForm } from "./upload-form";

export const dynamic = "force-dynamic";

export default async function Home() {
  const registrations = await loadRegistrations();
  const partners = groupDeals(registrations);
  const rejected = registrations.filter((r) => r.status === "rejected").length;
  const totalDeals = partners.reduce((n, p) => n + p.deals.length, 0);
  const links = await partnerLinks(partners.map((p) => p.partnerKey));

  return (
    <main>
      <h1>Partner deals</h1>
      {registrations.length === 0 ? (
        <p>Nothing imported yet. Upload a CSV, or run <code>npm run import</code>.</p>
      ) : (
        <p className="muted">
          {registrations.length.toLocaleString("en-GB")} rows read, {rejected} rejected, the rest grouped into{" "}
          {totalDeals.toLocaleString("en-GB")} deals. <Link href="/import">Import report</Link>
        </p>
      )}
      <UploadForm />

      {partners.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Partner</th>
              <th className="num">Deals</th>
              <th className="num">Submissions</th>
              <th className="num">Kept</th>
              <th className="num">Lost</th>
              <th className="num">Needs a decision</th>
              <th className="num">Deals with a warning</th>
              <th>Partner link</th>
            </tr>
          </thead>
          <tbody>
            {partners.map((p) => (
              <tr key={p.partnerKey}>
                <td>
                  <Link href={`/partners/${encodeURIComponent(p.partnerKey)}`}>{p.partnerName}</Link>
                </td>
                <td className="num">{p.deals.length}</td>
                <td className="num">{p.deals.reduce((n, d) => n + d.submissions.length, 0)}</td>
                <td className="num">{count(p.deals, "kept")}</td>
                <td className="num">{count(p.deals, "lost")}</td>
                <td className="num">{count(p.deals, "same day") + count(p.deals, "no date")}</td>
                <td className="num">{p.deals.filter((d) => d.current.problems.length > 0).length}</td>
                <td>{links.has(p.partnerKey) && <Link href={`/p/${links.get(p.partnerKey)}`}>their page</Link>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}

const count = (deals: Deal[], outcome: Claim["outcome"]) => deals.filter((d) => d.claim.outcome === outcome).length;
