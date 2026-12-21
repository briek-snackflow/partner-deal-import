"use server";

import { revalidatePath } from "next/cache";
import { readRegistrations } from "@/lib/csv";
import { saveRegistrations } from "@/lib/store";

export type UploadResult = { ok: boolean; message: string } | null;

/** Same code path as `npm run import`, only the file comes from the browser. */
export async function uploadCsv(_previous: UploadResult, formData: FormData): Promise<UploadResult> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose a CSV file first." };
  if (!file.name.toLowerCase().endsWith(".csv")) return { ok: false, message: "Only .csv files can be imported." };

  try {
    const registrations = readRegistrations(await file.text(), file.name);
    await saveRegistrations(file.name, registrations);
    revalidatePath("/", "layout");
    const rejected = registrations.filter((r) => r.status === "rejected").length;
    return { ok: true, message: `${file.name}: ${registrations.length} row${registrations.length === 1 ? "" : "s"} read, ${rejected} rejected.` };
  } catch (error) {
    return { ok: false, message: `${file.name} was not imported. ${(error as Error).message}` };
  }
}
