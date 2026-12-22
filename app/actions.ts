"use server";

import { revalidatePath } from "next/cache";
import { importUpload, type UploadResult } from "@/lib/upload";

export type { UploadResult };

export async function uploadCsv(_previous: UploadResult, formData: FormData): Promise<UploadResult> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose a CSV file first." };
  if (!file.name.toLowerCase().endsWith(".csv")) return { ok: false, message: "Only .csv files can be imported." };

  const result = await importUpload(file.name, await file.text());
  if (result?.ok) revalidatePath("/", "layout");
  return result;
}
