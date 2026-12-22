import { createHash, timingSafeEqual } from "node:crypto";

export type VendorCheck = "ok" | "ask" | "not configured";

const digest = (value: string) => createHash("sha256").update(value).digest();

/**
 * Whether a request may open the vendor pages: the overview, the import report,
 * the per-partner pages and the upload. Partners only get their /p/<token> page.
 *
 * HTTP Basic auth with one password from ADMIN_PASSWORD; the user name is not
 * checked. Without a password the vendor pages are open in development (so
 * `npm run dev` works without setup) and closed in production.
 */
export function checkVendor(authorization: string | null, password: string | undefined, production: boolean): VendorCheck {
  if (!password) return production ? "not configured" : "ok";
  const match = authorization?.match(/^Basic ([A-Za-z0-9+/=]+)$/);
  if (!match) return "ask";
  const decoded = Buffer.from(match[1], "base64").toString("utf8");
  const given = decoded.slice(decoded.indexOf(":") + 1);
  // Compare digests, so the comparison takes the same time whatever the input.
  return decoded.includes(":") && timingSafeEqual(digest(given), digest(password)) ? "ok" : "ask";
}

export const vendorCheck = (authorization: string | null) =>
  checkVendor(authorization, process.env.ADMIN_PASSWORD, process.env.NODE_ENV === "production");
