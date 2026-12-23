// Runs against the Postgres from docker-compose.yml. When it isn't running this
// fails, so a broken database layer can't pass as green. To run only the other
// tests on purpose: SKIP_DB_TESTS=1 npm test
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readRegistrations } from "./csv.ts";
import { pool, unreachable } from "./db.ts";
import { groupDeals } from "./deals.ts";
import { migrate } from "./migrate.ts";
import { loadRegistrations, partnerForToken, partnerLinks, saveRegistrations } from "./store.ts";

const skip = process.env.SKIP_DB_TESTS === "1";
if (!skip) {
  await pool.query("select 1").catch((error) => {
    throw new Error(`${unreachable(error) ?? "Postgres is not usable."} (Or only the other tests: SKIP_DB_TESTS=1 npm test)`, { cause: error });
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
    await pool.query("delete from partner_links where partner_key like $1", [`test-${process.pid}-%`]);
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

  test("each partner gets its own random link, and keeps it", async () => {
    const keys = [`test-${process.pid}-lumen`, `test-${process.pid}-fjord`];
    const first = await partnerLinks(keys);
    assert.equal(first.size, 2);
    const [lumen, fjord] = keys.map((k) => first.get(k)!);
    assert.match(lumen, /^[A-Za-z0-9_-]{32}$/);
    assert.notEqual(lumen, fjord);
    assert.deepEqual(await partnerLinks(keys), first, "asking again gives the same links");
  });

  test("a link opens its own partner, anything else opens nothing", async () => {
    const key = `test-${process.pid}-redwood`;
    const token = (await partnerLinks([key])).get(key)!;
    assert.equal(await partnerForToken(token), key);
    assert.equal(await partnerForToken(token.slice(0, -1) + (token.endsWith("A") ? "B" : "A")), null);
    assert.equal(await partnerForToken("redwood advisory"), null);
    assert.equal(await partnerForToken("' or 1=1 --"), null);
  });

  test("importing the same file again replaces it instead of doubling it", async () => {
    const name = file("twice");
    await saveRegistrations(name, readRegistrations(sample, name));
    await saveRegistrations(name, readRegistrations(sample, name));
    assert.equal((await rowsOf(name)).length, 18);
  });

  test("the same file uploaded twice at once ends up there once", async () => {
    const name = file("twice-at-once");
    const registrations = readRegistrations(sample, name);
    await Promise.all([1, 2, 3].map(() => saveRegistrations(name, registrations)));
    assert.equal((await rowsOf(name)).length, registrations.length);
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
