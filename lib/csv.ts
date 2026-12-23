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

/**
 * Turns the file's bytes into text. Anything that isn't UTF-8 is refused: read
 * as UTF-8 anyway, "Société" would be stored as "Soci\ufffdt\ufffd" without a word.
 */
export function decodeCsv(bytes: Uint8Array): string {
  if ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff)) {
    throw new ImportError(`The file is saved as UTF-16. ${SAVE_AS_UTF8}`);
  }
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new ImportError(`The file is not UTF-8 text. ${SAVE_AS_UTF8}`);
  }
}

const SAVE_AS_UTF8 = 'Save it as "CSV UTF-8" and import it again.';

/**
 * Reads the whole file. Line 1 is the header, so the first deal is line 2.
 *
 * A file is refused as a whole, before anything is stored, when its header lacks
 * a column or when it has no rows. Importing it would replace the earlier rows of
 * a file with the same name by nothing, and every row would be rejected for a
 * reason that has nothing to do with the row itself.
 */
export function readRegistrations(csv: string, sourceFile: string): Registration[] {
  // Postgres can't store it, and a text export never has one.
  if (csv.includes("\0")) throw new ImportError("The file contains NUL characters, so it is not a text file.");

  let header: string[] = [];
  let records: { record: RawRow; info: { lines: number } }[];
  try {
    records = parse(csv, {
      bom: true,
      skip_empty_lines: true,
      info: true,
      // Only the column names are trimmed and lowercased, never the values.
      columns: (names: string[]) => (header = names.map((n) => n.trim().toLowerCase())),
    });
  } catch (error) {
    if (error instanceof CsvError) throw new ImportError(`The file is not valid CSV (around line ${error.lines}).`);
    throw error;
  }

  if (header.every((name) => name === "")) throw new ImportError("The file is empty.");
  const twice = header.find((name, i) => name && header.indexOf(name) !== i);
  if (twice) throw new ImportError(`The column ${twice} appears twice.`);
  const missing = COLUMNS.filter((c) => !header.includes(c));
  if (missing.length) throw new ImportError(`Missing columns: ${missing.join(", ")}.${separatorHint(header)}`);
  if (records.length === 0) throw new ImportError("The file has a header but no rows.");

  const rows = records.map((r) => r.record);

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

  return records.map(({ record, info }) =>
    toRegistration(record, sourceFile, firstLine(record, info.lines), formats.get(textKey(record.partner) ?? "")),
  );
}

/**
 * The parser gives the line a row ends on. A quoted field can run over several
 * lines, so the row starts that many lines earlier.
 */
function firstLine(record: RawRow, lastLine: number): number {
  const breaks = Object.values(record).reduce((n, value) => n + (value?.match(/\r\n|\r|\n/g)?.length ?? 0), 0);
  return lastLine - breaks;
}

/** A header read as one column is usually a file with another separator. */
function separatorHint(header: string[]): string {
  if (header.length !== 1) return "";
  if (header[0].includes(";")) return ' The columns seem to be separated by ";". Save the file with commas.';
  if (header[0].includes("\t")) return " The columns seem to be separated by tabs. Save the file with commas.";
  return "";
}
