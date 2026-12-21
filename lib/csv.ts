import { parse } from "csv-parse/sync";
import { toRegistration, type RawRow, type Registration } from "./registration.ts";

/** Reads the whole file. Line 1 is the header, so the first deal is row 2. */
export function readRegistrations(csv: string): Registration[] {
  const rows: RawRow[] = parse(csv, { columns: true, bom: true, skip_empty_lines: true });
  return rows.map((raw, i) => toRegistration(raw, i + 2));
}
