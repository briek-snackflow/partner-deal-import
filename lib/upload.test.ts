import { test } from "node:test";
import assert from "node:assert/strict";
import { importUpload, loggable } from "./upload.ts";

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

test("broken CSV is explained without the parser's internals", async () => {
  const result = await importUpload("broken.csv", 'partner,company\n"Lumen,Acme\n', async () => {});
  assert.deepEqual(result, { ok: false, message: "broken.csv was not imported. The file is not valid CSV (around line 2)." });
});

test("an unexpected error shows a fixed message, not the details", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const failingSave = async () => {
    throw new Error('relation "registrations" does not exist');
  };
  const result = await importUpload("deals.csv", CSV, failingSave);
  assert.deepEqual(result, {
    ok: false,
    message: "deals.csv was not imported because of an unexpected error. Nothing was changed.",
  });
  assert.equal(log.mock.callCount(), 1, "the details go to the log");
  assert.match(String((log.mock.calls[0].arguments[1] as { message: string }).message), /relation "registrations" does not exist/);
});

test("the log doesn't contain the row data a database error carries", () => {
  const dbError = Object.assign(new Error('new row for relation "registrations" violates check constraint'), {
    code: "23514",
    constraint: "registrations_check",
    detail: "Failing row contains (1, deals.csv, 2, ines.duarte@halvern.example, ...)",
  });
  const logged = loggable(dbError);
  assert.equal(logged.code, "23514");
  assert.equal(logged.constraint, "registrations_check");
  assert.doesNotMatch(JSON.stringify(logged), /ines.duarte/);
});

test("an uploaded file that isn't UTF-8 is explained, not stored", async () => {
  let saved = false;
  const latin1 = Buffer.from(CSV.replace("Acme", "Soci\xe9t\xe9"), "latin1");
  const result = await importUpload("latin1.csv", latin1, async () => { saved = true; });
  assert.equal(saved, false);
  assert.match(result!.message, /^latin1\.csv was not imported\. The file is not UTF-8 text/);
});
