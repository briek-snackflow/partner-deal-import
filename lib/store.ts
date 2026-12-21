import { pool } from "./db.ts";
import type { Registration } from "./registration.ts";

/**
 * Replaces all rows of this file in one transaction, so running the import
 * twice gives the same result instead of doubling everything.
 */
export async function saveRegistrations(sourceFile: string, registrations: Registration[]) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query("delete from registrations where source_file = $1", [sourceFile]);
    for (const r of registrations) {
      await client.query(
        `insert into registrations (source_file, row_number, raw, status, problems,
           partner_key, partner_name, customer_key, company, domain, contact_email,
           deal_key, deal_name, amount, currency, submitted_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
        [sourceFile, r.rowNumber, r.raw, r.status, r.problems,
          r.partnerKey, r.partnerName, r.customerKey, r.company, r.domain, r.contactEmail,
          r.dealKey, r.dealName, r.amount, r.currency, r.submittedAt],
      );
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function loadRegistrations(): Promise<Registration[]> {
  // Ordered by id = the order things were imported in. Ties between files rely on it.
  const { rows } = await pool.query("select * from registrations order by id");
  return rows.map((row) => ({
    sourceFile: row.source_file,
    rowNumber: row.row_number,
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
    currency: row.currency?.trim() ?? null,
    submittedAt: row.submitted_at,
  }));
}
