import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { decodeCsv, readRegistrations } from "../lib/csv.ts";
import { pool, unreachable } from "../lib/db.ts";
import { migrate } from "../lib/migrate.ts";
import { saveRegistrations } from "../lib/store.ts";

const file = process.argv[2] ?? "data/deals.csv";

let registrations;
try {
  registrations = readRegistrations(decodeCsv(readFileSync(file)), basename(file));
} catch (error) {
  console.error(`${file} was not imported. ${(error as Error).message}`);
  process.exit(1);
}
try {
  await migrate(pool);
  await saveRegistrations(basename(file), registrations);
} catch (error) {
  console.error(`${file} was not imported. ${unreachable(error) ?? ""}`);
  if (!unreachable(error)) console.error(error);
  await pool.end();
  process.exit(1);
}

const rejected = registrations.filter((r) => r.status === "rejected");
const withWarnings = registrations.filter((r) => r.status === "imported" && r.problems.length);
console.log(`${basename(file)}: ${registrations.length} rows read`);
console.log(`  imported:      ${registrations.length - rejected.length} (${withWarnings.length} with warnings)`);
console.log(`  rejected:      ${rejected.length}`);
for (const r of rejected) console.log(`    line ${r.rowNumber}: ${r.problems.join(", ")}`);

await pool.end();
