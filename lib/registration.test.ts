import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { toRegistration, type RawRow } from "./registration.ts";

const row = (fields: Partial<RawRow>): RawRow => ({
  partner: "Lumen", company: "Acme", domain: "acme.example", contact_email: "a@acme.example",
  deal_name: "Deal", amount: "100", currency: "EUR", submitted_at: "2026-11-01",
  ...fields,
});
const read = (fields: Partial<RawRow>) => toRegistration(row(fields), "test.csv", 2);

describe("when a row is rejected", () => {
  test("a complete row is imported without problems", () => {
    const r = read({});
    assert.equal(r.status, "imported");
    assert.deepEqual(r.problems, []);
  });

  test("no partner, also when it's only spaces", () => {
    for (const partner of ["", "   "]) {
      assert.equal(read({ partner }).status, "rejected", JSON.stringify(partner));
      assert.equal(read({ partner }).problems[0], "partner is missing");
    }
  });

  test("no way to tell who the customer is", () => {
    const r = read({ company: "", domain: "", contact_email: "" });
    assert.equal(r.status, "rejected");
    assert.equal(r.problems[0], "customer is missing (no domain, email or company)");
  });

  test("everything else is a warning, the row still counts", () => {
    const r = read({ domain: "N/A", contact_email: "x", deal_name: "", amount: "", currency: "", submitted_at: "" });
    assert.equal(r.status, "imported");
    assert.equal(r.customerKey, "name:acme");
    assert.equal(r.problems.length, 6);
  });
});

describe("who the customer is", () => {
  test("domain first", () => {
    assert.equal(read({ contact_email: "a@other.example" }).customerKey, "acme.example");
  });

  test("then the email's domain", () => {
    assert.equal(read({ domain: "" }).customerKey, "acme.example");
  });

  test("not a personal mail provider, then the company name", () => {
    assert.equal(read({ domain: "", contact_email: "jan@gmail.com" }).customerKey, "name:acme");
  });

  test("a junk domain falls through to the email", () => {
    const r = read({ domain: "-" });
    assert.equal(r.customerKey, "acme.example");
    assert.deepEqual(r.problems, ['domain "-" is not a domain, ignored', "no usable domain, used the email domain"]);
  });
});

test("the raw row is kept exactly as it was", () => {
  const raw = row({ company: "  halvern logistics ", amount: "12,000.00" });
  const r = toRegistration(raw, "test.csv", 2);
  assert.equal(r.raw, raw);
  assert.equal(r.company, "halvern logistics");
  assert.equal(r.amount, "12000.00");
});
