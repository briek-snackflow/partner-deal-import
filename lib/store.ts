import { randomBytes } from "node:crypto";
import { pool } from "./db.ts";
import type { Registration } from "./registration.ts";

/**
 * Replaces all rows of this file in one transaction, so running the import
 * twice gives the same result instead of doubling everything, and a failed
 * import leaves the previous rows untouched.
 *
 * All rows go in with one statement: the batch is sent as one JSON parameter
 * and unpacked by Postgres, which avoids a round trip per row and the limit on
 * the number of query parameters.
 */
export async function saveRegistrations(sourceFile: string, registrations: Registration[]) {
  const rows = registrations.map((r) => ({
    row_number: r.rowNumber,
    raw: r.raw,
    status: r.status,
    problems: r.problems,
    partner_key: r.partnerKey,
    partner_name: r.partnerName,
    customer_key: r.customerKey,
    company: r.company,
    domain: r.domain,
    contact_email: r.contactEmail,
    deal_key: r.dealKey,
    deal_name: r.dealName,
    amount: r.amount,
    currency: r.currency,
    submitted_at: r.submittedAt,
  }));

  const client = await pool.connect();
  try {
    await client.query("begin");
    // A second upload of the same file waits for the first, then replaces it.
    await client.query("select pg_advisory_xact_lock(hashtext($1))", [sourceFile]);
    await client.query("delete from registrations where source_file = $1", [sourceFile]);
    await client.query(
      `insert into registrations (source_file, row_number, raw, status, problems,
         partner_key, partner_name, customer_key, company, domain, contact_email,
         deal_key, deal_name, amount, currency, submitted_at)
       select $1, row_number, raw, status, problems,
         partner_key, partner_name, customer_key, company, domain, contact_email,
         deal_key, deal_name, amount, currency, submitted_at
       from jsonb_to_recordset($2::jsonb) as r(
         row_number int, raw jsonb, status text, problems text[],
         partner_key text, partner_name text, customer_key text, company text, domain text, contact_email text,
         deal_key text, deal_name text, amount numeric, currency text, submitted_at timestamptz)
       order by row_number`, // ids follow the lines of the file
      [sourceFile, JSON.stringify(rows)],
    );
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function loadRegistrations(): Promise<Registration[]> {
  const { rows } = await pool.query("select * from registrations order by id");
  return rows.map((row) => ({
    sourceFile: row.source_file,
    rowNumber: row.row_number,
    importOrder: row.id,
    raw: row.raw,
    status: row.status,
    problems: row.problems,
    partnerKey: row.partner_key,
    partnerName: row.partner_name,
    customerKey: row.customer_key,
    company: row.company,
    domain: row.domain,
    contactEmail: row.contact_email,
    dealKey: row.deal_key,
    dealName: row.deal_name,
    amount: row.amount,
    currency: row.currency,
    submittedAt: row.submitted_at,
  }));
}

/** 24 random bytes, 32 URL-safe characters. */
const TOKEN = /^[A-Za-z0-9_-]{32}$/;
const newToken = () => randomBytes(24).toString("base64url");

/**
 * The secret link token of each partner. A partner gets one the first time it
 * is asked for, and keeps it: importing again doesn't change it.
 */
export async function partnerLinks(partnerKeys: string[]): Promise<Map<string, string>> {
  await pool.query(
    `insert into partner_links (partner_key, token)
     select * from unnest($1::text[], $2::text[])
     on conflict (partner_key) do nothing`,
    [partnerKeys, partnerKeys.map(newToken)],
  );
  const { rows } = await pool.query<{ partner_key: string; token: string }>(
    "select partner_key, token from partner_links where partner_key = any($1)",
    [partnerKeys],
  );
  return new Map(rows.map((r) => [r.partner_key, r.token]));
}

/** The partner a link belongs to, or null for a token that isn't one of ours. */
export async function partnerForToken(token: string): Promise<string | null> {
  if (!TOKEN.test(token)) return null;
  const { rows } = await pool.query<{ partner_key: string }>(
    "select partner_key from partner_links where token = $1",
    [token],
  );
  return rows[0]?.partner_key ?? null;
}
