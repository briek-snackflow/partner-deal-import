import { ImportError, readRegistrations } from "./csv.ts";
import { saveRegistrations } from "./store.ts";

export type UploadResult = { ok: boolean; message: string } | null;

/**
 * Reads and stores one uploaded file. Same code path as `npm run import`.
 * `save` can be replaced in tests.
 */
export async function importUpload(
  fileName: string,
  text: string,
  save: typeof saveRegistrations = saveRegistrations,
): Promise<UploadResult> {
  try {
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
    console.error(`Import of ${fileName} failed`, error);
    return { ok: false, message: `${fileName} was not imported because of an unexpected error. Nothing was changed.` };
  }
}
