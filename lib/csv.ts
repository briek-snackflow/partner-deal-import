import { CsvError, parse } from "csv-parse/sync";
import { detectDateOrder, detectDecimalSeparator, textKey } from "./normalize.ts";
import { toRegistration, type Formats, type RawRow, type Registration } from "./registration.ts";

export const COLUMNS = [
  "partner", "company", "domain", "contact_email", "deal_name", "amount", "currency", "submitted_at",
];

/**
 * Something wrong with the file itself. The message is written for the person
 * importing it and contains nothing internal, so it is safe to show.
 */
export class ImportError extends Error {}

/** Turns the uploaded bytes into text, the way the upload did so far. */
export function decodeCsv(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

/**
 * Reads the whole file. Line 1 is the header, so the first deal is line 2.
 *
 * A file is refused as a whole, before anything is stored, when its header lacks
 * a column or when it has no rows. Importing it would replace the earlier rows of
 * a file with the same name by nothing, and every row would be rejected for a
 * reason that has nothing to do with the row itself.
 */
export function readRegistrations(csv: string, sourceFile: string): Registration[] {
  let header: string[] = [];
  let rows: RawRow[];
  try {
    rows = parse(csv, {
      bom: true,
      skip_empty_lines: true,
      columns: (names: string[]) => (header = names.map((n) => n.trim())),
    });
  } catch (error) {
    if (error instanceof CsvError) throw new ImportError(`The file is not valid CSV (around line ${error.lines}).`);
    throw error;
  }

  const missing = COLUMNS.filter((c) => !header.includes(c));
  if (header.length === 0) throw new ImportError("The file is empty.");
  if (missing.length) throw new ImportError(`Missing columns: ${missing.join(", ")}`);
  if (rows.length === 0) throw new ImportError("The file has a header but no rows.");

  // Partners write numbers and dates differently, also within one file. Each
  // partner's values that can only mean one thing decide how to read the rest.
  const rowsPerPartner = new Map<string, RawRow[]>();
  for (const raw of rows) {
    const partner = textKey(raw.partner) ?? "";
    const list = rowsPerPartner.get(partner);
    if (list) list.push(raw);
    else rowsPerPartner.set(partner, [raw]);
  }
  const formats = new Map<string, Formats>(
    [...rowsPerPartner].map(([partner, partnerRows]) => [
      partner,
      {
        decimalSeparator: detectDecimalSeparator(partnerRows.map((r) => r.amount ?? "")),
        dateOrder: detectDateOrder(partnerRows.map((r) => r.submitted_at ?? "")),
      },
    ]),
  );

  return rows.map((raw, i) => toRegistration(raw, sourceFile, i + 2, formats.get(textKey(raw.partner) ?? "")));
}
