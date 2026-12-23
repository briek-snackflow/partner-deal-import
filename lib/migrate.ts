import { readdirSync, readFileSync } from "node:fs";
import type pg from "pg";

const DIRECTORY = new URL("../db/migrations/", import.meta.url);

/**
 * Runs the files in db/migrations that haven't run yet, in name order, each in
 * its own transaction. A schema change is a new file, so the data stays.
 * Returns the names of the files it ran.
 */
export async function migrate(pool: pg.Pool): Promise<string[]> {
  const client = await pool.connect();
  try {
    // Two starts at once (npm run dev and an import, say) would otherwise both
    // create the same tables. The second waits here and then finds nothing to do.
    await client.query("select pg_advisory_lock($1)", [LOCK]);
    await client.query(`create table if not exists schema_migrations (
      name text primary key,
      applied_at timestamptz not null default now()
    )`);
    const { rows } = await client.query<{ name: string }>("select name from schema_migrations");
    const done = new Set(rows.map((r) => r.name));
    const pending = readdirSync(DIRECTORY).filter((f) => f.endsWith(".sql") && !done.has(f)).sort();

    for (const name of pending) {
      try {
        await client.query("begin");
        await client.query(readFileSync(new URL(name, DIRECTORY), "utf8"));
        await client.query("insert into schema_migrations (name) values ($1)", [name]);
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        throw new Error(`Migration ${name} failed, nothing of it was applied`, { cause: error });
      }
    }
    return pending;
  } finally {
    await client.query("select pg_advisory_unlock($1)", [LOCK]).catch(() => {});
    client.release();
  }
}

// Any fixed number, the same for every process that migrates this database.
const LOCK = 4_202_612;
