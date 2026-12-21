import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanText, domainKey, emailDomain, parseAmount, parseCurrency, parseDate, textKey } from "./normalize.ts";

test("names compare without case or extra spaces", () => {
  assert.equal(textKey("Fjord digital"), textKey("Fjord Digital"));
  assert.equal(textKey("halvern logistics "), "halvern logistics");
  assert.equal(cleanText("  O'Dwyer  &  Sons "), "O'Dwyer & Sons");
  assert.equal(cleanText("   "), null);
});

test("every way of writing a domain gives the same key", () => {
  for (const d of ["halvern.example", "www.halvern.example", "https://halvern.example/", "HALVERN.EXAMPLE"]) {
    assert.equal(domainKey(d), "halvern.example", d);
  }
  assert.equal(domainKey(""), null);
});

test("email domain is used when the domain is missing", () => {
  assert.equal(emailDomain("maria.conti@tessaly.example"), "tessaly.example");
  assert.equal(emailDomain("not-an-email"), null);
});

test("amounts in US and European notation", () => {
  assert.deepEqual(parseAmount("12000"), { value: "12000.00" });
  assert.deepEqual(parseAmount("12,000.00"), { value: "12000.00" });
  assert.deepEqual(parseAmount("8.500,00"), { value: "8500.00" });
  assert.deepEqual(parseAmount("8500.50"), { value: "8500.50" });
  assert.deepEqual(parseAmount("8.500"), { value: "8500.00" });
  assert.deepEqual(parseAmount("12,5"), { value: "12.50" });
});

test("suspicious amounts get a warning", () => {
  assert.equal(parseAmount("").value, null);
  assert.equal(parseAmount("").problem, "amount is missing");
  assert.deepEqual(parseAmount("0"), { value: "0.00", problem: "amount is 0" });
  assert.equal(parseAmount("lots").value, null);
});

test("currency must be a 3-letter code, never guessed", () => {
  assert.deepEqual(parseCurrency(" usd"), { value: "USD" });
  assert.deepEqual(parseCurrency(""), { value: null, problem: "currency is missing" });
});

const iso = (r: ReturnType<typeof parseDate>) => r.value?.toISOString();

test("all date formats in the file", () => {
  assert.equal(iso(parseDate("2026-11-03")), "2026-11-03T00:00:00.000Z");
  assert.equal(iso(parseDate("2026-11-04T09:15:00Z")), "2026-11-04T09:15:00.000Z");
  assert.equal(iso(parseDate("Nov 6, 2026")), "2026-11-06T00:00:00.000Z");
  assert.equal(iso(parseDate("25/11/2026")), "2026-11-25T00:00:00.000Z");
});

test("slash dates are day/month, with a warning when it could be either", () => {
  const r = parseDate("05/11/2026");
  assert.equal(iso(r), "2026-11-05T00:00:00.000Z");
  assert.match(r.problem!, /read as day\/month/);
  assert.equal(parseDate("25/11/2026").problem, undefined);
});

test("dates that don't exist are empty with a warning", () => {
  assert.equal(parseDate("2026-13-01").value, null);
  assert.match(parseDate("2026-13-01").problem!, /does not exist/);
  assert.equal(parseDate("31/02/2026").value, null);
  assert.equal(parseDate("someday").value, null);
});
