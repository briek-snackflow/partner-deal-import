import { readdirSync, readFileSync } from "node:fs";
import type pg from "pg";

const DIRECTORY = new URL("../db/migrations/", import.meta.url);

/**
 * Runs the files in db/migrations that haven't run yet, in name order, each in
 * its own transaction. A schema change is a new file, so the data stays.
 * Returns the names of the files it ran.
 */
export async function migrate(pool: pg.Pool): Promise<string[]> {
  await pool.query(`create table if not exists schema_migrations (
    name text primary key,
    applied_at timestamptz not null default now()
  )`);
  const { rows } = await pool.query<{ name: string }>("select name from schema_migrations");
  const done = new Set(rows.map((r) => r.name));
  const pending = readdirSync(DIRECTORY).filter((f) => f.endsWith(".sql") && !done.has(f)).sort();

  for (const name of pending) {
    const client = await pool.connect();
    try {
      await client.query("begin");
      await client.query(readFileSync(new URL(name, DIRECTORY), "utf8"));
      await client.query("insert into schema_migrations (name) values ($1)", [name]);
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw new Error(`Migration ${name} failed, nothing of it was applied`, { cause: error });
    } finally {
      client.release();
    }
  }
  return pending;
}
