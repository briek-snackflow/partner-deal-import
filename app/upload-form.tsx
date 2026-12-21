"use client";

import { useActionState } from "react";
import { uploadCsv } from "./actions";

export function UploadForm() {
  const [result, action, pending] = useActionState(uploadCsv, null);
  return (
    <form action={action} className="upload">
      <input type="file" name="file" accept=".csv,text/csv" required />
      <button type="submit" disabled={pending}>{pending ? "Importing…" : "Import CSV"}</button>
      {result && <span className={result.ok ? "ok" : "conflict"}>{result.message}</span>}
      <div className="muted">Uploading a file with the same name again replaces its rows.</div>
    </form>
  );
}
