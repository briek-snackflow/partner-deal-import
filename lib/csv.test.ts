// Files that are broken in ways a partner's export can be broken. Each one is
// either read correctly or refused with a message that says what to fix.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { COLUMNS, decodeCsv, ImportError, readRegistrations } from "./csv.ts";

const HEADER = COLUMNS.join(",");
const row = (deal: string) => `Lumen,Acme,acme.example,a@acme.example,${deal},100,EUR,2026-11-01`;
const refused = (csv: string, message: RegExp) =>
  assert.throws(() => readRegistrations(csv, "f.csv"), (e: unknown) => e instanceof ImportError && message.test(e.message));

describe("the line number shown for a row", () => {
  test("counts blank lines", () => {
    const rows = readRegistrations(`${HEADER}\n\n\n${row("A")}\n\n${row("B")}\n`, "f.csv");
    assert.deepEqual(rows.map((r) => r.rowNumber), [4, 6]);
  });

  test("is where the row starts when a field runs over several lines", () => {
    const rows = readRegistrations(`${HEADER}\n${row('"Deal\nwith notes"')}\n${row("B")}\n`, "f.csv");
    assert.deepEqual(rows.map((r) => r.rowNumber), [2, 4]);
  });
});

describe("a file that isn't UTF-8 text", () => {
  test("is refused instead of imported with broken letters", () => {
    const latin1 = Buffer.from(`${HEADER}\n${row("Soci\xe9t\xe9")}\n`, "latin1");
    assert.throws(() => decodeCsv(latin1), (e: unknown) => e instanceof ImportError && /UTF-8/.test(e.message));
  });

  test("is refused when it was saved as UTF-16", () => {
    const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(`${HEADER}\n${row("A")}\n`, "utf16le")]);
    assert.throws(() => decodeCsv(utf16), (e: unknown) => e instanceof ImportError && /UTF-16/.test(e.message));
  });

  test("is refused when it contains NUL characters", () => {
    refused(`${HEADER}\n${row("A\0")}\n`, /not a text file/);
  });

  test("is read when it is UTF-8, with or without a byte order mark", () => {
    const text = `${HEADER}\n${row("Société")}\n`;
    assert.equal(decodeCsv(Buffer.from(text)), text);
    assert.equal(decodeCsv(Buffer.from(`\ufeff${text}`)), `\ufeff${text}`);
  });
});

describe("a header that isn't what we expect", () => {
  test("says so when the columns are separated by semicolons", () => {
    refused(`${COLUMNS.join(";")}\n${row("A").replaceAll(",", ";")}\n`, /separated by ";"/);
  });

  test("says so when the columns are separated by tabs", () => {
    refused(`${COLUMNS.join("\t")}\n${row("A").replaceAll(",", "\t")}\n`, /separated by tabs/);
  });

  test("is read when only the capitals differ", () => {
    const rows = readRegistrations(`${HEADER.toUpperCase()}\n${row("A")}\n`, "f.csv");
    assert.equal(rows[0].status, "imported");
  });

  test("is refused when a column appears twice", () => {
    refused(`${HEADER},partner\n${row("A")},Other\n`, /partner appears twice/);
  });

  test("counts as empty when it is only spaces and blank lines", () => {
    refused("   \n\n  \n", /The file is empty/);
  });
});
