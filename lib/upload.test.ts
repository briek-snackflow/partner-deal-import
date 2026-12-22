import { test } from "node:test";
import assert from "node:assert/strict";
import { importUpload } from "./upload.ts";

const CSV = "partner,company,domain,contact_email,deal_name,amount,currency,submitted_at\n" +
  "Lumen,Acme,acme.example,a@acme.example,Deal,100,EUR,2026-11-01\n";

test("a good file reports what was read", async () => {
  const result = await importUpload("deals.csv", CSV, async () => {});
  assert.deepEqual(result, { ok: true, message: "deals.csv: 1 row read, 0 rejected." });
});

test("a problem with the file itself is explained to the person uploading", async () => {
  const result = await importUpload("wrong.csv", "name,price\nfoo,1\n", async () => {});
  assert.equal(result?.ok, false);
  assert.match(result!.message, /Missing columns: partner/);
});

test("an unexpected error shows a fixed message, not the details", async () => {
  const failingSave = async () => {
    throw new Error('relation "registrations" does not exist');
  };
  const result = await importUpload("deals.csv", CSV, failingSave);
  assert.deepEqual(result, {
    ok: false,
    message: "deals.csv was not imported because of an unexpected error. Nothing was changed.",
  });
});
