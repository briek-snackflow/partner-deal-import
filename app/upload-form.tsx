"use client";

import { useActionState, useState } from "react";
import { MAX_UPLOAD_MB } from "@/lib/limits";
import { uploadCsv } from "./actions";

export function UploadForm() {
  const [result, action, pending] = useActionState(uploadCsv, null);
  const [tooLarge, setTooLarge] = useState<string | null>(null);

  // Checked before sending: a file over the server's limit is refused before
  // our code runs, and the page would only show a generic error.
  function checkSize(event: React.FormEvent<HTMLFormElement>) {
    const file = new FormData(event.currentTarget).get("file");
    if (file instanceof File && file.size > MAX_UPLOAD_MB * 1024 * 1024) {
      event.preventDefault();
      setTooLarge(`${file.name} is ${(file.size / 1024 / 1024).toFixed(1)} MB. The limit is ${MAX_UPLOAD_MB} MB.`);
    } else {
      setTooLarge(null);
    }
  }

  const message = tooLarge ? { ok: false, message: tooLarge } : result;
  return (
    <form action={action} onSubmit={checkSize} className="upload">
      <input type="file" name="file" accept=".csv,text/csv" required />
      <button type="submit" disabled={pending}>{pending ? "Importing…" : "Import CSV"}</button>
      {message && <span className={message.ok ? "ok" : "conflict"}>{message.message}</span>}
      <div className="muted">
        Up to {MAX_UPLOAD_MB} MB. Uploading a file with the same name again replaces its rows.
      </div>
    </form>
  );
}
