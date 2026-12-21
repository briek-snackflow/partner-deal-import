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
