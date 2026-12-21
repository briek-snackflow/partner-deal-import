import Link from "next/link";
import { COLUMNS } from "@/lib/csv";
import { loadRegistrations } from "@/lib/store";

export const dynamic = "force-dynamic";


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
            <th>File, line</th>
            <th>Status</th>
            <th>Row as it was in the file</th>
            <th>Problems</th>
          </tr>
        </thead>
        <tbody>
          {flagged.map((r) => (
            <tr key={`${r.sourceFile}:${r.rowNumber}`}>
              <td>{r.sourceFile}, {r.rowNumber}</td>
              <td className={r.status === "rejected" ? "conflict" : "warning"}>{r.status}</td>
              {/* jsonb doesn't keep key order, so use the column order of the CSV. */}
              <td><code>{COLUMNS.map((c) => r.raw[c] ?? "").join(" | ")}</code></td>
              <td>{r.problems.map((p) => <div key={p}>{p}</div>)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
