import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  cleanText, companyKey, detectDateOrder, domainKey, emailDomain, isPersonalMailDomain, isValidEmail, parseAmount, parseDomain, parseCurrency, parseDate, textKey,
} from "./normalize.ts";

describe("names", () => {
  test("compare without case or extra spaces", () => {
    assert.equal(textKey("Fjord digital"), textKey("Fjord Digital"));
    assert.equal(textKey("halvern logistics "), "halvern logistics");
  });

  test("clean text keeps the spelling, only fixes whitespace", () => {
    assert.equal(cleanText("  O'Dwyer  &  Sons "), "O'Dwyer & Sons");
    assert.equal(cleanText("Société\tBélanger"), "Société Bélanger");
    assert.equal(cleanText("   "), null);
    assert.equal(cleanText(undefined), null);
  });
});

describe("company names", () => {
  test("legal forms, punctuation and accents don't matter", () => {
    assert.equal(companyKey("Pinecrest Analytics Inc."), "pinecrest analytics");
    assert.equal(companyKey("Halvern Logistics BV"), companyKey("halvern logistics "));
    assert.equal(companyKey("Société Bélanger"), "societe belanger");
    assert.equal(companyKey("Orrin, Vale & Co"), "orrin vale");
  });

  test("a name that is only a legal form is kept", () => {
    assert.equal(companyKey("BV"), "bv");
    assert.equal(companyKey(""), null);
  });
});

describe("domains", () => {
  test("every way of writing the sample domains gives the same key", () => {
    for (const d of ["halvern.example", "www.halvern.example", "https://halvern.example/", "HALVERN.EXAMPLE"]) {
      assert.equal(domainKey(d), "halvern.example", d);
    }
  });

  test("ports, paths, queries and logins are not part of the domain", () => {
    for (const d of ["halvern.example:8080", "halvern.example?ref=partner", "http://user@halvern.example/#x", "halvern.example."]) {
      assert.equal(domainKey(d), "halvern.example", d);
    }
  });

  test("keeps subdomains other than www, and punycode", () => {
    assert.equal(domainKey("shop.halvern.example"), "shop.halvern.example");
    assert.equal(domainKey("xn--blanger-cya.example"), "xn--blanger-cya.example");
  });

  test("junk is ignored with a warning instead of becoming a shared key", () => {
    for (const junk of ["N/A", "-", "tbd", "halvern", "halvern .example", "192.168.1.1", "-halvern.example"]) {
      assert.deepEqual(parseDomain(junk), { value: null, problems: [`domain "${junk}" is not a domain, ignored`] }, junk);
    }
  });

  test("empty is no domain", () => {
    assert.equal(domainKey(""), null);
    assert.equal(domainKey(undefined), null);
  });

  test("personal mail providers are recognised", () => {
    assert.equal(isPersonalMailDomain("gmail.com"), true);
    assert.equal(isPersonalMailDomain("telenet.be"), true);
    assert.equal(isPersonalMailDomain("tessaly.example"), false);
  });

  test("email domain", () => {
    assert.equal(emailDomain("maria.conti@tessaly.example"), "tessaly.example");
    assert.equal(emailDomain("not-an-email"), null);
    assert.equal(emailDomain(null), null);
  });
});

describe("email", () => {
  test("an address longer than email allows is refused", () => {
    assert.equal(isValidEmail(`${"a".repeat(64)}@${"b".repeat(181)}.example`), true, "254 characters");
    assert.equal(isValidEmail(`${"a".repeat(64)}@${"b".repeat(182)}.example`), false, "255 characters");
  });

  test("a huge broken value is checked quickly", () => {
    // The old pattern backtracked over every "." : 50,000 of them took over a second.
    const start = performance.now();
    assert.equal(isValidEmail(`a@${".".repeat(50_000)}@`), false);
    assert.ok(performance.now() - start < 50, `took ${Math.round(performance.now() - start)} ms`);
  });
});

describe("amounts", () => {
  const cases: [input: string, value: string | null, problems: string[], why: string][] = [
    ["12000", "12000.00", [], "plain number"],
    ["8500.50", "8500.50", [], "decimal point"],
    ["12,5", "12.50", [], "decimal comma"],
    ["12,000.00", "12000.00", [], "US: comma thousands, point decimals"],
    ["8.500,00", "8500.00", [], "European: point thousands, comma decimals"],
    ["1.234.567,89", "1234567.89", [], "several thousands groups"],
    ["1,234,567", "1234567.00", [], "repeated separator can only be thousands"],
    [" 7 200 ", "7200.00", [], "spaces are ignored"],
    ["0.500", "0.50", [], "leading zero: can't be thousands, extra zero decimal is fine"],
    ["12.", "12.00", [], "trailing separator"],
    ["8.500", null, ['amount "8.500": can\'t tell if "." separates thousands or decimals'], "could be 8.5 or 8500"],
    ["10.005", null, ['amount "10.005": can\'t tell if "." separates thousands or decimals'], "could be 10.005 or 10005"],
    ["12000.999", null, ['amount "12000.999" has more than 2 decimals'], "can't be thousands after 5 digits"],
    ["1,2,3", null, ['amount "1,2,3" is not a number'], "groups must be three digits"],
    ["1.000,000,00", null, ['amount "1.000,000,00" is not a number'], "decimal separator twice"],
    ["12345678901234567.89", null, ['amount "12345678901234567.89" is too large'], "doesn't fit numeric(14,2)"],
    ["123456789012.34", "123456789012.34", [], "largest that fits, no precision lost"],
    ["-500", "-500.00", ["amount is negative"], "kept, but flagged"],
    ["0", "0.00", ["amount is 0"], "a deal worth nothing is suspicious"],
    ["-0,00", "0.00", ["amount is 0"], "minus zero is zero"],
    ["", null, ["amount is missing"], "empty"],
    ["lots", null, ['amount "lots" is not a number'], "text"],
    ["€500", null, ['amount "€500" is not a number'], "currency belongs in its own column"],
    [".5", null, ['amount ".5" is not a number'], "must start with a digit"],
  ];

  for (const [input, value, problems, why] of cases) {
    test(`"${input}": ${why}`, () => {
      assert.deepEqual(parseAmount(input), { value, problems });
    });
  }
});

describe("currency", () => {
  test("three letters, uppercased", () => {
    assert.deepEqual(parseCurrency(" usd"), { value: "USD", problems: [] });
  });

  test("missing or wrong is flagged, never guessed", () => {
    assert.deepEqual(parseCurrency(""), { value: null, problems: ["currency is missing"] });
    assert.deepEqual(parseCurrency("€"), { value: null, problems: ['currency "€" is not a 3-letter code'] });
  });
});

describe("dates", () => {
  const iso = (raw: string) => parseDate(raw).value?.toISOString() ?? null;

  test("every format in the sample file", () => {
    assert.equal(iso("2026-11-03"), "2026-11-03T00:00:00.000Z");
    assert.equal(iso("2026-11-04T09:15:00Z"), "2026-11-04T09:15:00.000Z");
    assert.equal(iso("Nov 6, 2026"), "2026-11-06T00:00:00.000Z");
    assert.equal(iso("25/11/2026"), "2026-11-25T00:00:00.000Z");
  });

  test("slash dates are day/month, with a warning when they could be either", () => {
    assert.deepEqual(parseDate("05/11/2026").problems, ['date "05/11/2026" read as day/month']);
    assert.equal(iso("05/11/2026"), "2026-11-05T00:00:00.000Z");
    assert.deepEqual(parseDate("25/11/2026").problems, [], "25 can only be the day");
    assert.deepEqual(parseDate("05/05/2026").problems, [], "same either way");
  });

  test("dates that don't exist are empty with a warning", () => {
    for (const raw of ["2026-13-01", "31/02/2026", "2026-02-29"]) {
      assert.deepEqual(parseDate(raw), { value: null, problems: [`date "${raw}" does not exist`] }, raw);
    }
  });

  test("month names, short or long", () => {
    for (const raw of ["Nov 6, 2026", "Nov. 6, 2026", "November 6, 2026", "nov 6 2026"]) {
      assert.equal(iso(raw), "2026-11-06T00:00:00.000Z", raw);
    }
    assert.equal(iso("Sept 6, 2026"), "2026-09-06T00:00:00.000Z");
  });

  test("words that only start like a month are not months", () => {
    assert.deepEqual(parseDate("Mayhem 6, 2026").problems, ['date "Mayhem 6, 2026" has an unknown format']);
  });

  test("a US date is recognised, but not guessed", () => {
    assert.deepEqual(parseDate("11/25/2026"), {
      value: null,
      problems: ['date "11/25/2026" looks like month/day, not guessed'],
    });
  });

  test("a time needs a time zone", () => {
    assert.equal(iso("2026-11-04T09:15:00+01:00"), "2026-11-04T08:15:00.000Z");
    assert.equal(iso("2026-11-04T09:15Z"), "2026-11-04T09:15:00.000Z");
    assert.equal(parseDate("2026-11-04T09:15:00").value, null);
    assert.equal(parseDate("2026-11-04T25:00:00Z").value, null);
  });

  test("the partner's unambiguous dates decide the order of the rest", () => {
    assert.equal(detectDateOrder(["20/09/2026", "05/11/2026", "2026-11-01"]), "day/month");
    assert.equal(detectDateOrder(["09/20/2026", "05/11/2026"]), "month/day");
    assert.equal(detectDateOrder(["05/11/2026", "2026-11-01"]), null, "no evidence");
    assert.equal(detectDateOrder(["20/09/2026", "09/20/2026"]), null, "evidence disagrees");
  });

  test("with a known order, slash dates are read without a warning", () => {
    assert.deepEqual(parseDate("05/11/2026", "day/month").problems, []);
    assert.equal(iso("05/11/2026"), "2026-11-05T00:00:00.000Z");
    assert.equal(parseDate("05/11/2026", "month/day").value?.toISOString(), "2026-05-11T00:00:00.000Z");
    assert.equal(parseDate("11/25/2026", "month/day").value?.toISOString(), "2026-11-25T00:00:00.000Z");
    assert.deepEqual(parseDate("11/25/2026", "day/month").problems, ['date "11/25/2026" does not exist']);
  });

  test("unknown formats are not guessed", () => {
    assert.deepEqual(parseDate("someday"), { value: null, problems: ['date "someday" has an unknown format'] });
    assert.deepEqual(parseDate(""), { value: null, problems: ["date is missing"] });
  });
});
