"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { importUpload, type UploadResult } from "@/lib/upload";
import { vendorCheck } from "@/lib/vendor-auth";

export type { UploadResult };

export async function uploadCsv(_previous: UploadResult, formData: FormData): Promise<UploadResult> {
  // Checked here too, not only in proxy.ts. A server action can be posted to any
  // path, so it shouldn't depend on which paths the proxy covers.
  if (vendorCheck((await headers()).get("authorization")) !== "ok") {
    return { ok: false, message: "Only the vendor can import files." };
  }
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose a CSV file first." };
  if (!file.name.toLowerCase().endsWith(".csv")) return { ok: false, message: "Only .csv files can be imported." };

  const result = await importUpload(file.name, new Uint8Array(await file.arrayBuffer()));
  if (result?.ok) revalidatePath("/", "layout");
  return result;
}
