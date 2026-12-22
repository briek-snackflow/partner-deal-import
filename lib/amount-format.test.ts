// Review comment: the thousands-separator guess in parseAmount is fragile.
// "8.500" can be 8.5 or 8500. Instead of guessing per value, the other amounts
// of the same partner in the same file decide which separator is the decimal one.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readRegistrations } from "./csv.ts";
import { detectDecimalSeparator, parseAmount } from "./normalize.ts";

describe("an amount that could be read two ways", () => {
  test("is not guessed on its own", () => {
    assert.deepEqual(parseAmount("8.500"), {
      value: null,
      problems: ['amount "8.500": can\'t tell if "." separates thousands or decimals'],
    });
  });

  test("follows the decimal separator the partner uses elsewhere", () => {
    assert.deepEqual(parseAmount("8.500", ","), { value: "8500.00", problems: [] });
    assert.deepEqual(parseAmount("8.500", "."), { value: "8.50", problems: [] });
    assert.deepEqual(parseAmount("1,234", "."), { value: "1234.00", problems: [] });
  });

  test("is refused when the known separator makes it impossible", () => {
    assert.deepEqual(parseAmount("1,234", ","), { value: null, problems: ['amount "1,234" has more than 2 decimals'] });
  });
});

describe("which separator a partner uses for decimals", () => {
  test("is read from amounts that can only mean one thing", () => {
    assert.equal(detectDecimalSeparator(["12,000.00", "8500"]), ".", "both separators: the last one is decimal");
    assert.equal(detectDecimalSeparator(["8.500,00"]), ",");
    assert.equal(detectDecimalSeparator(["8500.50"]), ".", "one separator with two digits after it");
    assert.equal(detectDecimalSeparator(["1.234.567"]), ",", "a repeated separator is thousands");
  });

  test("is unknown without evidence, or when the evidence disagrees", () => {
    assert.equal(detectDecimalSeparator(["12000", "8.500", ""]), null);
    assert.equal(detectDecimalSeparator(["12,000.00", "8.500,00"]), null);
  });
});

test("in one file, each partner's own format is used", () => {
  const rows = readRegistrations(
    "partner,company,domain,contact_email,deal_name,amount,currency,submitted_at\n" +
      'Fjord,Acme,acme.example,,One,"12,000.00",EUR,2026-11-01\n' +
      "Fjord,Acme,acme.example,,Two,8.500,EUR,2026-11-01\n" +
      'Redwood,Acme,acme.example,,One,"1.250,00",EUR,2026-11-01\n' +
      "Redwood,Acme,acme.example,,Two,8.500,EUR,2026-11-01\n" +
      "Lumen,Acme,acme.example,,One,8.500,EUR,2026-11-01\n",
    "mixed.csv",
  );
  assert.deepEqual(
    rows.map((r) => [r.partnerName, r.amount]),
    [["Fjord", "12000.00"], ["Fjord", "8.50"], ["Redwood", "1250.00"], ["Redwood", "8500.00"], ["Lumen", null]],
  );
});
