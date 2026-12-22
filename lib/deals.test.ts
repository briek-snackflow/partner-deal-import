import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readRegistrations } from "./csv.ts";
import { displayName, groupDeals, type PartnerDeals } from "./deals.ts";
import type { Registration } from "./registration.ts";

const HEADER = "partner,company,domain,contact_email,deal_name,amount,currency,submitted_at";

/** A CSV with the expected header, for scenario tests. */
function csv(...rows: string[]): string {
  return [HEADER, ...rows].join("\n") + "\n";
}

/** Several files imported one after another, the way the database orders them. */
function importFiles(...files: [name: string, content: string][]): Registration[] {
  let order = 0;
  return files.flatMap(([name, content]) =>
    readRegistrations(content, name).map((r) => ({ ...r, importOrder: ++order })),
  );
}

function claimText({ claim }: PartnerDeals["deals"][number]): string {
  const names = (rivals: { partnerName: string }[]) => rivals.map((r) => r.partnerName).join(", ");
  switch (claim.outcome) {
    case "only": return "";
    case "kept": return `kept, also: ${names(claim.others)}`;
    case "lost": return `lost to ${names(claim.to)}`;
    case "same day": return `same day as ${names(claim.with)}`;
    case "no date": return `no date, also: ${names(claim.others)}`;
  }
}

/** One line per deal, so a whole result can be compared at a glance. */
function summary(partners: PartnerDeals[]): string[] {
  return partners.flatMap((p) =>
    p.deals.map((d) => {
      const c = d.current;
      return [
        p.partnerName,
        d.customerName,
        c.dealName,
        `${c.amount ?? "-"} ${c.currency ?? "-"}`,
        c.submittedAt?.toISOString().slice(0, 10) ?? "no date",
        `${d.submissions.length}x`,
        claimText(d),
      ].join(" | ");
    }),
  );
}

describe("the sample file", () => {
  const registrations = readRegistrations(readFileSync("data/deals.csv", "utf8"), "deals.csv");
  const partners = groupDeals(registrations);
  const deal = (partner: string, customer: string) =>
    partners.find((p) => p.partnerName === partner)!.deals.find((d) => d.customerName.startsWith(customer))!;

  test("gives exactly the result worked out by hand", () => {
    assert.deepEqual(summary(partners), [
      "Castellan Group | O'Dwyer & Sons | Upgrade <Q1 2027> | 16000.00 EUR | 2026-11-14 | 1x | ",
      "Castellan Group | Orrin, Vale & Co | Warehouse automation | 45000.00 GBP | 2026-11-07 | 1x | ",
      "Castellan Group | Quillon Systems | ERP migration | - EUR | 2026-11-06 | 1x | ",
      "Castellan Group | Société Bélanger | Intégration paie | 18000.00 EUR | 2026-11-09 | 1x | ",
      "Fjord Digital | Brightmoor Health | Patient portal pilot | 9500.00 USD | 2026-11-10 | 2x | ",
      // "Fleet tracking" and "Fleet tracking rollout" are different deal names, so no conflict.
      "Fjord Digital | Halvern Logistics | Fleet tracking | 12000.00 EUR | 2026-11-05 | 1x | ",
      "Fjord Digital | Kestrel Bio | Lab inventory system | 30000.00 USD | 2026-11-11 | 1x | same day as Lumen Consulting",
      "Fjord Digital | Marlowe Freight | Route optimisation | 22000.00 USD | 2026-05-04 | 1x | ",
      "Lumen Consulting | Halvern Logistics | Fleet tracking rollout | 12000.00 EUR | 2026-11-03 | 2x | ",
      "Lumen Consulting | Kestrel Bio | Lab inventory system | 30000.00 USD | 2026-11-11 | 1x | same day as Fjord Digital",
      // "licence" and "license" are not merged: names that only look alike stay apart.
      "Lumen Consulting | Pinecrest Analytics | BI dashboard licence | 7200.00 - | 2026-11-08 | 1x | ",
      "Redwood Advisory | Dunmore Textiles | Loom sensor retrofit | 0.00 EUR | no date | 1x | ",
      "Redwood Advisory | Pinecrest Analytics | BI dashboard license | 7200.00 USD | 2026-11-09 | 1x | ",
      "Redwood Advisory | Tessaly Foods | Supplier onboarding | 8500.00 EUR | 2026-11-07 | 1x | ",
      "Redwood Advisory | Tessaly Foods | Supplier onboarding phase 2 | 15000.00 EUR | 2026-11-12 | 1x | ",
    ]);
  });

  test("the only rejected row is the one without a partner", () => {
    const rejected = registrations.filter((r) => r.status === "rejected");
    assert.deepEqual(rejected.map((r) => [r.rowNumber, r.company, r.problems]), [
      [18, "Wexcombe Energy", ["partner is missing"]],
    ]);
  });

  test("quoted commas and HTML-like text are read as plain text", () => {
    assert.equal(registrations.find((r) => r.rowNumber === 8)!.company, "Orrin, Vale & Co");
    assert.equal(registrations.find((r) => r.rowNumber === 19)!.dealName, "Upgrade <Q1 2027>");
  });

  test("a resubmitted deal keeps its history, newest first", () => {
    assert.deepEqual(deal("Fjord Digital", "Brightmoor").submissions.map((s) => s.amount), ["9500.00", "8500.50"]);
  });

  test("the customer name is the common spelling, not the latest one", () => {
    // Lumen's latest Halvern row says "halvern logistics ".
    assert.equal(deal("Lumen Consulting", "Halvern").current.raw.company, "halvern logistics ");
    assert.equal(deal("Lumen Consulting", "Halvern").customerName, "Halvern Logistics");
  });

  test("bad values are warnings, not reasons to drop a deal", () => {
    assert.deepEqual(deal("Redwood Advisory", "Dunmore").current.problems, [
      'contact email "not-an-email" is not valid',
      "amount is 0",
      'date "2026-13-01" does not exist',
    ]);
  });

  test("the result doesn't depend on the order of the rows", () => {
    const expected = summary(partners);
    const reversed = [...registrations].reverse();
    const rotated = [...registrations.slice(7), ...registrations.slice(0, 7)];
    assert.deepEqual(summary(groupDeals(reversed)), expected);
    assert.deepEqual(summary(groupDeals(rotated)), expected);
  });
});

describe("files", () => {
  test("a file that can't be a deal export is refused before anything is stored", () => {
    assert.throws(() => readRegistrations("name,price\nfoo,1\n", "x.csv"), /Missing columns: partner, company/);
    assert.throws(() => readRegistrations("name,price\n", "x.csv"), /Missing columns/, "header only, wrong columns");
    assert.throws(() => readRegistrations(csv(), "x.csv"), /header but no rows/, "right header, no rows");
    assert.throws(() => readRegistrations("", "x.csv"), /empty/);
  });

  test("each partner's date order is read from their own dates", () => {
    const rows = readRegistrations(
      csv(
        "Fjord,Acme,acme.example,,One,1,EUR,20/09/2026",
        "Fjord,Acme,acme.example,,Two,1,EUR,05/11/2026",
        "Lumen,Acme,acme.example,,One,1,EUR,09/20/2026",
        "Lumen,Acme,acme.example,,Two,1,EUR,05/11/2026",
        "Redwood,Acme,acme.example,,One,1,EUR,05/11/2026",
      ),
      "dates.csv",
    );
    assert.deepEqual(
      rows.map((r) => [r.partnerName, r.submittedAt?.toISOString().slice(0, 10), r.problems.filter((p) => p.startsWith("date"))]),
      [
        ["Fjord", "2026-09-20", []],
        ["Fjord", "2026-11-05", []],
        ["Lumen", "2026-09-20", []],
        ["Lumen", "2026-05-11", []],
        ["Redwood", "2026-11-05", ['date "05/11/2026" read as day/month']],
      ],
    );
  });

  test("extra columns and spaces around column names are fine", () => {
    const [row] = readRegistrations(
      ` partner , ${HEADER.split(",").slice(1).join(",")},notes\n` +
        "Lumen,Acme,acme.example,a@acme.example,Deal,1,EUR,2026-11-01,call back\n",
      "extra.csv",
    );
    assert.equal(row.partnerName, "Lumen");
    assert.equal(row.status, "imported");
  });

  test("a later file updates a deal from an earlier file", () => {
    const rows = importFiles(
      ["one.csv", csv("Fjord,Brightmoor Health,brightmoor.example,,Pilot,8500,USD,2026-11-04")],
      ["two.csv", csv("Fjord,Brightmoor Health,brightmoor.example,,Pilot,11000,USD,2026-11-20")],
    );
    const [deal] = groupDeals(rows)[0].deals;
    assert.equal(deal.current.amount, "11000.00");
    assert.equal(deal.submissions.length, 2);
  });

  test("on the same date, the file imported last wins, whatever its name", () => {
    const a: [string, string] = ["b-old.csv", csv("Fjord,Acme,acme.example,,Deal,100,EUR,2026-11-04")];
    const b: [string, string] = ["a-new.csv", csv("Fjord,Acme,acme.example,,Deal,200,EUR,2026-11-04")];
    assert.equal(groupDeals(importFiles(a, b))[0].deals[0].current.amount, "200.00");
    assert.equal(groupDeals(importFiles(b, a))[0].deals[0].current.amount, "100.00");
  });

  test("an undated row never wins from a dated one", () => {
    const rows = readRegistrations(
      csv("Fjord,Acme,acme.example,,Deal,100,EUR,2026-11-04", "Fjord,Acme,acme.example,,Deal,200,EUR,"),
      "dates.csv",
    );
    assert.equal(groupDeals(rows)[0].deals[0].current.amount, "100.00");
  });
});

describe("customers", () => {
  test("two companies using gmail are not the same customer", () => {
    const rows = readRegistrations(
      csv("Partner A,Bakery One,,jan@gmail.com,Ovens,1000,EUR,2026-11-01", "Partner B,Garage Two,,piet@gmail.com,Lifts,2000,EUR,2026-11-02"),
      "gmail.csv",
    );
    const deals = groupDeals(rows).flatMap((p) => p.deals);
    assert.deepEqual(deals.map((d) => d.customerName).sort(), ["Bakery One", "Garage Two"]);
    assert.ok(deals.every((d) => d.claim.outcome === "only"), "no conflict between them");
    assert.match(rows[0].problems.join(), /gmail.com is a personal mail provider/);
  });

  test("N/A in the domain column doesn't make rows the same customer", () => {
    const rows = readRegistrations(
      csv("Partner A,Bakery One,N/A,,Ovens,1000,EUR,2026-11-01", "Partner B,Garage Two,N/A,,Lifts,2000,EUR,2026-11-02"),
      "na.csv",
    );
    assert.ok(groupDeals(rows).flatMap((p) => p.deals).every((d) => d.claim.outcome === "only"));
  });

  test("a row without a domain is linked to its company's domain", () => {
    const rows = readRegistrations(
      csv(
        "Lumen,Halvern Logistics,halvern.example,,Fleet tracking,12000,EUR,2026-11-01",
        "Lumen,Halvern Logistics BV,,,Fleet tracking,13000,EUR,2026-11-02",
      ),
      "link.csv",
    );
    const { deals } = groupDeals(rows)[0];
    assert.equal(deals.length, 1);
    assert.equal(deals[0].current.amount, "13000.00");
    assert.equal(deals[0].current.customerKey, "halvern.example");
    assert.match(deals[0].current.problems.join(), /linked to halvern.example by company name/);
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

  test("two real deals at one customer stay two deals", () => {
    const rows = readRegistrations(
      csv("Redwood,Tessaly,tessaly.example,,Onboarding,1,EUR,2026-11-01", "Redwood,Tessaly,tessaly.example,,Onboarding phase 2,1,EUR,2026-11-02"),
      "two.csv",
    );
    assert.equal(groupDeals(rows)[0].deals.length, 2);
  });
});

describe("first submitter keeps the deal", () => {
  /** "Partner: deal" -> claim text. */
  const claims = (...rows: string[]) =>
    Object.fromEntries(
      groupDeals(readRegistrations(csv(...rows), "claims.csv")).flatMap((p) =>
        p.deals.map((d) => [`${p.partnerName}: ${d.current.dealName}`, claimText(d) || "only"]),
      ),
    );

  test("the earliest first submission keeps it, the other partner lost it", () => {
    assert.deepEqual(
      claims("Lumen,Acme,acme.example,,Deal,1,EUR,2026-11-03", "Fjord,Acme,acme.example,,Deal,1,EUR,2026-11-01"),
      { "Fjord: Deal": "kept, also: Lumen", "Lumen: Deal": "lost to Fjord" },
    );
  });

  test("a later resubmission doesn't move a partner's first date", () => {
    assert.deepEqual(
      claims(
        "Lumen,Acme,acme.example,,Deal,1,EUR,2026-11-01",
        "Lumen,Acme,acme.example,,Deal,2,EUR,2026-11-20",
        "Fjord,Acme,acme.example,,Deal,1,EUR,2026-11-10",
      ),
      { "Fjord: Deal": "lost to Lumen", "Lumen: Deal": "kept, also: Fjord" },
    );
  });

  test("same customer, different deal: no conflict", () => {
    assert.deepEqual(
      claims("Lumen,Acme,acme.example,,Onboarding,1,EUR,2026-11-01", "Fjord,Acme,acme.example,,Onboarding phase 2,1,EUR,2026-11-02"),
      { "Fjord: Onboarding phase 2": "only", "Lumen: Onboarding": "only" },
    );
  });

  test("the same deal name after cleaning is the same deal", () => {
    assert.deepEqual(
      claims("Lumen,Acme,acme.example,,Fleet  Tracking,1,EUR,2026-11-01", "Fjord,ACME,www.acme.example,,fleet tracking,1,EUR,2026-11-02"),
      { "Fjord: fleet tracking": "lost to Lumen", "Lumen: Fleet Tracking": "kept, also: Fjord" },
    );
  });

  test("on the same day nobody wins, whatever the time", () => {
    assert.deepEqual(
      claims("Lumen,Acme,acme.example,,Deal,1,EUR,2026-11-04T08:00:00Z", "Fjord,Acme,acme.example,,Deal,1,EUR,2026-11-04T17:30:00Z"),
      { "Fjord: Deal": "same day as Lumen", "Lumen: Deal": "same day as Fjord" },
    );
  });

  test("a partner later than a same-day tie lost to both", () => {
    assert.deepEqual(
      claims(
        "Lumen,Acme,acme.example,,Deal,1,EUR,2026-11-01",
        "Fjord,Acme,acme.example,,Deal,1,EUR,2026-11-01",
        "Redwood,Acme,acme.example,,Deal,1,EUR,2026-11-05",
      ),
      { "Fjord: Deal": "same day as Lumen", "Lumen: Deal": "same day as Fjord", "Redwood: Deal": "lost to Fjord, Lumen" },
    );
  });

  test("without a date nobody can be said to be first", () => {
    assert.deepEqual(
      claims("Lumen,Acme,acme.example,,Deal,1,EUR,", "Fjord,Acme,acme.example,,Deal,1,EUR,2026-11-01"),
      { "Fjord: Deal": "no date, also: Lumen", "Lumen: Deal": "no date, also: Fjord" },
    );
  });

  test("the outcome doesn't depend on the order of the rows", () => {
    const rows = [
      "Lumen,Acme,acme.example,,Deal,1,EUR,2026-11-03",
      "Fjord,Acme,acme.example,,Deal,1,EUR,2026-11-01",
      "Redwood,Acme,acme.example,,Deal,1,EUR,2026-11-01",
    ];
    assert.deepEqual(claims(...rows), claims(...[...rows].reverse()));
  });
});

describe("display names", () => {
  test("the name used most often wins, ignoring case", () => {
    assert.equal(displayName(["Halvern Logistics", "halvern logistics", "Halvern Logistics BV"]), "Halvern Logistics");
    assert.equal(displayName(["Fjord Digital", "Fjord digital", "Fjord Digital"]), "Fjord Digital");
  });

  test("normal capitals beat all-lowercase and ALL CAPS, whatever the order", () => {
    assert.equal(displayName(["acme labs", "Acme Labs"]), "Acme Labs");
    assert.equal(displayName(["ACME LABS", "ACME LABS", "Acme Labs"]), "Acme Labs");
  });

  test("a tie never depends on the order of the rows", () => {
    assert.equal(displayName(["Pinecrest Analytics Inc.", "Pinecrest Analytics"]), "Pinecrest Analytics");
    assert.equal(displayName(["Pinecrest Analytics", "Pinecrest Analytics Inc."]), "Pinecrest Analytics");
  });

  test("a name that is never written normally is shown as it was written", () => {
    assert.equal(displayName(["ibm"]), "ibm");
  });
});
