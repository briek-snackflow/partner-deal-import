import Link from "next/link";
import { loadRegistrations } from "@/lib/store";

export const dynamic = "force-dynamic";

// jsonb doesn't keep key order, so show the columns in the order of the CSV.
const COLUMNS = ["partner", "company", "domain", "contact_email", "deal_name", "amount", "currency", "submitted_at"];

export default async function ImportReport() {
  const registrations = await loadRegistrations();
  const flagged = registrations.filter((r) => r.problems.length > 0);

  return (
    <main>
      <p><Link href="/">← Partner deals</Link></p>
      <h1>Import report</h1>
      <p className="muted">
        Rejected rows are not in the deal list. Rows with warnings are, but someone should check them.
      </p>
      <table>
        <thead>
          <tr>
            <th>Line</th>
            <th>Status</th>
            <th>Row as it was in the file</th>
            <th>Problems</th>
          </tr>
        </thead>
        <tbody>
          {flagged.map((r) => (
            <tr key={r.rowNumber}>
              <td>{r.rowNumber}</td>
              <td className={r.status === "rejected" ? "conflict" : "warning"}>{r.status}</td>
              <td><code>{COLUMNS.map((c) => r.raw[c] ?? "").join(" | ")}</code></td>
              <td>{r.problems.map((p) => <div key={p}>{p}</div>)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
