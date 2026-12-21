import { parse } from "csv-parse/sync";
import { toRegistration, type RawRow, type Registration } from "./registration.ts";

export const COLUMNS = [
  "partner", "company", "domain", "contact_email", "deal_name", "amount", "currency", "submitted_at",
];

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
  const rows: RawRow[] = parse(csv, {
    bom: true,
    skip_empty_lines: true,
    columns: (names: string[]) => (header = names.map((n) => n.trim())),
  });

  const missing = COLUMNS.filter((c) => !header.includes(c));
  if (header.length === 0) throw new Error("The file is empty.");
  if (missing.length) throw new Error(`Missing columns: ${missing.join(", ")}`);
  if (rows.length === 0) throw new Error("The file has a header but no rows.");

  return rows.map((raw, i) => toRegistration(raw, sourceFile, i + 2));
}
