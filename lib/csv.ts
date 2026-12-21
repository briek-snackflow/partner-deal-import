import { parse } from "csv-parse/sync";
import { toRegistration, type RawRow, type Registration } from "./registration.ts";

export const COLUMNS = [
  "partner", "company", "domain", "contact_email", "deal_name", "amount", "currency", "submitted_at",
];

/**
 * Reads the whole file. Line 1 is the header, so the first deal is line 2.
 * A file without the expected columns is refused as a whole: otherwise every
 * row would be rejected one by one for a reason that has nothing to do with it.
 */
export function readRegistrations(csv: string, sourceFile: string): Registration[] {
  const rows: RawRow[] = parse(csv, { columns: true, bom: true, skip_empty_lines: true });
  const header = rows.length ? Object.keys(rows[0]) : [];
  const missing = COLUMNS.filter((c) => !header.includes(c));
  if (rows.length && missing.length) throw new Error(`Missing columns: ${missing.join(", ")}`);
  return rows.map((raw, i) => toRegistration(raw, sourceFile, i + 2));
}
