// Times each step of an import and of building the page data, on a real file.
// Usage: npm run measure -- [file.csv]   (needs Postgres running)
import { readFileSync, statSync } from "node:fs";
import { basename } from "node:path";
import { performance } from "node:perf_hooks";
import { readRegistrations } from "../lib/csv.ts";
import { pool } from "../lib/db.ts";
import { groupDeals } from "../lib/deals.ts";
import { loadRegistrations, saveRegistrations } from "../lib/store.ts";

const file = process.argv[2] ?? "data/deals-full-export.csv";

async function timed<T>(label: string, step: () => T | Promise<T>): Promise<T> {
  const start = performance.now();
  const result = await step();
  console.log(`  ${label.padEnd(28)} ${Math.round(performance.now() - start).toString().padStart(6)} ms`);
  return result;
}

console.log(`${basename(file)}: ${(statSync(file).size / 1024 / 1024).toFixed(1)} MB`);
const text = readFileSync(file, "utf8");
const rows = await timed("read and clean (CSV)", () => readRegistrations(text, basename(file)));
await timed("save (one transaction)", () => saveRegistrations(basename(file), rows));
const loaded = await timed("load all rows", () => loadRegistrations());
const partners = await timed("group into deals", () => groupDeals(loaded));
console.log(`  ${loaded.length} rows in the database, ${partners.reduce((n, p) => n + p.deals.length, 0)} deals`);
console.log(`  heap used ${Math.round(process.memoryUsage().heapUsed / 1024 / 1024)} MB`);
await pool.end();
