import { decodeCsv, ImportError, readRegistrations } from "./csv.ts";
import { saveRegistrations } from "./store.ts";

export type UploadResult = { ok: boolean; message: string } | null;

/**
 * Reads and stores one uploaded file. Same code path as `npm run import`.
 * `save` can be replaced in tests.
 */
export async function importUpload(
  fileName: string,
  content: Uint8Array | string,
  save: typeof saveRegistrations = saveRegistrations,
): Promise<UploadResult> {
  try {
    const text = typeof content === "string" ? content : decodeCsv(content);
    const registrations = readRegistrations(text, fileName);
    await save(fileName, registrations);
    const rejected = registrations.filter((r) => r.status === "rejected").length;
    const rows = `${registrations.length} row${registrations.length === 1 ? "" : "s"}`;
    return { ok: true, message: `${fileName}: ${rows} read, ${rejected} rejected.` };
  } catch (error) {
    // Problems in the file are explained. Anything else (the database, a bug)
    // is logged for us and gets a fixed message: the details mean nothing to the
    // person uploading and can reveal how the app is built. The save runs in one
    // transaction, so a failure leaves the earlier rows as they were.
    if (error instanceof ImportError) return { ok: false, message: `${fileName} was not imported. ${error.message}` };
    console.error(`Import of ${fileName} failed`, loggable(error));
    return { ok: false, message: `${fileName} was not imported because of an unexpected error. Nothing was changed.` };
  }
}

/**
 * The parts of an error that say what went wrong, without the data. A Postgres
 * error's `detail` can hold a whole row, contact emails included, so it stays out.
 */
export function loggable(error: unknown) {
  if (!(error instanceof Error)) return { error: String(error) };
  const { code, constraint, table } = error as Error & { code?: string; constraint?: string; table?: string };
  return { name: error.name, message: error.message, code, constraint, table, stack: error.stack };
}
