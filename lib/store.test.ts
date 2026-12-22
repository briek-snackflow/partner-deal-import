// Runs against the Postgres from docker-compose.yml. When it isn't running this
// fails, so a broken database layer can't pass as green. To run only the other
// tests on purpose: SKIP_DB_TESTS=1 npm test
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readRegistrations } from "./csv.ts";
import { pool } from "./db.ts";
import { groupDeals } from "./deals.ts";
import { migrate } from "./migrate.ts";
import { loadRegistrations, saveRegistrations } from "./store.ts";

const skip = process.env.SKIP_DB_TESTS === "1";
if (!skip) {
  await pool.query("select 1").catch((error) => {
    throw new Error("Postgres is not running: docker compose up -d (or SKIP_DB_TESTS=1 npm test)", { cause: error });
  });
}
// Unique names, so the tests never touch rows imported by hand.
const file = (name: string) => `test-${process.pid}-${name}.csv`;
const sample = readFileSync("data/deals.csv", "utf8");

async function rowsOf(sourceFile: string) {
  return (await loadRegistrations()).filter((r) => r.sourceFile === sourceFile);
}

describe("storing registrations", { skip: skip && "SKIP_DB_TESTS=1" }, () => {
  before(() => migrate(pool));

  after(async () => {
    await pool.query("delete from registrations where source_file like $1", [`test-${process.pid}-%`]);
    await pool.end();
  });

  test("migrations that already ran don't run again", async () => {
    assert.deepEqual(await migrate(pool), []);
  });

  test("what comes out of the database is exactly what went in", async () => {
    const name = file("roundtrip");
    const before = readRegistrations(sample, name);
    await saveRegistrations(name, before);
    const loaded = await rowsOf(name);

    const strip = ({ importOrder, ...rest }: (typeof before)[number]) => rest;
    assert.deepEqual(loaded.map(strip), before.map(strip));
    assert.deepEqual(
      loaded.map((r) => r.importOrder),
      [...loaded.map((r) => r.importOrder)].sort((a, b) => a - b),
      "ids follow the lines of the file",
    );
    // Same deals, same winners, same history: compared by line number, since
    // the import order is a database id after loading.
    const outcome = (rows: typeof before) =>
      groupDeals(rows).map((p) => [
        p.partnerName,
        p.deals.map((d) => [d.customerName, d.submissions.map((s) => s.rowNumber), d.claim]),
      ]);
    assert.deepEqual(outcome(loaded), outcome(before));
  });

  test("importing the same file again replaces it instead of doubling it", async () => {
    const name = file("twice");
    await saveRegistrations(name, readRegistrations(sample, name));
    await saveRegistrations(name, readRegistrations(sample, name));
    assert.equal((await rowsOf(name)).length, 18);
  });

  test("a failing import leaves the previous rows untouched", async () => {
    const name = file("rollback");
    const good = readRegistrations(sample, name);
    await saveRegistrations(name, good);

    // Bypass the parser to hit the database constraint halfway through the batch.
    const broken = good.map((r, i) => (i === 9 ? { ...r, currency: "EURO" } : r));
    await assert.rejects(saveRegistrations(name, broken), /currency_check/);
    assert.equal((await rowsOf(name)).length, 18);
  });

  test("the database refuses an imported row without a customer", async () => {
    const name = file("constraint");
    const [row] = readRegistrations(sample, name);
    await assert.rejects(saveRegistrations(name, [{ ...row, customerKey: null }]), /registrations_check/);
  });

  test("amounts keep every digit", async () => {
    const name = file("precision");
    const [row] = readRegistrations(sample, name);
    await saveRegistrations(name, [{ ...row, amount: "123456789012.34" }]);
    assert.equal((await rowsOf(name))[0].amount, "123456789012.34");
  });
});
