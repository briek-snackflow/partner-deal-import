import { readRegistrations } from "./csv.ts";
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
    return { ok: false, message: `${fileName} was not imported. ${(error as Error).message}` };
  }
}
