import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readRegistrations } from "./csv.ts";
import { groupDeals } from "./deals.ts";
import { partnerView } from "./partner-view.ts";

const HEADER = "partner,company,domain,contact_email,deal_name,amount,currency,submitted_at";
const views = (csv: string) =>
  Object.fromEntries(groupDeals(readRegistrations(csv, "x.csv")).map((p) => [p.partnerName, p.deals.map(partnerView)]));

describe("what a partner sees on its own page", () => {
  const sample = views(readFileSync("data/deals.csv", "utf8"));

  test("kept, lost or needs a decision per deal", () => {
    assert.deepEqual(
      sample["Fjord Digital"].map((d) => [d.customer, d.status]),
      [
        ["Brightmoor Health", "kept"],
        ["Halvern Logistics BV", "kept"],
        ["Kestrel Bio", "needs a decision"],
        ["Marlowe Freight", "kept"],
      ],
    );
  });

  test("no other partner's name or spelling ends up on the page", () => {
    for (const [partner, deals] of Object.entries(sample)) {
      const page = JSON.stringify(deals);
      for (const other of Object.keys(sample).filter((p) => p !== partner)) {
        assert.doesNotMatch(page, new RegExp(other, "i"), `${partner} shows ${other}`);
      }
    }
    // Lumen wrote "Pinecrest Analytics", Redwood "Pinecrest Analytics Inc.".
    assert.equal(sample["Redwood Advisory"].find((d) => d.domain === "pinecrest.example")?.customer, "Pinecrest Analytics Inc.");
  });

  test("a lost deal says so, without saying to whom", () => {
    const deals = views(
      [HEADER, "Fjord,Acme,acme.example,,Deal,1,EUR,2026-11-01", "Lumen,Acme,acme.example,,Deal,1,EUR,2026-11-03"].join("\n"),
    );
    assert.equal(deals.Lumen[0].status, "lost");
    assert.doesNotMatch(JSON.stringify(deals.Lumen), /Fjord/);
  });

  test("a domain found through another partner's rows is not shown", () => {
    const deals = views([HEADER, "Fjord,Acme,acme.example,,Deal,1,EUR,2026-11-01", "Lumen,Acme,,,Other deal,1,EUR,2026-11-03"].join("\n"));
    assert.equal(deals.Lumen[0].domain, null);
    assert.doesNotMatch(JSON.stringify(deals.Lumen), /acme\.example/);
  });
});
