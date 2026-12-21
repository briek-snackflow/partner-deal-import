import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readRegistrations } from "./csv.ts";
import { groupDeals } from "./deals.ts";

/** Builds a CSV with the expected header from short rows, for scenario tests. */
function csv(...rows: string[]): string {
  return "partner,company,domain,contact_email,deal_name,amount,currency,submitted_at\n" + rows.join("\n") + "\n";
}

// Runs on the real sample file and checks the result I worked out by hand (see README).
const registrations = readRegistrations(readFileSync("data/deals.csv", "utf8"), "deals.csv");
const partners = groupDeals(registrations);
const partner = (name: string) => partners.find((p) => p.partnerName === name)!;
const deal = (partnerName: string, company: string) =>
  partner(partnerName).deals.find((d) => d.customerName.startsWith(company))!;

test("every row is read, also the tricky ones", () => {
  assert.equal(registrations.length, 18);
  assert.equal(registrations.find((r) => r.rowNumber === 8)!.company, "Orrin, Vale & Co");
  assert.equal(registrations.find((r) => r.rowNumber === 19)!.dealName, "Upgrade <Q1 2027>");
});

test("expected number of deals per partner", () => {
  const counts = Object.fromEntries(partners.map((p) => [p.partnerName, p.deals.length]));
  assert.deepEqual(counts, {
    "Castellan Group": 4,
    "Fjord Digital": 4,
    "Lumen Consulting": 3,
    "Redwood Advisory": 4,
  });
});

test("a row without a partner is rejected", () => {
  const rejected = registrations.filter((r) => r.status === "rejected");
  assert.equal(rejected.length, 1);
  assert.equal(rejected[0].company, "Wexcombe Energy");
  assert.deepEqual(rejected[0].problems, ["partner is missing"]);
});

test("the same deal written twice is one deal", () => {
  const halvern = deal("Lumen Consulting", "Halvern");
  assert.equal(halvern.submissions.length, 2);
  // The latest row says "halvern logistics ", the screen shows the common spelling.
  assert.equal(halvern.customerName, "Halvern Logistics");
});

test("a resubmitted deal shows the latest amount and keeps the history", () => {
  const brightmoor = deal("Fjord Digital", "Brightmoor");
  assert.equal(brightmoor.current.amount, "9500.00");
  assert.deepEqual(brightmoor.submissions.map((s) => s.amount), ["9500.00", "8500.50"]);
});

test("two deals at the same customer stay two deals", () => {
  const tessaly = partner("Redwood Advisory").deals.filter((d) => d.current.customerKey === "tessaly.example");
  assert.equal(tessaly.length, 2);
});

test("a customer registered by two partners is marked on both sides", () => {
  assert.deepEqual(deal("Lumen Consulting", "Halvern").alsoRegisteredBy.map((o) => o.partnerName), ["Fjord Digital"]);
  assert.deepEqual(deal("Fjord Digital", "Halvern").alsoRegisteredBy.map((o) => o.partnerName), ["Lumen Consulting"]);
  assert.deepEqual(deal("Redwood Advisory", "Pinecrest").alsoRegisteredBy.map((o) => o.partnerName), ["Lumen Consulting"]);
  assert.deepEqual(deal("Castellan Group", "Quillon").alsoRegisteredBy, []);
});

test("bad values are kept as warnings, not as reasons to drop the deal", () => {
  const dunmore = deal("Redwood Advisory", "Dunmore");
  assert.equal(dunmore.current.submittedAt, null);
  assert.equal(dunmore.current.problems.length, 3); // email, amount 0, date
});

test("a file that can't be a deal export is refused before anything is stored", () => {
  assert.throws(() => readRegistrations("name,price\nfoo,1\n", "x.csv"), /Missing columns: partner, company/);
  assert.throws(() => readRegistrations("name,price\n", "x.csv"), /Missing columns/, "header only, wrong columns");
  assert.throws(() => readRegistrations(csv(), "x.csv"), /header but no rows/, "right header, no rows");
  assert.throws(() => readRegistrations("", "x.csv"), /empty/);
});

test("extra columns and spaces around column names are fine", () => {
  const rows = readRegistrations(
    " partner , company,domain,contact_email,deal_name,amount,currency,submitted_at,notes\n" +
      "Lumen,Acme,acme.example,a@acme.example,Deal,1,EUR,2026-11-01,call back\n",
    "extra.csv",
  );
  assert.equal(rows[0].partnerName, "Lumen");
  assert.equal(rows[0].status, "imported");
});

test("a later file updates a deal from an earlier file", () => {
  const update = readRegistrations(
    "partner,company,domain,contact_email,deal_name,amount,currency,submitted_at\n" +
      "Fjord Digital,Brightmoor Health,brightmoor.example,tom.okafor@brightmoor.example,Patient portal pilot,11000,USD,2026-11-20\n",
    "update.csv",
  );
  const brightmoor = groupDeals([...registrations, ...update])
    .find((p) => p.partnerName === "Fjord Digital")!
    .deals.find((d) => d.customerName === "Brightmoor Health")!;
  assert.equal(brightmoor.current.amount, "11000.00");
  assert.equal(brightmoor.submissions.length, 3);
});


test("two companies using gmail are not the same customer", () => {
  const rows = readRegistrations(
    csv(
      "Partner A,Bakery One,,jan@gmail.com,Ovens,1000,EUR,2026-11-01",
      "Partner B,Garage Two,,piet@gmail.com,Lifts,2000,EUR,2026-11-02",
    ),
    "gmail.csv",
  );
  const deals = groupDeals(rows).flatMap((p) => p.deals);
  assert.deepEqual(deals.map((d) => d.customerName).sort(), ["Bakery One", "Garage Two"]);
  assert.ok(deals.every((d) => d.alsoRegisteredBy.length === 0), "no conflict between them");
  assert.match(rows[0].problems.join(), /gmail.com is a personal mail provider/);
});

test("a row without a domain is linked to its company's domain", () => {
  const rows = readRegistrations(
    csv(
      "Lumen,Halvern Logistics,halvern.example,,Fleet tracking,12000,EUR,2026-11-01",
      "Lumen,Halvern Logistics BV,,,Fleet tracking,13000,EUR,2026-11-02",
    ),
    "link.csv",
  );
  const [deal] = groupDeals(rows)[0].deals;
  assert.equal(groupDeals(rows)[0].deals.length, 1);
  assert.equal(deal.current.amount, "13000.00");
  assert.equal(deal.current.customerKey, "halvern.example");
  assert.match(deal.current.problems.join(), /linked to halvern.example by company name/);
});

test("a name that points to two domains is not linked", () => {
  const rows = readRegistrations(
    csv(
      "Lumen,Acme,acme.example,,Deal,1,EUR,2026-11-01",
      "Fjord,Acme,acme-other.example,,Deal,1,EUR,2026-11-01",
      "Lumen,Acme,,,Deal,1,EUR,2026-11-02",
    ),
    "ambiguous.csv",
  );
  const lumen = groupDeals(rows).find((p) => p.partnerName === "Lumen")!;
  assert.deepEqual(lumen.deals.map((d) => d.current.customerKey).sort(), ["acme.example", "name:acme"]);
});
