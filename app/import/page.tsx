import Link from "next/link";
import { COLUMNS } from "@/lib/csv";
import { loadRegistrations } from "@/lib/store";
import type { Registration } from "@/lib/registration";

export const dynamic = "force-dynamic";

/** Enough to see what kind of problems there are without a page of megabytes. */
const MAX_WARNING_ROWS = 200;

/** "date \"05/11/2026\" read as day/month" -> "date \"…\" read as day/month", to count by kind. */
const kindOf = (problem: string) => problem.replace(/"[^"]*"/g, '"…"');

export default async function ImportReport() {
  const registrations = await loadRegistrations();
  const rejected = registrations.filter((r) => r.status === "rejected");
  const warned = registrations.filter((r) => r.status === "imported" && r.problems.length > 0);

  const counts = new Map<string, number>();
  for (const r of registrations) for (const p of r.problems) counts.set(kindOf(p), (counts.get(kindOf(p)) ?? 0) + 1);

  return (
    <main>
      <p><Link href="/">← Partner deals</Link></p>
      <h1>Import report</h1>
      <p className="muted">
        Rejected rows are not in the deal list. Rows with warnings are, but someone should check them.
      </p>

      <h2>Problems by kind</h2>
      <table>
        <tbody>
          {[...counts].sort((a, b) => b[1] - a[1]).map(([kind, count]) => (
            <tr key={kind}>
              <td>{kind}</td>
              <td className="num">{count.toLocaleString("en-GB")}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Rejected <span className="muted">{rejected.length}</span></h2>
      <RowTable rows={rejected} />

      <h2>
        With warnings{" "}
        <span className="muted">
          {warned.length > MAX_WARNING_ROWS
            ? `first ${MAX_WARNING_ROWS} of ${warned.length.toLocaleString("en-GB")}`
            : warned.length}
        </span>
      </h2>
      <RowTable rows={warned.slice(0, MAX_WARNING_ROWS)} />
    </main>
  );
}

function RowTable({ rows }: { rows: Registration[] }) {
  if (rows.length === 0) return <p className="muted">None.</p>;
  return (
    <table>
      <thead>
        <tr>
          <th>File, line</th>
          <th>Row as it was in the file</th>
          <th>Problems</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={`${r.sourceFile}:${r.rowNumber}`}>
            <td>{r.sourceFile}, {r.rowNumber}</td>
            {/* jsonb doesn't keep key order, so use the column order of the CSV. */}
            <td><code>{COLUMNS.map((c) => r.raw[c] ?? "").join(" | ")}</code></td>
            <td>{r.problems.map((p) => <div key={p}>{p}</div>)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
